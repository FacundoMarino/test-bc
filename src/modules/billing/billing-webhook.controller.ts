import { BadRequestException, Controller, Headers, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { BillingService } from './billing.service';

type StripeRequest = Request & { rawBody?: Buffer };

@Controller('billing')
export class BillingWebhookController {
  constructor(private readonly billingService: BillingService) {}

  @Post('webhook')
  webhook(
    @Headers('stripe-signature') signature: string | undefined,
    @Req() req: StripeRequest,
  ) {
    if (!signature) {
      throw new BadRequestException('Missing Stripe signature header');
    }
    if (!req.rawBody) {
      throw new BadRequestException('Missing raw request body for Stripe webhook');
    }

    return this.billingService.handleWebhook(signature, req.rawBody);
  }
}
