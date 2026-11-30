import { randomUUID } from 'node:crypto';

import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  IdentityDocType,
  Prisma,
  UserRole,
  VerificationStatus,
  WorkerOnboardingStep,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NamirialApiError, NamirialClient } from './namirial.client';
import {
  failureMessage,
  isFailureNamirialStatus,
  isOpenNamirialStatus,
  isTerminalNamirialStatus,
  normalizeResources,
  parseNamirialWebhook,
  pickPrimaryResourceUrl,
  pickWizardLink,
  resourcesExpireSoon,
  summarizeIdentification,
} from './namirial.mapper';
import type {
  IdentityResourceView,
  IdentitySummary,
  ParsedNamirialWebhook,
} from './namirial.types';

type SessionRecord = Prisma.IdentityVerificationSessionGetPayload<{
  include: { workerProfile: true };
}>;

export type IdentitySessionView = {
  id: string;
  requestId: string;
  status: string;
  terminal: boolean;
  successful: boolean;
  wizardUrl: string | null;
  wizardExpiresAt: string | null;
  terminationReason: string | null;
  message: string | null;
  docType: IdentityDocType | null;
  canRestart: boolean;
  summary: IdentitySummary | null;
  resources: IdentityResourceView[];
  updatedAt: string;
};

@Injectable()
export class IdentityVerificationService implements OnModuleInit {
  private readonly logger = new Logger(IdentityVerificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly namirial: NamirialClient,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    const url = this.config.get<string>('NAMIRIAL_WEBHOOK_PUBLIC_URL')?.trim();
    const secret = this.webhookSecret();
    if (!url || !secret) return;

    try {
      const requestTypeId = this.namirial.requestTypeId();
      const existing = await this.namirial.listWebhookConfigurations(requestTypeId);
      if (existing.some((item) => item.url === url)) return;
      await this.namirial.createWebhookConfiguration({
        requestTypeId,
        url,
        secret,
      });
      this.logger.log('Webhook de Namirial registrado');
    } catch (error) {
      const detail =
        error instanceof NamirialApiError ? error.detail ?? error.message : error;
      this.logger.error(`No se pudo registrar el webhook de Namirial: ${detail}`);
    }
  }

  async startForUser(
    userId: string,
    input: { docType?: IdentityDocType; language?: string },
  ): Promise<{ session: IdentitySessionView }> {
    const { profile, email } = await this.requireWorker(userId);
    const reusable = await this.prisma.identityVerificationSession.findFirst({
      where: { workerProfileId: profile.id },
      orderBy: { createdAt: 'desc' },
      include: { workerProfile: true },
    });

    if (reusable && this.canReuse(reusable, profile.verificationStatus)) {
      const refreshed = await this.ensureWizardLink(reusable);
      if (input.docType && input.docType !== refreshed.docType) {
        const withDocType = await this.prisma.identityVerificationSession.update({
          where: { id: refreshed.id },
          data: { docType: input.docType },
          include: { workerProfile: true },
        });
        return {
          session: this.toView(
            { ...withDocType, wizardUrl: refreshed.wizardUrl },
            false,
            profile.verificationStatus,
          ),
        };
      }
      return { session: this.toView(refreshed, false, profile.verificationStatus) };
    }

    try {
      const created = await this.namirial.createRequest({
        referenceId: profile.id,
        language: input.language ?? 'es',
        idempotencyKey: randomUUID(),
        parameters: this.buildNamirialParameters(profile, email),
      });
      const link = pickWizardLink(created.links);
      const session = await this.prisma.identityVerificationSession.create({
        data: {
          workerProfileId: profile.id,
          docType: input.docType,
          namirialRequestId: created.id,
          referenceId: profile.id,
          wizardUrl: link?.link ?? null,
          wizardExpiresAt: link?.expiresAfter
            ? new Date(link.expiresAfter)
            : null,
          status: created.status || 'CREATED',
          terminationReason: created.terminationReason,
        },
        include: { workerProfile: true },
      });
      // Keep the welcome URL. Resolving it here burns the one-shot app token
      // before the phone opens the wizard.
      return { session: this.toView(session, false, profile.verificationStatus) };
    } catch (error) {
      throw this.asHttpError(error);
    }
  }

