import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import type { User } from '@supabase/supabase-js';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SupabaseAuthGuard } from '../../common/guards/supabase-auth.guard';
import { StartIdentitySessionDto } from './dto/start-identity-session.dto';
import { IdentityVerificationService } from './identity-verification.service';

@Controller('worker/identity')
@UseGuards(SupabaseAuthGuard)
export class IdentityVerificationController {
  constructor(private readonly identityVerification: IdentityVerificationService) {}

  @Post('sessions')
  start(@CurrentUser() user: User, @Body() body: StartIdentitySessionDto) {
    return this.identityVerification.startForUser(user.id, body);
  }

  @Get('sessions/current')
  current(@CurrentUser() user: User) {
    return this.identityVerification.getCurrentForUser(user.id);
  }
}
