import { Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  VerificationStatus,
  WorkerOnboardingStep,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ListWorkersDto } from './dto/list-workers.dto';

export type WorkerListItem = {
  id: string;
  name: string;
  avatarUrl: string | null;
  verified: boolean;
  featured: boolean;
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
  availability: WorkerAvailability;
  /** Contact phone is never returned on the public profile */
  phone: null;
};

@Injectable()
export class WorkersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(dto: ListWorkersDto): Promise<WorkerListItem[]> {
    const where: Prisma.WorkerProfileWhereInput = {
      onboardingStep: WorkerOnboardingStep.COMPLETED,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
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
        { isFeatured: Prisma.SortOrder.desc },
        { ranking: { avgRating: Prisma.SortOrder.desc } },
        { createdAt: Prisma.SortOrder.desc },
      ],
      take: 50,
    });

    return workers.map((w) => this.toListItem(w));
  }

  async getById(id: string): Promise<WorkerProfileDetail> {
    const w = await this.prisma.workerProfile.findFirst({
      where: {
        id,
        onboardingStep: WorkerOnboardingStep.COMPLETED,
        verificationStatus: VerificationStatus.VERIFIED,
        isActive: true,
      },
      include: {
        services: { select: { name: true } },
        ranking: { select: { avgRating: true, reviewCount: true } },
      },
    });

    if (!w) throw new NotFoundException('Worker not found');

    return {
      ...this.toListItem(w),
      aboutMe: w.aboutMe,
      experienceYears: w.experienceYears,
      availability: (w.availability ?? {}) as WorkerAvailability,
      phone: null,
    };
  }

  private toListItem(w: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    photoUrl: string | null;
    verificationStatus: VerificationStatus;
    isFeatured: boolean;
    hourlyRate: Prisma.Decimal | null;
    locality: string | null;
    services: { name: string }[];
    ranking: { avgRating: Prisma.Decimal; reviewCount: number } | null;
  }): WorkerListItem {
    return {
      id: w.id,
      name:
        [w.firstName, w.lastName].filter(Boolean).join(' ') || 'Profesional',
      avatarUrl: w.photoUrl,
      verified: w.verificationStatus === VerificationStatus.VERIFIED,
      featured: w.isFeatured,
      rating: w.ranking ? Number(w.ranking.avgRating) : 0,
      reviewCount: w.ranking?.reviewCount ?? 0,
      hourlyRate: w.hourlyRate != null ? Number(w.hourlyRate) : null,
      services: w.services.map((s) => s.name),
      locality: w.locality,
    };
  }
}
