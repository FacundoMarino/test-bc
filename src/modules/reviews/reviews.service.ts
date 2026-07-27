import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ReviewModerationStatus } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateReviewDto, UpdateReviewDto } from './dto/create-review.dto';

export type ReviewItem = {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  authorName: string;
  avatarUrl: string | null;
};

export type WorkerReviewItem = ReviewItem;

export type MyReviewItem = ReviewItem & {
  workerName: string;
  workerAvatarUrl: string | null;
  workerProfileId: string;
};

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForWorker(workerProfileId: string): Promise<WorkerReviewItem[]> {
    const reviews = await this.prisma.review.findMany({
      where: {
        workerProfileId,
        moderationStatus: ReviewModerationStatus.VISIBLE,
      },
      include: {
        clientProfile: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: Prisma.SortOrder.desc },
    });

    return reviews.map((r) => ({
      id: r.id,
      rating: Number(r.rating),
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
      authorName:
        [r.clientProfile.firstName, r.clientProfile.lastName]
          .filter(Boolean)
          .join(' ') || 'Cliente',
      avatarUrl: null,
    }));
  }

  async listMine(userId: string): Promise<MyReviewItem[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        clientProfile: {
          include: {
            reviewsWritten: {
              include: {
                workerProfile: {
                  select: { firstName: true, lastName: true, photoUrl: true },
                },
              },
              orderBy: { createdAt: Prisma.SortOrder.desc },
            },
          },
        },
      },
    });

    const reviews = user?.clientProfile?.reviewsWritten ?? [];

    return reviews.map((r) => ({
      id: r.id,
      rating: Number(r.rating),
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
      authorName: 'Yo',
      avatarUrl: null,
      workerProfileId: r.workerProfileId,
      workerName:
        [r.workerProfile.firstName, r.workerProfile.lastName]
          .filter(Boolean)
          .join(' ') || 'Profesional',
      workerAvatarUrl: r.workerProfile.photoUrl,
    }));
  }

  async create(userId: string, dto: CreateReviewDto): Promise<ReviewItem> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { clientProfile: { select: { id: true } } },
    });

    const clientProfileId = user?.clientProfile?.id;
    if (!clientProfileId) {
      throw new NotFoundException('Client profile not found');
    }

    const review = await this.prisma.review.create({
      data: {
        clientProfileId,
        workerProfileId: dto.workerProfileId,
        rating: new Prisma.Decimal(dto.rating),
        comment: dto.comment ?? null,
      },
      include: {
        clientProfile: { select: { firstName: true, lastName: true } },
      },
    });

    // Recalculate ranking
    await this.recalcRanking(dto.workerProfileId);

    return {
      id: review.id,
      rating: Number(review.rating),
      comment: review.comment,
      createdAt: review.createdAt.toISOString(),
      authorName:
        [review.clientProfile.firstName, review.clientProfile.lastName]
          .filter(Boolean)
          .join(' ') || 'Cliente',
      avatarUrl: null,
    };
  }

  async update(
    userId: string,
    reviewId: string,
    dto: UpdateReviewDto,
  ): Promise<ReviewItem> {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
      include: {
        clientProfile: {
          select: { id: true, userId: true, firstName: true, lastName: true },
        },
      },
    });

    if (!review) throw new NotFoundException('Review not found');
    if (review.clientProfile.userId !== userId) {
      throw new ForbiddenException('Not allowed');
    }

    const updated = await this.prisma.review.update({
      where: { id: reviewId },
      data: {
        ...(dto.rating != null
          ? { rating: new Prisma.Decimal(dto.rating) }
          : {}),
        ...(dto.comment !== undefined ? { comment: dto.comment ?? null } : {}),
      },
      include: {
        clientProfile: { select: { firstName: true, lastName: true } },
      },
    });

    await this.recalcRanking(review.workerProfileId);

    return {
      id: updated.id,
      rating: Number(updated.rating),
      comment: updated.comment,
      createdAt: updated.createdAt.toISOString(),
      authorName:
        [updated.clientProfile.firstName, updated.clientProfile.lastName]
          .filter(Boolean)
          .join(' ') || 'Cliente',
      avatarUrl: null,
    };
  }

  async delete(userId: string, reviewId: string): Promise<void> {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
      include: {
        clientProfile: { select: { userId: true } },
      },
    });

    if (!review) throw new NotFoundException('Review not found');
    if (review.clientProfile.userId !== userId) {
      throw new ForbiddenException('Not allowed');
    }

    await this.prisma.review.delete({ where: { id: reviewId } });
    await this.recalcRanking(review.workerProfileId);
  }

  private async recalcRanking(workerProfileId: string): Promise<void> {
    const agg = await this.prisma.review.aggregate({
      where: {
        workerProfileId,
        moderationStatus: ReviewModerationStatus.VISIBLE,
      },
      _avg: { rating: true },
      _count: { id: true },
    });

    const avgRating = agg._avg.rating ?? new Prisma.Decimal(0);
    const reviewCount = agg._count.id;

    await this.prisma.ranking.upsert({
      where: { workerProfileId },
      update: { avgRating, reviewCount },
      create: {
        workerProfileId,
        avgRating,
        reviewCount,
        position: 0,
        zoneRank: 0,
      },
    });
  }
}