  async getCurrentForUser(userId: string): Promise<{ session: IdentitySessionView | null }> {
    const { profile } = await this.requireWorker(userId);
    const latest = await this.prisma.identityVerificationSession.findFirst({
      where: { workerProfileId: profile.id },
      orderBy: { createdAt: 'desc' },
    });
    if (!latest) return { session: null };

    try {
      const synced = await this.syncSession(latest.id);
      return {
        session: synced
          ? this.toView(synced, false, synced.workerProfile.verificationStatus)
          : null,
      };
    } catch (error) {
      this.logger.warn(
        `No se pudo actualizar la sesión ${latest.namirialRequestId}: ${
          error instanceof Error ? error.message : 'error'
        }`,
      );
      const current = await this.prisma.identityVerificationSession.findUnique({
        where: { id: latest.id },
        include: { workerProfile: true },
      });
      return {
        session: current
          ? this.toView(current, false, current.workerProfile.verificationStatus)
          : null,
      };
    }
  }

  async handleWebhook(
    headerSecret: string | undefined,
    body: unknown,
  ): Promise<{ ok: true; ignored?: boolean }> {
    const secret = this.webhookSecret();
    if (!secret || headerSecret !== secret) {
      throw new UnauthorizedException('Webhook de Namirial no autorizado');
    }

    const event = parseNamirialWebhook(body);
    if (!event) return { ok: true, ignored: true };

    const session = await this.prisma.identityVerificationSession.findUnique({
      where: { namirialRequestId: event.requestId },
    });
    if (!session) {
      this.logger.warn(`Webhook sin sesión local: ${event.requestId}`);
      return { ok: true, ignored: true };
    }

    await this.syncSession(session.id, event);
    return { ok: true };
  }

  async tryRefreshLatest(workerProfileId: string): Promise<void> {
    const latest = await this.prisma.identityVerificationSession.findFirst({
      where: { workerProfileId },
      orderBy: { createdAt: 'desc' },
    });
    if (!latest) return;

    const resources = normalizeResources(latest.resources);
    const shouldRefresh =
      !isTerminalNamirialStatus(latest.status) ||
      (latest.status === 'COMPLETED' &&
        (latest.personData == null || resourcesExpireSoon(resources)));
    if (!shouldRefresh) return;

    try {
      await this.syncSession(latest.id);
    } catch (error) {
      this.logger.warn(
        `No se pudo refrescar Namirial para ${workerProfileId}: ${
          error instanceof Error ? error.message : 'error'
        }`,
      );
    }
  }

  toAdminView(
    session: {
    id: string;
    namirialRequestId: string;
    status: string;
    wizardUrl: string | null;
    wizardExpiresAt: Date | null;
    terminationReason: string | null;
    docType: IdentityDocType | null;
    personData: Prisma.JsonValue | null;
    resources: Prisma.JsonValue | null;
    updatedAt: Date;
  },
    verificationStatus?: VerificationStatus,
  ): IdentitySessionView {
    return this.toView(session, true, verificationStatus);
  }

