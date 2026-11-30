import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PlanAudience,
  UserRole,
  VerificationStatus,
  WorkerOnboardingStep,
  WorkerSubscriptionStatus,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const WORKER_FREE_MONTHLY_RECEIVE_QUOTA = Number(
  process.env.WORKER_FREE_CONTACT_QUOTA ?? 2,
);

function startOfUtcMonth(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

@Injectable()
export class ContactsService {
  constructor(private readonly prisma: PrismaService) {}

  async getQuotaSummary(userId: string) {
    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        clientProfile: {
          include: {
            subscriptions: {
              where: { isActive: true },
              include: { planCatalog: true },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
        workerProfile: true,
      },
    });
    if (!account) throw new NotFoundException('User not found');

    if (account.role === UserRole.CLIENT && account.clientProfile) {
      const client = account.clientProfile;
      const sub = client.subscriptions[0] ?? null;
      const plan = sub?.planCatalog ?? null;
      const hasActivePlan =
        client.subscriptionStatus === WorkerSubscriptionStatus.ACTIVE && !!plan;
      const periodStart =
        sub?.currentPeriodStart ?? sub?.startsAt ?? startOfUtcMonth();
      const used = hasActivePlan
        ? await this.prisma.contactUnlock.count({
            where: {
              clientProfileId: client.id,
              unlockedAt: { gte: periodStart },
            },
          })
        : 0;
      const quota = plan?.contactQuota ?? null;
      return {
        role: 'CLIENT' as const,
        hasActivePlan,
        planName: plan?.name ?? null,
        contactQuota: hasActivePlan ? quota : 0,
        usedThisPeriod: used,
        remaining:
          !hasActivePlan
            ? 0
            : quota == null
              ? null
              : Math.max(0, quota - used),
        periodStart: periodStart.toISOString(),
        periodEnd: sub?.currentPeriodEnd?.toISOString() ?? null,
      };
    }

    if (account.role === UserRole.WORKER && account.workerProfile) {
      const worker = account.workerProfile;
      const monthStart = startOfUtcMonth();
      const received = await this.prisma.contactUnlock.count({
        where: {
          workerProfileId: worker.id,
          unlockedAt: { gte: monthStart },
        },
      });
      const unlimited = worker.isFeatured;
      const quota = unlimited ? null : WORKER_FREE_MONTHLY_RECEIVE_QUOTA;
      return {
        role: 'WORKER' as const,
        isFeatured: worker.isFeatured,
        hasActivePlan:
          worker.subscriptionStatus === WorkerSubscriptionStatus.ACTIVE,
        contactQuota: quota,
        usedThisPeriod: received,
        remaining: unlimited
          ? null
          : Math.max(0, WORKER_FREE_MONTHLY_RECEIVE_QUOTA - received),
        periodStart: monthStart.toISOString(),
        periodEnd: null,
      };
    }

    throw new ForbiddenException('Only clients and workers have contact quotas');
  }

  async getUnlockedContact(userId: string, workerProfileId: string) {
    const client = await this.requireActiveClient(userId);
    const existing = await this.prisma.contactUnlock.findUnique({
      where: {
        clientProfileId_workerProfileId: {
          clientProfileId: client.id,
          workerProfileId,
        },
      },
    });
    if (!existing) {
      return { unlocked: false as const, phone: null };
    }
    const worker = await this.requireListableWorker(workerProfileId);
    return {
      unlocked: true as const,
      phone: worker.phone,
      workerProfileId: worker.id,
      name:
        [worker.firstName, worker.lastName].filter(Boolean).join(' ') ||
        'Profesional',
    };
  }

  async unlock(userId: string, workerProfileId: string) {
    const client = await this.requireActiveClient(userId);
    const worker = await this.requireListableWorker(workerProfileId);

    const existing = await this.prisma.contactUnlock.findUnique({
      where: {
        clientProfileId_workerProfileId: {
          clientProfileId: client.id,
          workerProfileId: worker.id,
        },
      },
    });
    if (existing) {
      return {
        unlocked: true as const,
        alreadyUnlocked: true as const,
        phone: worker.phone,
        workerProfileId: worker.id,
        charged: false,
      };
    }

    const sub = await this.prisma.clientSubscription.findFirst({
      where: { clientProfileId: client.id, isActive: true },
      include: { planCatalog: true },
      orderBy: { createdAt: 'desc' },
    });
    if (
      client.subscriptionStatus !== WorkerSubscriptionStatus.ACTIVE ||
      !sub?.planCatalog ||
      sub.planCatalog.audience !== PlanAudience.CLIENT
    ) {
      throw new ForbiddenException(
        'Necesitás un plan activo para desbloquear contactos.',
      );
    }

    const plan = sub.planCatalog;
    const periodStart = sub.currentPeriodStart ?? sub.startsAt;

    if (plan.contactQuota != null) {
      const used = await this.prisma.contactUnlock.count({
        where: {
          clientProfileId: client.id,
          unlockedAt: { gte: periodStart },
        },
      });
      if (used >= plan.contactQuota) {
        throw new BadRequestException(
          'Agotaste los desbloqueos de tu plan en este periodo.',
        );
      }
    }

    if (!worker.isFeatured) {
      const monthStart = startOfUtcMonth();
      const received = await this.prisma.contactUnlock.count({
        where: {
          workerProfileId: worker.id,
          unlockedAt: { gte: monthStart },
        },
      });
      if (received >= WORKER_FREE_MONTHLY_RECEIVE_QUOTA) {
        throw new BadRequestException(
          'Este profesional alcanzó el límite de contactos del plan gratuito este mes.',
        );
      }
    }

    await this.prisma.contactUnlock.create({
      data: {
        clientProfileId: client.id,
        workerProfileId: worker.id,
      },
    });

    return {
      unlocked: true as const,
      alreadyUnlocked: false as const,
      phone: worker.phone,
      workerProfileId: worker.id,
      charged: plan.contactQuota != null,
    };
  }

  private async requireActiveClient(userId: string) {
    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { clientProfile: true },
    });
    if (!account || account.role !== UserRole.CLIENT || !account.clientProfile) {
      throw new ForbiddenException('Only clients can unlock contacts');
    }
    return account.clientProfile;
  }

  private async requireListableWorker(workerProfileId: string) {
    const worker = await this.prisma.workerProfile.findFirst({
      where: {
        id: workerProfileId,
        onboardingStep: WorkerOnboardingStep.COMPLETED,
        verificationStatus: VerificationStatus.VERIFIED,
        isActive: true,
      },
    });
    if (!worker) throw new NotFoundException('Worker not found');
    return worker;
  }
}
