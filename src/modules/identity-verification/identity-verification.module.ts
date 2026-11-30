import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/guards/supabase-auth.guard';
import { IdentityVerificationController } from './identity-verification.controller';
import { IdentityVerificationService } from './identity-verification.service';
import { NamirialClient } from './namirial.client';
import { NamirialWebhookController } from './namirial-webhook.controller';

@Module({
  controllers: [IdentityVerificationController, NamirialWebhookController],
  providers: [SupabaseAuthGuard, NamirialClient, IdentityVerificationService],
  exports: [IdentityVerificationService],
})
export class IdentityVerificationModule {}
