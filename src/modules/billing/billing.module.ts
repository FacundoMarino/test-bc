import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/guards/supabase-auth.guard';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { BillingWebhookController } from './billing-webhook.controller';
import { StripeService } from './stripe.service';

@Module({
  controllers: [BillingController, BillingWebhookController],
  providers: [SupabaseAuthGuard, BillingService, StripeService],
  exports: [StripeService, BillingService],
})
export class BillingModule {}