  private async syncSession(
    sessionId: string,
    event?: ParsedNamirialWebhook,
  ): Promise<SessionRecord | null> {
    const session = await this.prisma.identityVerificationSession.findUnique({
      where: { id: sessionId },
      include: { workerProfile: true },
    });
    if (!session) return null;

    let remoteStatus = event?.status ?? session.status;
    let terminationReason = event?.terminationReason ?? session.terminationReason;
    try {
      const remote = await this.namirial.getRequest(session.namirialRequestId);
      remoteStatus = remote.status || remoteStatus;
      terminationReason = remote.terminationReason ?? terminationReason;
    } catch (error) {
      if (!event?.status) throw this.asHttpError(error);
      this.logger.warn(
        `Webhook ${event.type} sin lectura de ${session.namirialRequestId}`,
      );
    }

    let personData: Prisma.JsonValue | Prisma.InputJsonValue | null =
      session.personData;
    let resources: Prisma.JsonValue | Prisma.InputJsonValue | null =
      session.resources;
    if (remoteStatus === 'COMPLETED' || isTerminalNamirialStatus(remoteStatus)) {
      if (remoteStatus === 'COMPLETED' || personData == null) {
        try {
          const identification = await this.namirial.getIdentification(
            session.namirialRequestId,
          );
          if (identification) {
            personData = identification as Prisma.InputJsonValue;
          }
        } catch (error) {
          this.logger.warn(
            `Sin datos de identificación para ${session.namirialRequestId}: ${
              error instanceof Error ? error.message : 'error'
            }`,
          );
        }
      }
      if (remoteStatus === 'COMPLETED') {
        try {
          const links = await this.namirial.getResourceLinks(
            session.namirialRequestId,
          );
          resources = links as unknown as Prisma.InputJsonValue;
        } catch (error) {
          this.logger.warn(
            `Sin evidencias para ${session.namirialRequestId}: ${
              error instanceof Error ? error.message : 'error'
            }`,
          );
        }
      }
    }

    const updated = await this.prisma.identityVerificationSession.update({
      where: { id: session.id },
      data: {
        status: remoteStatus,
        terminationReason,
        personData:
          personData == null
            ? undefined
            : (personData as Prisma.InputJsonValue),
        resources:
          resources == null ? undefined : (resources as Prisma.InputJsonValue),
        lastEventType: event?.type,
        lastEventAt: event ? new Date() : undefined,
        completedAt:
          remoteStatus === 'COMPLETED'
            ? session.completedAt ?? new Date()
            : session.completedAt,
      },
      include: { workerProfile: true },
    });

    if (remoteStatus === 'COMPLETED') {
      await this.persistSuccess(updated);
    } else if (isFailureNamirialStatus(remoteStatus)) {
      await this.persistFailure(updated);
    }

    return this.prisma.identityVerificationSession.findUnique({
      where: { id: session.id },
      include: { workerProfile: true },
    });
  }

  private async persistSuccess(session: SessionRecord): Promise<void> {
    const summary = summarizeIdentification(session.personData);
    const profile = session.workerProfile;
    const data: Prisma.WorkerProfileUpdateInput = {};

    if (!profile.onboardingCompletedAt) {
      data.onboardingStep = WorkerOnboardingStep.COMPLETED;
      data.onboardingCompletedAt = new Date();
    }
    if (profile.verificationStatus !== VerificationStatus.VERIFIED) {
      data.verificationStatus = VerificationStatus.PENDING;
      data.rejectionReason = null;
    }
    if (!profile.firstName && summary?.firstName) data.firstName = summary.firstName;
    if (!profile.lastName && summary?.lastName) data.lastName = summary.lastName;

    const primaryUrl = pickPrimaryResourceUrl(normalizeResources(session.resources));
    await this.prisma.$transaction(async (tx) => {
      if (Object.keys(data).length > 0) {
        await tx.workerProfile.update({
          where: { id: profile.id },
          data,
        });
      }

      const existing = await tx.identityDocument.findUnique({
        where: { namirialRequestId: session.namirialRequestId },
      });
      if (!existing) {
        await tx.identityDocument.create({
          data: {
            workerProfileId: profile.id,
            docType: session.docType ?? IdentityDocType.DNI,
            fileUrl: primaryUrl ?? `namirial:${session.namirialRequestId}`,
            namirialRequestId: session.namirialRequestId,
          },
        });
      } else if (
        primaryUrl &&
        existing.fileUrl.startsWith('namirial:')
      ) {
        await tx.identityDocument.update({
          where: { id: existing.id },
          data: { fileUrl: primaryUrl },
        });
      }
    });
  }

  private async persistFailure(session: SessionRecord): Promise<void> {
    const profile = session.workerProfile;
    if (!profile.onboardingCompletedAt) return;
    if (profile.verificationStatus === VerificationStatus.VERIFIED) return;

    await this.prisma.workerProfile.update({
      where: { id: profile.id },
      data: {
        verificationStatus: VerificationStatus.REJECTED,
        rejectionReason: failureMessage(session.terminationReason),
        reviewedAt: new Date(),
      },
    });
  }

