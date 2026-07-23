import { Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  VerificationStatus,
  WorkerOnboardingStep,
  WorkerSubscriptionStatus,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ListWorkersDto } from './dto/list-workers.dto';

export type WorkerListItem = {
  id: string;
  name: string;
  avatarUrl: string | null;
  verified: boolean;
  rating: number;
  reviewCount: number;
  hourlyRate: number | null;
  services: string[];
  locality: string | null;
};

export type WorkerAvailability = {
  morning?: boolean;
  afternoon?: boolean;
  weekdays?: string[];
  morningWeekdays?: string[];
  afternoonWeekdays?: string[];
};

export type WorkerProfileDetail = WorkerListItem & {
  aboutMe: string | null;
  experienceYears: string | null;
  phone: string | null;
  availability: WorkerAvailability;
};

@Injectable()
export class WorkersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(dto: ListWorkersDto): Promise<WorkerListItem[]> {
    const where: Prisma.WorkerProfileWhereInput = {
      onboardingStep: WorkerOnboardingStep.COMPLETED,
      verificationStatus: VerificationStatus.VERIFIED,
      subscriptionStatus: WorkerSubscriptionStatus.ACTIVE,
    };

    if (dto.locality) {
      where.locality = {
        contains: dto.locality,
        mode: Prisma.QueryMode.insensitive,
      };
    }

    if (dto.service) {
      where.services = {
        some: {
          name: {
            contains: dto.service,
            mode: Prisma.QueryMode.insensitive,
          },
        },
      };
    }

    if (dto.search) {
      where.OR = [
        {
          firstName: {
            contains: dto.search,
            mode: Prisma.QueryMode.insensitive,
          },
        },
        {
          lastName: {
            contains: dto.search,
            mode: Prisma.QueryMode.insensitive,
          },
        },
      ];
    }

    if (dto.minRating != null) {
      where.ranking = {
        avgRating: { gte: new Prisma.Decimal(dto.minRating) },
      };
    }

    const workers = await this.prisma.workerProfile.findMany({
      where,
      include: {
        services: { select: { name: true } },
        ranking: { select: { avgRating: true, reviewCount: true } },
      },
      orderBy: [
        { ranking: { avgRating: Prisma.SortOrder.desc } },
        { createdAt: Prisma.SortOrder.desc },
      ],
      take: 50,
    });

    return workers.map((w) => ({
      id: w.id,
      name:
        [w.firstName, w.lastName].filter(Boolean).join(' ') || 'Profesional',
      avatarUrl: w.photoUrl,
      verified: w.verificationStatus === VerificationStatus.VERIFIED,
      rating: w.ranking ? Number(w.ranking.avgRating) : 0,
      reviewCount: w.ranking?.reviewCount ?? 0,
      hourlyRate: w.hourlyRate != null ? Number(w.hourlyRate) : null,
      services: w.services.map((s) => s.name),
      locality: w.locality,
    }));
  }

  async getById(id: string): Promise<WorkerProfileDetail> {
    const w = await this.prisma.workerProfile.findFirst({
      where: {
        id,
        onboardingStep: WorkerOnboardingStep.COMPLETED,
        verificationStatus: VerificationStatus.VERIFIED,
        subscriptionStatus: WorkerSubscriptionStatus.ACTIVE,
      },
      include: {
        services: { select: { name: true } },
        ranking: { select: { avgRating: true, reviewCount: true } },
      },
    });

    if (!w) throw new NotFoundException('Worker not found');

    return {
      id: w.id,
      name:
        [w.firstName, w.lastName].filter(Boolean).join(' ') || 'Profesional',
      avatarUrl: w.photoUrl,
      verified: true,
      rating: w.ranking ? Number(w.ranking.avgRating) : 0,
      reviewCount: w.ranking?.reviewCount ?? 0,
      hourlyRate: w.hourlyRate != null ? Number(w.hourlyRate) : null,
      services: w.services.map((s) => s.name),
      locality: w.locality,
      aboutMe: w.aboutMe,
      experienceYears: w.experienceYears,
      phone: w.phone,
      availability: (w.availability ?? {}) as WorkerAvailability,
    };
  }
}
