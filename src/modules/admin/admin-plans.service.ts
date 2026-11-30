import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StripeService } from '../billing/stripe.service';
import { CreatePlanDto, UpdatePlanDto } from './dto/plans.dto';

function mapPlan<T extends { price: Prisma.Decimal; annualDiscountPercent: Prisma.Decimal | null }>(
  p: T,
) {
  return {
    ...p,
    price: Number(p.price),
    annualDiscountPercent:
      p.annualDiscountPercent != null ? Number(p.annualDiscountPercent) : null,
  };
}

@Injectable()
export class AdminPlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripeService: StripeService,
  ) {}

  async list() {
    const plans = await this.prisma.planCatalog.findMany({
      orderBy: [
        { audience: 'asc' },
        { price: 'asc' },
        { durationMonths: 'asc' },
      ],
    });
    return plans.map(mapPlan);
  }

  async create(dto: CreatePlanDto) {
    const needsStripe = dto.price > 0;
    let stripeProductId: string | null = null;
    let stripePriceId: string | null = null;

    if (needsStripe) {
      const product = await this.stripeService.createPlanProduct({
        name: dto.name.trim(),
        description: dto.description ?? null,
        active: dto.isActive ?? true,
      });
      const price = await this.stripeService.createPlanPrice({
        productId: product.id,
        amount: dto.price,
        durationMonths: dto.durationMonths,
      });
      stripeProductId = product.id;
      stripePriceId = price.id;
    }

    const created = await this.prisma.planCatalog.create({
      data: {
        name: dto.name.trim(),
        audience: dto.audience,
        tier: dto.tier ?? 'PROFESSIONAL',
        durationMonths: dto.durationMonths,
        price: new Prisma.Decimal(dto.price),
        currency: 'eur',
        contactQuota: dto.contactQuota === undefined ? null : dto.contactQuota,
        annualDiscountPercent:
          dto.annualDiscountPercent != null
            ? new Prisma.Decimal(dto.annualDiscountPercent)
            : null,
        isFeatured: dto.isFeatured ?? false,
        trialDays: dto.trialDays ?? 0,
        isPioneer: dto.isPioneer ?? false,
        stripeProductId,
        stripePriceId,
        description: dto.description ?? null,
        isActive: dto.isActive ?? true,
      },
    });
    return mapPlan(created);
  }

  async update(id: string, dto: UpdatePlanDto) {
    const existing = await this.prisma.planCatalog.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Plan not found');

    const nextName = dto.name?.trim() ?? existing.name;
    const nextDescription =
      dto.description !== undefined ? dto.description ?? null : existing.description;
    const nextActive = dto.isActive ?? existing.isActive;
    const nextPrice = dto.price ?? Number(existing.price);
    const nextDuration = dto.durationMonths ?? existing.durationMonths;
    const needsStripe = nextPrice > 0;
    const hasPriceChange =
      dto.price != null ||
      dto.durationMonths != null ||
      (needsStripe && !existing.stripePriceId);

    let stripeProductId = existing.stripeProductId;
    let nextStripePriceId = existing.stripePriceId;

    if (needsStripe) {
      if (!stripeProductId) {
        stripeProductId = (
          await this.stripeService.createPlanProduct({
            name: nextName,
            description: nextDescription,
            active: nextActive,
          })
        ).id;
      } else {
        await this.stripeService.updatePlanProduct(stripeProductId, {
          name: nextName,
          description: nextDescription,
          active: nextActive,
        });
      }

      if (hasPriceChange) {
        const nextStripePrice = await this.stripeService.createPlanPrice({
          productId: stripeProductId,
          amount: nextPrice,
          durationMonths: nextDuration,
        });
        nextStripePriceId = nextStripePrice.id;
        if (existing.stripePriceId) {
          await this.stripeService.archivePrice(existing.stripePriceId);
        }
      }
    } else if (stripeProductId) {
      await this.stripeService.updatePlanProduct(stripeProductId, {
        name: nextName,
        description: nextDescription,
        active: nextActive,
      });
    }

    const updated = await this.prisma.planCatalog.update({
      where: { id },
      data: {
        ...(dto.name != null ? { name: nextName } : {}),
        ...(dto.audience != null ? { audience: dto.audience } : {}),
        ...(dto.tier != null ? { tier: dto.tier } : {}),
        ...(dto.durationMonths != null ? { durationMonths: nextDuration } : {}),
        ...(dto.price != null ? { price: new Prisma.Decimal(dto.price) } : {}),
        ...(dto.contactQuota !== undefined
          ? { contactQuota: dto.contactQuota }
          : {}),
        ...(dto.annualDiscountPercent !== undefined
          ? {
              annualDiscountPercent:
                dto.annualDiscountPercent != null
                  ? new Prisma.Decimal(dto.annualDiscountPercent)
                  : null,
            }
          : {}),
        ...(dto.isFeatured != null ? { isFeatured: dto.isFeatured } : {}),
        ...(dto.trialDays != null ? { trialDays: dto.trialDays } : {}),
        ...(dto.isPioneer != null ? { isPioneer: dto.isPioneer } : {}),
        ...(stripeProductId ? { stripeProductId } : {}),
        ...(nextStripePriceId ? { stripePriceId: nextStripePriceId } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description ?? null }
          : {}),
        ...(dto.isActive != null ? { isActive: dto.isActive } : {}),
      },
    });

    return mapPlan(updated);
  }

  async remove(id: string) {
    const existing = await this.prisma.planCatalog.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Plan not found');

    if (existing.stripeProductId) {
      await this.stripeService.archiveProduct(existing.stripeProductId);
    }
    if (existing.stripePriceId) {
      await this.stripeService.archivePrice(existing.stripePriceId);
    }

    const [workerSubs, clientSubs] = await Promise.all([
      this.prisma.subscription.count({
        where: { planCatalogId: id, isActive: true },
      }),
      this.prisma.clientSubscription.count({
        where: { planCatalogId: id, isActive: true },
      }),
    ]);
    if (workerSubs + clientSubs > 0) {
      await this.prisma.planCatalog.update({
        where: { id },
        data: { isActive: false },
      });
      return { ok: true, archived: true };
    }

    await this.prisma.planCatalog.delete({ where: { id } });
    return { ok: true, archived: false };
  }
}
