import { Module } from '@nestjs/common';
import { WorkerOnboardingController } from './worker-onboarding.controller';
import { WorkerOnboardingService } from './worker-onboarding.service';

@Module({
  controllers: [WorkerOnboardingController],
  providers: [WorkerOnboardingService],
})
export class WorkerOnboardingModule {}
