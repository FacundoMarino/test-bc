import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../../common/guards/admin.guard';
import { AdminUsersService } from './admin-users.service';
import { BanUserDto } from './dto/users.dto';

@Controller('admin/users')
@UseGuards(AdminGuard)
export class AdminUsersController {
  constructor(private readonly usersService: AdminUsersService) {}

  @Get('workers')
  listWorkers() {
    return this.usersService.listWorkers();
  }

  @Get('clients')
  listClients() {
    return this.usersService.listClients();
  }

  @Post(':userId/ban')
  ban(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: BanUserDto,
  ) {
    return this.usersService.ban(userId, dto);
  }

  @Post(':userId/unban')
  unban(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.usersService.unban(userId);
  }
}
