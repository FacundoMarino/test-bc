import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import type { User } from '@supabase/supabase-js';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SupabaseAuthGuard } from '../../common/guards/supabase-auth.guard';
import { UpdateWorkerOnboardingDto } from './dto/update-worker-onboarding.dto';
import { WorkerOnboardingService } from './worker-onboarding.service';

@Controller('worker/onboarding')
@UseGuards(SupabaseAuthGuard)
export class WorkerOnboardingController {
  constructor(private readonly workerOnboardingService: WorkerOnboardingService) {}

  @Get()
  getOnboarding(@CurrentUser() user: User) {
    return this.workerOnboardingService.getForUser(user.id);
  }

  @Patch()
  updateOnboarding(
    @CurrentUser() user: User,
    @Body() body: UpdateWorkerOnboardingDto,
  ) {
    return this.workerOnboardingService.updateForUser(user.id, body);
  }
}
