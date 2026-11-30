import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  SubscriptionPlan,
  WorkerSubscriptionStatus,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ActivateSubscriptionDto,
  ListSubscriptionsDto,
} from './dto/subscriptions.dto';

function toPlanEnum(durationMonths: number | null | undefined) {
  if (durationMonths === 1) return SubscriptionPlan.MONTHLY;
  if (durationMonths === 6) return SubscriptionPlan.SEMIANNUAL;
  if (durationMonths === 12) return SubscriptionPlan.ANNUAL;
  return null;
}

function addMonths(date: Date, months: number) {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}

@Injectable()
export class AdminSubscriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(dto: ListSubscriptionsDto) {
    const where: Prisma.SubscriptionWhereInput = {
      ...(dto.planId ? { planCatalogId: dto.planId } : {}),
      ...(dto.status
        ? { workerProfile: { subscriptionStatus: dto.status } }
        : {}),
    };

    const subscriptions = await this.prisma.subscription.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        workerProfile: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            businessName: true,
            user: {
              select: { email: true },
            },
            subscriptionStatus: true,
          },
        },
        planCatalog: {
          select: {
            id: true,
            name: true,
            durationMonths: true,
          },
        },
      },
    });

    return subscriptions.map((subscription) => ({
      id: subscription.id,
      stripeSubscriptionId: subscription.stripeSubscriptionId,
      stripeStatus: subscription.stripeStatus,
      worker: {
        id: subscription.workerProfile.id,
        name:
          subscription.workerProfile.businessName?.trim() ||
          [subscription.workerProfile.firstName, subscription.workerProfile.lastName]
            .filter(Boolean)
            .join(' ')
            .trim() ||
          'Sin nombre',
        email: subscription.workerProfile.user.email,
        subscriptionStatus: subscription.workerProfile.subscriptionStatus,
      },
      plan: subscription.planCatalog
        ? {
            id: subscription.planCatalog.id,
            name: subscription.planCatalog.name,
            durationMonths: subscription.planCatalog.durationMonths,
          }
        : null,
      price: Number(subscription.price),
      currency: subscription.currency.toUpperCase(),
      startsAt: subscription.startsAt.toISOString(),
      renewsAt: subscription.renewsAt?.toISOString() ?? null,
      currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
      isActive: subscription.isActive,
      createdAt: subscription.createdAt.toISOString(),
    }));
  }

  async activate(dto: ActivateSubscriptionDto) {
    const worker = await this.prisma.workerProfile.findUnique({
      where: { id: dto.workerProfileId },
    });
    if (!worker) {
      throw new NotFoundException('Trabajador no encontrado');
    }

    const plan = await this.prisma.planCatalog.findFirst({
      where: { id: dto.planCatalogId, isActive: true },
    });
    if (!plan) {
      throw new NotFoundException('Plan no encontrado o inactivo');
    }

    const startsAt = new Date();
    const renewsAt = addMonths(startsAt, plan.durationMonths);

    const subscription = await this.prisma.$transaction(async (tx) => {
      await tx.subscription.updateMany({
        where: { workerProfileId: worker.id, isActive: true },
        data: { isActive: false },
      });

      const created = await tx.subscription.create({
        data: {
          workerProfileId: worker.id,
          planCatalogId: plan.id,
          plan: toPlanEnum(plan.durationMonths),
          price: plan.price,
          currency: plan.currency,
          stripeSubscriptionId: null,
          stripeStatus: 'approved_by_admin',
          startsAt,
          renewsAt,
          currentPeriodEnd: renewsAt,
          isActive: true,
        },
      });

      await tx.workerProfile.update({
        where: { id: worker.id },
        data: { subscriptionStatus: WorkerSubscriptionStatus.ACTIVE },
      });

      return created;
    });

    return {
      id: subscription.id,
      message: 'Suscripción activada',
    };
  }

  async pause(subscriptionId: string) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { id: subscriptionId },
    });
    if (!subscription) {
      throw new NotFoundException('Suscripción no encontrada');
    }
    if (!subscription.isActive) {
      throw new BadRequestException('La suscripción ya está inactiva');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.subscription.update({
        where: { id: subscriptionId },
        data: {
          isActive: false,
          stripeStatus: 'paused_by_admin',
        },
      });

      const stillActive = await tx.subscription.count({
        where: {
          workerProfileId: subscription.workerProfileId,
          isActive: true,
        },
      });

      if (stillActive === 0) {
        await tx.workerProfile.update({
          where: { id: subscription.workerProfileId },
          data: { subscriptionStatus: WorkerSubscriptionStatus.PAUSED },
        });
      }
    });

    return { message: 'Suscripción suspendida' };
  }
}
