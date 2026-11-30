import { Injectable, OnModuleInit } from '@nestjs/common';
import Stripe from 'stripe';

const BILLING_CURRENCY = 'eur';

@Injectable()
export class StripeService implements OnModuleInit {
  private stripe!: Stripe;

  onModuleInit() {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      throw new Error(
        'Stripe configuration missing. Please set STRIPE_SECRET_KEY env variable.',
      );
    }

    this.stripe = new Stripe(secretKey);
  }

  getClient(): Stripe {
    if (!this.stripe) {
      throw new Error('Stripe client not initialized');
    }

    return this.stripe;
  }

  async createPlanProduct(input: {
    name: string;
    description: string | null;
    active: boolean;
  }) {
    const stripe = this.getClient();
    return stripe.products.create({
      name: input.name,
      description: input.description ?? undefined,
      active: input.active,
    });
  }

  async updatePlanProduct(
    productId: string,
    input: {
      name?: string;
      description?: string | null;
      active?: boolean;
    },
  ) {
    const stripe = this.getClient();
    return stripe.products.update(productId, {
      ...(input.name != null ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: input.description ?? '' }
        : {}),
      ...(input.active != null ? { active: input.active } : {}),
    });
  }

  async archiveProduct(productId: string) {
    const stripe = this.getClient();
    return stripe.products.update(productId, { active: false });
  }

  async createPlanPrice(input: {
    productId: string;
    amount: number;
    durationMonths: number;
  }) {
    const stripe = this.getClient();
    return stripe.prices.create({
      product: input.productId,
      currency: BILLING_CURRENCY,
      unit_amount: Math.round(input.amount * 100),
      recurring: {
        interval: 'month',
        interval_count: input.durationMonths,
      },
    });
  }

  async archivePrice(priceId: string) {
    const stripe = this.getClient();
    return stripe.prices.update(priceId, { active: false });
  }
}