  /**
   * Always return a fresh welcome link. The public app URL behind that redirect
   * is one-shot; resolving it on the server burns the token before the phone
   * can open the wizard.
   */
  private async ensureWizardLink(session: SessionRecord): Promise<SessionRecord> {
    const refreshed = await this.namirial.refreshLinks(session.namirialRequestId);
    const picked = pickWizardLink(refreshed?.links);
    const welcomeUrl = picked?.link ?? session.wizardUrl;
    const expiresAfter = picked?.expiresAfter ?? session.wizardExpiresAt?.toISOString();
    if (!welcomeUrl) return session;

    const storedUrl = welcomeUrl.includes('/api/v2/welcome')
      ? welcomeUrl
      : session.wizardUrl;
    const expiresAt = expiresAfter ? new Date(expiresAfter) : session.wizardExpiresAt;
    const unchanged =
      storedUrl === session.wizardUrl &&
      (session.wizardExpiresAt?.getTime() ?? null) === (expiresAt?.getTime() ?? null);
    if (unchanged) return session;

    return this.prisma.identityVerificationSession.update({
      where: { id: session.id },
      data: { wizardUrl: storedUrl, wizardExpiresAt: expiresAt },
      include: { workerProfile: true },
    });
  }

  private canReuse(
    session: { status: string },
    verificationStatus: VerificationStatus,
  ): boolean {
    if (isOpenNamirialStatus(session.status)) return true;
    if (session.status !== 'COMPLETED') return false;
    return verificationStatus !== VerificationStatus.REJECTED;
  }

  private toView(
    session: {
      id: string;
      namirialRequestId: string;
      status: string;
      wizardUrl: string | null;
      wizardExpiresAt: Date | null;
      terminationReason: string | null;
      docType: IdentityDocType | null;
      personData: Prisma.JsonValue | null;
      resources: Prisma.JsonValue | null;
      updatedAt: Date;
    },
    includeResources: boolean,
    verificationStatus?: VerificationStatus | null,
  ): IdentitySessionView {
    const successful = session.status === 'COMPLETED';
    const canRestart =
      isFailureNamirialStatus(session.status) ||
      (successful && verificationStatus === VerificationStatus.REJECTED);
    return {
      id: session.id,
      requestId: session.namirialRequestId,
      status: session.status,
      terminal: isTerminalNamirialStatus(session.status),
      successful,
      wizardUrl: session.wizardUrl,
      wizardExpiresAt: session.wizardExpiresAt?.toISOString() ?? null,
      terminationReason: session.terminationReason,
      message: successful
        ? null
        : isFailureNamirialStatus(session.status)
          ? failureMessage(session.terminationReason)
          : null,
      docType: session.docType,
      canRestart,
      summary: summarizeIdentification(session.personData),
      resources: includeResources ? normalizeResources(session.resources) : [],
      updatedAt: session.updatedAt.toISOString(),
    };
  }

  private buildNamirialParameters(
    profile: {
      firstName: string | null;
      lastName: string | null;
      phone: string | null;
    },
    email?: string | null,
  ): Record<string, string> {
    const parameters: Record<string, string> = {};
    if (profile.firstName?.trim()) parameters.firstName = profile.firstName.trim();
    if (profile.lastName?.trim()) parameters.lastName = profile.lastName.trim();
    if (email?.trim()) parameters.email = email.trim();
    if (profile.phone?.trim()) parameters.phoneNumber = profile.phone.trim();
    return parameters;
  }

  private async requireWorker(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { workerProfile: true },
    });
    if (!user?.workerProfile) {
      throw new NotFoundException('Worker profile not found');
    }
    if (user.role !== UserRole.WORKER) {
      throw new BadRequestException('Only workers can verify identity');
    }
    return { profile: user.workerProfile, email: user.email };
  }

  private webhookSecret(): string | undefined {
    const secret = this.config.get<string>('NAMIRIAL_WEBHOOK_SECRET')?.trim();
    return secret || undefined;
  }

  private asHttpError(error: unknown): Error {
    if (error instanceof NamirialApiError) {
      return new BadGatewayException(
        error.detail || 'Namirial Onboarding no está disponible',
      );
    }
    return error instanceof Error ? error : new BadGatewayException('Namirial Onboarding no está disponible');
  }
}
