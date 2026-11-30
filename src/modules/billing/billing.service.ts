import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PlanAudience,
  Prisma,
  SubscriptionPlan,
  UserRole,
  WorkerSubscriptionStatus,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StripeService } from './stripe.service';

function toPlanEnum(durationMonths: number | null | undefined) {
  if (durationMonths === 1) return SubscriptionPlan.MONTHLY;
  if (durationMonths === 6) return SubscriptionPlan.SEMIANNUAL;
  if (durationMonths === 12) return SubscriptionPlan.ANNUAL;
  return null;
}

function toSubscriptionStatus(status: string): WorkerSubscriptionStatus {
  if (status === 'active' || status === 'trialing') {
    return WorkerSubscriptionStatus.ACTIVE;
  }
  if (
    status === 'paused' ||
    status === 'past_due' ||
    status === 'unpaid' ||
    status === 'incomplete'
  ) {
    return WorkerSubscriptionStatus.PAUSED;
  }
  return WorkerSubscriptionStatus.NONE;
}

function mapPlan(plan: {
  id: string;
  name: string;
  audience: PlanAudience;
  durationMonths: number;
  price: Prisma.Decimal | number;
  currency: string;
  contactQuota: number | null;
  annualDiscountPercent: Prisma.Decimal | null;
  isFeatured: boolean;
  trialDays: number;
  description: string | null;
  isActive: boolean;
}) {
  return {
    id: plan.id,
    name: plan.name,
    audience: plan.audience,
    durationMonths: plan.durationMonths,
    price: Number(plan.price),
    currency: plan.currency.toUpperCase(),
    contactQuota: plan.contactQuota,
    annualDiscountPercent:
      plan.annualDiscountPercent != null
        ? Number(plan.annualDiscountPercent)
        : null,
    isFeatured: plan.isFeatured,
    trialDays: plan.trialDays,
    description: plan.description,
    isActive: plan.isActive,
  };
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripeService: StripeService,
  ) {}

  async listActivePlans(userId: string) {
    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (!account) throw new NotFoundException('User not found');
    if (account.role !== UserRole.CLIENT && account.role !== UserRole.WORKER) {
      throw new ForbiddenException('Only clients and workers can list plans');
    }

    const audience =
      account.role === UserRole.CLIENT
        ? PlanAudience.CLIENT
        : PlanAudience.WORKER;

    const plans = await this.prisma.planCatalog.findMany({
      where: {
        isActive: true,
        audience,
        OR: [{ price: { equals: 0 } }, { stripePriceId: { not: null } }],
      },
      orderBy: [{ price: 'asc' }, { durationMonths: 'asc' }],
    });

    return plans.map(mapPlan);
  }

  async createCheckoutSession(userId: string, planId: string) {
    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { workerProfile: true, clientProfile: true },
    });
    if (!account) throw new NotFoundException('User not found');

    const plan = await this.prisma.planCatalog.findFirst({
      where: { id: planId, isActive: true },
    });
    if (!plan) throw new NotFoundException('Plan not found');
    if (Number(plan.price) <= 0) {
      throw new BadRequestException(
        'Este plan es gratuito y no requiere checkout.',
      );
    }
    if (!plan.stripePriceId) {
      throw new BadRequestException(
        'El plan no tiene precio de Stripe. Editalo en backoffice para sincronizarlo.',
      );
    }

    if (account.role === UserRole.CLIENT) {
      if (!account.clientProfile) {
        throw new ForbiddenException('Client profile required');
      }
      if (plan.audience !== PlanAudience.CLIENT) {
        throw new BadRequestException('Este plan es solo para clientes.');
      }
      return this.createSessionForProfile({
        userId: account.id,
        email: account.email,
        plan,
        profileType: 'CLIENT',
        profileId: account.clientProfile.id,
        currentCustomerId: account.clientProfile.stripeCustomerId,
      });
    }

    if (account.role === UserRole.WORKER) {
      if (!account.workerProfile) {
        throw new ForbiddenException('Worker profile required');
      }
      if (plan.audience !== PlanAudience.WORKER) {
        throw new BadRequestException(
          'Este plan es solo para personal de limpieza.',
        );
      }
      return this.createSessionForProfile({
        userId: account.id,
        email: account.email,
        plan,
        profileType: 'WORKER',
        profileId: account.workerProfile.id,
        currentCustomerId: account.workerProfile.stripeCustomerId,
      });
    }

    throw new ForbiddenException('Only clients and workers can checkout');
  }

  async getCurrentSubscription(userId: string) {
    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        workerProfile: {
          include: {
            subscriptions: {
              where: { isActive: true },
              include: { planCatalog: true },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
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
      },
    });
    if (!account) throw new NotFoundException('User not found');

    if (account.role === UserRole.WORKER && account.workerProfile) {
      const subscription = account.workerProfile.subscriptions[0];
      if (!subscription) {
        return {
          role: 'WORKER' as const,
          isFeatured: account.workerProfile.isFeatured,
          subscriptionStatus: account.workerProfile.subscriptionStatus,
          subscription: null,
        };
      }
      return {
        role: 'WORKER' as const,
        isFeatured: account.workerProfile.isFeatured,
        subscriptionStatus: account.workerProfile.subscriptionStatus,
        subscription: this.mapSub(subscription),
      };
    }

    if (account.role === UserRole.CLIENT && account.clientProfile) {
      const subscription = account.clientProfile.subscriptions[0];
      if (!subscription) {
        return {
          role: 'CLIENT' as const,
          subscriptionStatus: account.clientProfile.subscriptionStatus,
          subscription: null,
        };
      }
      return {
        role: 'CLIENT' as const,
        subscriptionStatus: account.clientProfile.subscriptionStatus,
        subscription: this.mapSub(subscription),
      };
    }

    return null;
  }

  async createCustomerPortal(userId: string) {
    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { workerProfile: true, clientProfile: true },
    });
    if (!account) throw new NotFoundException('User not found');

    const customerId =
      account.workerProfile?.stripeCustomerId ??
      account.clientProfile?.stripeCustomerId;
    if (!customerId) {
      throw new BadRequestException('No Stripe customer associated to this user');
    }

    const returnUrl =
      process.env.BILLING_CANCEL_URL ??
      'cleanconnect://subscription/activate?canceled=1';

    const stripe = this.stripeService.getClient();
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });

    return { url: session.url };
  }

  /**
   * Activa la suscripción tras Checkout sin depender del webhook de Stripe.
   * Útil en entornos donde STRIPE_WEBHOOK_SECRET no está configurado.
   */
  async confirmCheckout(userId: string, sessionId?: string) {
    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { workerProfile: true, clientProfile: true },
    });
    if (!account) throw new NotFoundException('User not found');
    if (account.role !== UserRole.CLIENT && account.role !== UserRole.WORKER) {
      throw new ForbiddenException('Only clients and workers can confirm checkout');
    }

    const stripe = this.stripeService.getClient();

    if (sessionId) {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const metaUserId = session.metadata?.userId;
      if (metaUserId && metaUserId !== userId) {
        throw new ForbiddenException('Checkout session does not belong to this user');
      }
      const subscriptionId = this.extractSubscriptionId(session.subscription);
      if (session.mode === 'subscription' && subscriptionId) {
        await this.syncSubscriptionById(subscriptionId);
      }
    } else {
      const customerId =
        account.role === UserRole.CLIENT
          ? account.clientProfile?.stripeCustomerId
          : account.workerProfile?.stripeCustomerId;
      if (!customerId) {
        throw new BadRequestException(
          'No Stripe customer associated to this user. Completá el pago e intentá de nuevo.',
        );
      }
      const subscriptions = await stripe.subscriptions.list({
        customer: customerId,
        status: 'all',
        limit: 10,
      });
      for (const subscription of subscriptions.data) {
        if (
          subscription.status === 'active' ||
          subscription.status === 'trialing'
        ) {
          await this.syncSubscriptionObject(subscription);
        }
      }
    }

    return this.getCurrentSubscription(userId);
  }

  async handleWebhook(signature: string, rawBody: Buffer) {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      throw new BadRequestException('Stripe webhook secret is not configured');
    }

    const stripe = this.stripeService.getClient();
    const event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const subscriptionId = this.extractSubscriptionId(session.subscription);
        if (session.mode === 'subscription' && subscriptionId) {
          await this.syncSubscriptionById(subscriptionId);
        }
        break;
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        await this.syncSubscriptionObject(event.data.object);
        break;
      }
      default:
        break;
    }

    return { received: true };
  }

  private extractSubscriptionId(
    subscription: string | { id?: string } | null | undefined,
  ): string | null {
    if (!subscription) return null;
    if (typeof subscription === 'string') return subscription;
    return subscription.id ?? null;
  }

  private withCheckoutSessionId(successUrl: string) {
    if (successUrl.includes('{CHECKOUT_SESSION_ID}')) return successUrl;
    const separator = successUrl.includes('?') ? '&' : '?';
    return `${successUrl}${separator}session_id={CHECKOUT_SESSION_ID}`;
  }

  private mapSub(subscription: {
    id: string;
    planCatalogId: string | null;
    planCatalog: { name: string; contactQuota: number | null; isFeatured: boolean } | null;
    plan: SubscriptionPlan | null;
    price: Prisma.Decimal;
    currency: string;
    stripeStatus: string | null;
    startsAt: Date;
    renewsAt: Date | null;
    currentPeriodEnd: Date | null;
    isActive: boolean;
  }) {
    return {
      id: subscription.id,
      planCatalogId: subscription.planCatalogId,
      planName: subscription.planCatalog?.name ?? null,
      contactQuota: subscription.planCatalog?.contactQuota ?? null,
      isFeatured: subscription.planCatalog?.isFeatured ?? false,
      plan: subscription.plan,
      price: Number(subscription.price),
      currency: subscription.currency.toUpperCase(),
      stripeStatus: subscription.stripeStatus,
      startsAt: subscription.startsAt,
      renewsAt: subscription.renewsAt,
      currentPeriodEnd: subscription.currentPeriodEnd,
      isActive: subscription.isActive,
    };
  }

  private async createSessionForProfile(input: {
    userId: string;
    email: string;
    plan: {
      id: string;
      stripePriceId: string | null;
      trialDays: number;
    };
    profileType: 'CLIENT' | 'WORKER';
    profileId: string;
    currentCustomerId: string | null;
  }) {
    const successUrl = process.env.BILLING_SUCCESS_URL;
    const cancelUrl = process.env.BILLING_CANCEL_URL;
    if (!successUrl || !cancelUrl) {
      throw new BadRequestException(
        'Billing URLs are not configured in environment variables',
      );
    }

    const customerId = await this.ensureCustomerId({
      userId: input.userId,
      email: input.email,
      profileType: input.profileType,
      profileId: input.profileId,
      currentCustomerId: input.currentCustomerId,
    });

    const automaticTax = process.env.STRIPE_AUTOMATIC_TAX === 'true';
    const trialDays = input.plan.trialDays > 0 ? input.plan.trialDays : undefined;
    const stripe = this.stripeService.getClient();

    const session = await stripe.checkout.sessions.create({
      ui_mode: 'hosted_page',
      mode: 'subscription',
      customer: customerId,
      client_reference_id: input.profileId,
      metadata: {
        userId: input.userId,
        profileType: input.profileType,
        profileId: input.profileId,
        planCatalogId: input.plan.id,
      },
      billing_address_collection: 'auto',
      phone_number_collection: { enabled: false },
      automatic_tax: { enabled: automaticTax },
      allow_promotion_codes: false,
      payment_method_collection: 'always',
      submit_type: 'auto',
      integration_identifier: 'hosted_mobile_app_0001',
      origin_context: 'mobile_app',
      line_items: [{ price: input.plan.stripePriceId!, quantity: 1 }],
      subscription_data: {
        metadata: {
          userId: input.userId,
          profileType: input.profileType,
          profileId: input.profileId,
          planCatalogId: input.plan.id,
        },
        ...(trialDays != null ? { trial_period_days: trialDays } : {}),
      },
      success_url: this.withCheckoutSessionId(successUrl),
      cancel_url: cancelUrl,
    });

    if (!session.url) {
      throw new BadRequestException('Stripe session URL is not available');
    }

    return { url: session.url };
  }

  private async ensureCustomerId(input: {
    userId: string;
    email: string;
    profileType: 'CLIENT' | 'WORKER';
    profileId: string;
    currentCustomerId: string | null;
  }) {
    if (input.currentCustomerId) return input.currentCustomerId;

    const stripe = this.stripeService.getClient();
    const customer = await stripe.customers.create({
      email: input.email,
      metadata: {
        userId: input.userId,
        profileType: input.profileType,
        profileId: input.profileId,
      },
    });

    if (input.profileType === 'WORKER') {
      await this.prisma.workerProfile.update({
        where: { id: input.profileId },
        data: { stripeCustomerId: customer.id },
      });
    } else {
      await this.prisma.clientProfile.update({
        where: { id: input.profileId },
        data: { stripeCustomerId: customer.id },
      });
    }

    return customer.id;
  }

  private async syncSubscriptionById(stripeSubscriptionId: string) {
    const stripe = this.stripeService.getClient();
    const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId);
    await this.syncSubscriptionObject(subscription);
  }

  private async syncSubscriptionObject(subscription: {
    id: string;
    customer: string | { id: string };
    status: string;
    metadata?: Record<string, string> | null;
    items: {
      data: Array<{ price?: { id?: string; unit_amount?: number | null } }>;
    };
    start_date?: number;
    current_period_start?: number;
    current_period_end?: number;
  }) {
    const customerId =
      typeof subscription.customer === 'string'
        ? subscription.customer
        : subscription.customer.id;

    const firstPrice = subscription.items.data[0]?.price;
    let plan = firstPrice?.id
      ? await this.prisma.planCatalog.findFirst({
          where: { stripePriceId: firstPrice.id },
        })
      : null;
    if (!plan && subscription.metadata?.planCatalogId) {
      plan = await this.prisma.planCatalog.findUnique({
        where: { id: subscription.metadata.planCatalogId },
      });
    }

    const status = toSubscriptionStatus(subscription.status);
    const currentPeriodStart = subscription.current_period_start
      ? new Date(subscription.current_period_start * 1000)
      : null;
    const currentPeriodEnd = subscription.current_period_end
      ? new Date(subscription.current_period_end * 1000)
      : null;
    const startsAt = subscription.start_date
      ? new Date(subscription.start_date * 1000)
      : new Date();
    const amount =
      firstPrice?.unit_amount != null
        ? firstPrice.unit_amount / 100
        : plan
          ? Number(plan.price)
          : 0;

    const metaType = subscription.metadata?.profileType;
    const metaId = subscription.metadata?.profileId;

    let profileType = metaType as 'CLIENT' | 'WORKER' | undefined;
    let profileId = metaId;

    if (!profileType || !profileId) {
      const worker = await this.prisma.workerProfile.findUnique({
        where: { stripeCustomerId: customerId },
      });
      if (worker) {
        profileType = 'WORKER';
        profileId = worker.id;
      } else {
        const client = await this.prisma.clientProfile.findUnique({
          where: { stripeCustomerId: customerId },
        });
        if (client) {
          profileType = 'CLIENT';
          profileId = client.id;
        }
      }
    }

    if (!profileType || !profileId) return;

    const common = {
      planCatalogId: plan?.id ?? null,
      plan: toPlanEnum(plan?.durationMonths),
      price: new Prisma.Decimal(amount),
      currency: plan?.currency ?? 'eur',
      stripeStatus: subscription.status,
      startsAt,
      renewsAt: currentPeriodEnd,
      currentPeriodStart,
      currentPeriodEnd,
      isActive: status === WorkerSubscriptionStatus.ACTIVE,
    };

    if (profileType === 'WORKER') {
      await this.prisma.subscription.upsert({
        where: { stripeSubscriptionId: subscription.id },
        update: { workerProfileId: profileId, ...common },
        create: {
          workerProfileId: profileId,
          stripeSubscriptionId: subscription.id,
          ...common,
        },
      });
      await this.prisma.workerProfile.update({
        where: { id: profileId },
        data: {
          subscriptionStatus: status,
          isFeatured:
            status === WorkerSubscriptionStatus.ACTIVE &&
            (plan?.isFeatured ?? false),
        },
      });
      return;
    }

    await this.prisma.clientSubscription.upsert({
      where: { stripeSubscriptionId: subscription.id },
      update: { clientProfileId: profileId, ...common },
      create: {
        clientProfileId: profileId,
        stripeSubscriptionId: subscription.id,
        ...common,
      },
    });
    await this.prisma.clientProfile.update({
      where: { id: profileId },
      data: { subscriptionStatus: status },
    });
  }
}
