import { Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  ReviewModerationStatus,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ModerateReviewDto } from './dto/reviews.dto';

@Injectable()
export class AdminReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const reviews = await this.prisma.review.findMany({
      include: {
        clientProfile: {
          select: { firstName: true, lastName: true, businessName: true },
        },
        workerProfile: {
          select: { firstName: true, lastName: true, businessName: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return reviews.map((r) => ({
      id: r.id,
      autor:
        [r.clientProfile.firstName, r.clientProfile.lastName]
          .filter(Boolean)
          .join(' ')
          .trim() ||
        r.clientProfile.businessName ||
        'Cliente',
      trabajador:
        r.workerProfile.businessName?.trim() ||
        [r.workerProfile.firstName, r.workerProfile.lastName]
          .filter(Boolean)
          .join(' ')
          .trim() ||
        'Trabajador',
      calificacion: Number(r.rating),
      comentario: r.comment,
      fecha: r.createdAt.toISOString(),
      estado: r.moderationStatus === ReviewModerationStatus.HIDDEN ? 'oculta' : 'visible',
      moderationStatus: r.moderationStatus,
      moderationReason: r.moderationReason,
    }));
  }

  async hide(id: string, dto: ModerateReviewDto) {
    const existing = await this.prisma.review.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Review not found');

    const reason = [dto.reason, dto.comment].filter(Boolean).join(' — ');

    return this.prisma.review.update({
      where: { id },
      data: {
        moderationStatus: ReviewModerationStatus.HIDDEN,
        moderationReason: reason,
        moderatedAt: new Date(),
      },
    });
  }

  async remove(id: string, dto: ModerateReviewDto) {
    const existing = await this.prisma.review.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Review not found');

    await this.prisma.review.delete({ where: { id } });

    const agg = await this.prisma.review.aggregate({
      where: {
        workerProfileId: existing.workerProfileId,
        moderationStatus: ReviewModerationStatus.VISIBLE,
      },
      _avg: { rating: true },
      _count: { id: true },
    });

    await this.prisma.ranking.upsert({
      where: { workerProfileId: existing.workerProfileId },
      update: {
        avgRating: agg._avg.rating ?? new Prisma.Decimal(0),
        reviewCount: agg._count.id,
      },
      create: {
        workerProfileId: existing.workerProfileId,
        avgRating: agg._avg.rating ?? new Prisma.Decimal(0),
        reviewCount: agg._count.id,
        position: 0,
        zoneRank: 0,
      },
    });

    return { ok: true, reason: [dto.reason, dto.comment].filter(Boolean).join(' — ') };
  }
}
