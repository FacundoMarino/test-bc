import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import type { User } from '@supabase/supabase-js';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SupabaseAuthGuard } from '../../common/guards/supabase-auth.guard';
import { CreateCheckoutSessionDto } from './dto/checkout-session.dto';
import { ConfirmCheckoutDto } from './dto/confirm-checkout.dto';
import { BillingService } from './billing.service';

@Controller()
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('plans')
  @UseGuards(SupabaseAuthGuard)
  plans(@CurrentUser() user: User) {
    return this.billingService.listActivePlans(user.id);
  }

  @Post('billing/checkout-session')
  @UseGuards(SupabaseAuthGuard)
  createCheckoutSession(
    @CurrentUser() user: User,
    @Body() dto: CreateCheckoutSessionDto,
  ) {
    return this.billingService.createCheckoutSession(user.id, dto.planId);
  }

  @Post('billing/confirm-checkout')
  @UseGuards(SupabaseAuthGuard)
  confirmCheckout(
    @CurrentUser() user: User,
    @Body() dto: ConfirmCheckoutDto,
  ) {
    return this.billingService.confirmCheckout(user.id, dto.sessionId);
  }

  @Get('billing/subscription')
  @UseGuards(SupabaseAuthGuard)
  getMySubscription(@CurrentUser() user: User) {
    return this.billingService.getCurrentSubscription(user.id);
  }

  @Post('billing/portal')
  @UseGuards(SupabaseAuthGuard)
  createPortal(@CurrentUser() user: User) {
    return this.billingService.createCustomerPortal(user.id);
  }
}
