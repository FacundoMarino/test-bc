import { Module } from '@nestjs/common';
import { AdminGuard } from '../../common/guards/admin.guard';
import { SupabaseAuthGuard } from '../../common/guards/supabase-auth.guard';
import { AdminDashboardController } from './admin-dashboard.controller';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminLocationsController } from './admin-locations.controller';
import { AdminLocationsService } from './admin-locations.service';
import { AdminPlansController } from './admin-plans.controller';
import { AdminPlansService } from './admin-plans.service';
import { AdminReviewsController } from './admin-reviews.controller';
import { AdminReviewsService } from './admin-reviews.service';
import { AdminServicesController } from './admin-services.controller';
import { AdminServicesService } from './admin-services.service';
import { AdminSubscriptionsController } from './admin-subscriptions.controller';
import { AdminSubscriptionsService } from './admin-subscriptions.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { AdminVerificationsController } from './admin-verifications.controller';
import { AdminVerificationsService } from './admin-verifications.service';
import { BillingModule } from '../billing/billing.module';
import { IdentityVerificationModule } from '../identity-verification/identity-verification.module';

@Module({
  imports: [BillingModule, IdentityVerificationModule],
  controllers: [
    AdminDashboardController,
    AdminVerificationsController,
    AdminUsersController,
    AdminServicesController,
    AdminLocationsController,
    AdminPlansController,
    AdminSubscriptionsController,
    AdminReviewsController,
  ],
  providers: [
    SupabaseAuthGuard,
    AdminGuard,
    AdminDashboardService,
    AdminVerificationsService,
    AdminUsersService,
    AdminServicesService,
    AdminLocationsService,
    AdminPlansService,
    AdminSubscriptionsService,
    AdminReviewsService,
  ],
})
export class AdminModule {}
