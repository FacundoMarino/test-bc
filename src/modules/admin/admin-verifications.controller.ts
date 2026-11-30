import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../../common/guards/admin.guard';
import { AdminVerificationsService } from './admin-verifications.service';
import {
  ListVerificationsDto,
  RejectVerificationDto,
} from './dto/verifications.dto';

@Controller('admin/verifications')
@UseGuards(AdminGuard)
export class AdminVerificationsController {
  constructor(private readonly verificationsService: AdminVerificationsService) {}

  @Get()
  list(@Query() query: ListVerificationsDto) {
    return this.verificationsService.list(query);
  }

  @Get(':workerProfileId')
  getById(@Param('workerProfileId', ParseUUIDPipe) workerProfileId: string) {
    return this.verificationsService.getById(workerProfileId);
  }

  @Post(':workerProfileId/sync-identity')
  syncIdentity(
    @Param('workerProfileId', ParseUUIDPipe) workerProfileId: string,
  ) {
    return this.verificationsService.getById(workerProfileId);
  }

  @Post(':workerProfileId/approve')
  approve(@Param('workerProfileId', ParseUUIDPipe) workerProfileId: string) {
    return this.verificationsService.approve(workerProfileId);
  }

  @Post(':workerProfileId/reject')
  reject(
    @Param('workerProfileId', ParseUUIDPipe) workerProfileId: string,
    @Body() dto: RejectVerificationDto,
  ) {
    return this.verificationsService.reject(workerProfileId, dto);
  }
}
