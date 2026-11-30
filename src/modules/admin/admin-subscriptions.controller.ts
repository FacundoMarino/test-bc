import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../../common/guards/admin.guard';
import {
  ActivateSubscriptionDto,
  ListSubscriptionsDto,
} from './dto/subscriptions.dto';
import { AdminSubscriptionsService } from './admin-subscriptions.service';

@Controller('admin/subscriptions')
@UseGuards(AdminGuard)
export class AdminSubscriptionsController {
  constructor(
    private readonly subscriptionsService: AdminSubscriptionsService,
  ) {}

  @Get()
  list(@Query() dto: ListSubscriptionsDto) {
    return this.subscriptionsService.list(dto);
  }

  @Post('activate')
  activate(@Body() dto: ActivateSubscriptionDto) {
    return this.subscriptionsService.activate(dto);
  }

  @Post(':subscriptionId/pause')
  pause(@Param('subscriptionId', ParseUUIDPipe) subscriptionId: string) {
    return this.subscriptionsService.pause(subscriptionId);
  }
}
