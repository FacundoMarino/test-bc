import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, UserRole, WorkerOnboardingStep } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateWorkerOnboardingDto } from './dto/update-worker-onboarding.dto';

const workerInclude = {
  services: true,
  identityDocuments: true,
} as const;

@Injectable()
export class WorkerOnboardingService {
  constructor(private readonly prisma: PrismaService) {}

  private mapProfile(profile: {
    onboardingStep: WorkerOnboardingStep;
    onboardingCompletedAt: Date | null;
    verificationStatus: string;
    subscriptionStatus: string;
    accountType: string | null;
    businessName: string | null;
    hourlyRate: Prisma.Decimal | null;
    country: string | null;
    locality: string | null;
    address: string | null;
    experienceYears: string | null;
    aboutMe: string | null;
    phone: string | null;
    photoUrl: string | null;
    availability: Prisma.JsonValue;
    onboardingDraft: Prisma.JsonValue;
    services: { name: string }[];
    identityDocuments: { docType: string }[];
  }) {
    const draft = (profile.onboardingDraft ?? {}) as Record<string, unknown>;
    const latestDoc = profile.identityDocuments.at(-1);

    return {
      step: profile.onboardingStep,
      completed: profile.onboardingStep === 'COMPLETED',
      completedAt: profile.onboardingCompletedAt,
      verificationStatus: profile.verificationStatus,
      subscriptionStatus: profile.subscriptionStatus,
      data: {
        accountType: profile.accountType,
        businessName: profile.businessName,
        services: profile.services.map((s) => s.name),
        hourlyRate: profile.hourlyRate ? Number(profile.hourlyRate) : null,
        country: profile.country,
        locality: profile.locality,
        address: profile.address,
        experienceYears: profile.experienceYears,
        aboutMe: profile.aboutMe,
        phone: profile.phone,
        availability: profile.availability,
        photoUrl: profile.photoUrl,
        identityDocType: latestDoc?.docType ?? draft.identityDocType ?? null,
        onboardingDraft: draft,
      },
    };
  }

  async getForUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { workerProfile: { include: workerInclude } },
    });

    if (!user) throw new NotFoundException('User not found');
    if (user.role !== UserRole.WORKER) {
      throw new BadRequestException('Only workers have onboarding');
    }
    if (!user.workerProfile) {
      throw new NotFoundException('Worker profile not found');
    }

    return this.mapProfile(user.workerProfile);
  }

  async updateForUser(userId: string, dto: UpdateWorkerOnboardingDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { workerProfile: { include: workerInclude } },
    });

    if (!user?.workerProfile) {
      throw new NotFoundException('Worker profile not found');
    }
    if (user.role !== UserRole.WORKER) {
      throw new BadRequestException('Only workers have onboarding');
    }

    const profileId = user.workerProfile.id;
    const currentDraft = (user.workerProfile.onboardingDraft ?? {}) as Record<
      string,
      unknown
    >;
    const mergedDraft = dto.onboardingDraft
      ? { ...currentDraft, ...dto.onboardingDraft }
      : currentDraft;

    if (dto.identityDocType) {
      mergedDraft.identityDocType = dto.identityDocType;
    }

    const data: Prisma.WorkerProfileUpdateInput = {
      onboardingDraft: mergedDraft as Prisma.InputJsonValue,
    };

    if (dto.step) data.onboardingStep = dto.step;
    if (dto.accountType !== undefined) data.accountType = dto.accountType;
    if (dto.businessName !== undefined) data.businessName = dto.businessName;
    if (dto.hourlyRate !== undefined) {
      data.hourlyRate = new Prisma.Decimal(dto.hourlyRate);
    }
    if (dto.country !== undefined) data.country = dto.country;
    if (dto.locality !== undefined) data.locality = dto.locality;
    if (dto.address !== undefined) data.address = dto.address;
    if (dto.experienceYears !== undefined) {
      data.experienceYears = dto.experienceYears;
    }
    if (dto.aboutMe !== undefined) data.aboutMe = dto.aboutMe;
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.photoUrl !== undefined) data.photoUrl = dto.photoUrl;
    if (dto.availability !== undefined) {
      data.availability = dto.availability as Prisma.InputJsonValue;
    }

    if (dto.step === 'COMPLETED') {
      data.onboardingCompletedAt = new Date();
      data.verificationStatus = 'PENDING';
    }

    await this.prisma.$transaction(async (tx) => {
      if (dto.services) {
        await tx.service.deleteMany({ where: { workerProfileId: profileId } });
        const names = dto.services.map((s) => s.trim()).filter(Boolean);
        if (names.length > 0) {
          await tx.service.createMany({
            data: names.map((name) => ({ workerProfileId: profileId, name })),
          });
        }
      }

      await tx.workerProfile.update({
        where: { id: profileId },
        data,
      });

      if (dto.step === 'COMPLETED' && dto.identityDocType) {
        const fileUrl =
          typeof mergedDraft.photoUri === 'string' && mergedDraft.photoUri
            ? mergedDraft.photoUri
            : 'pending-upload';

        await tx.identityDocument.create({
          data: {
            workerProfileId: profileId,
            docType: dto.identityDocType,
            fileUrl,
          },
        });
      }
    });

    const updated = await this.prisma.workerProfile.findUniqueOrThrow({
      where: { id: profileId },
      include: workerInclude,
    });

    return this.mapProfile(updated);
  }
}
