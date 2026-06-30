import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import type { User } from '@supabase/supabase-js';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SupabaseAuthGuard } from '../../common/guards/supabase-auth.guard';
import {
  UpdateAvailabilityDto,
  UpdateLanguageDto,
  UpdateLocationDto,
  UpdatePersonalInfoDto,
  UpdateProfessionalInfoDto,
  UpdateRateDto,
  UpdateServicesDto,
} from './dto/update-worker-profile.dto';
import { WorkerProfileService } from './worker-profile.service';

@Controller('worker/profile')
@UseGuards(SupabaseAuthGuard)
export class WorkerProfileController {
  constructor(private readonly workerProfileService: WorkerProfileService) {}

  @Get()
  get(@CurrentUser() user: User) {
    return this.workerProfileService.get(user.id);
  }

  @Patch('personal')
  updatePersonal(@CurrentUser() user: User, @Body() body: UpdatePersonalInfoDto) {
    return this.workerProfileService.updatePersonal(user.id, body);
  }

  @Patch('language')
  updateLanguage(@CurrentUser() user: User, @Body() body: UpdateLanguageDto) {
    return this.workerProfileService.updateLanguage(user.id, body);
  }

  @Patch('professional')
  updateProfessional(
    @CurrentUser() user: User,
    @Body() body: UpdateProfessionalInfoDto,
  ) {
    return this.workerProfileService.updateProfessional(user.id, body);
  }

  @Patch('services')
  updateServices(@CurrentUser() user: User, @Body() body: UpdateServicesDto) {
    return this.workerProfileService.updateServices(user.id, body);
  }

  @Patch('rate')
  updateRate(@CurrentUser() user: User, @Body() body: UpdateRateDto) {
    return this.workerProfileService.updateRate(user.id, body);
  }

  @Patch('availability')
  updateAvailability(
    @CurrentUser() user: User,
    @Body() body: UpdateAvailabilityDto,
  ) {
    return this.workerProfileService.updateAvailability(user.id, body);
  }

  @Patch('location')
  updateLocation(@CurrentUser() user: User, @Body() body: UpdateLocationDto) {
    return this.workerProfileService.updateLocation(user.id, body);
  }
}
