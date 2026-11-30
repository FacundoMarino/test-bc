import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import type { User } from '@supabase/supabase-js';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SupabaseAuthGuard } from '../../common/guards/supabase-auth.guard';
import { UnlockContactDto } from './dto/unlock-contact.dto';
import { ContactsService } from './contacts.service';

@Controller('contacts')
@UseGuards(SupabaseAuthGuard)
export class ContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  @Get('quota')
  quota(@CurrentUser() user: User) {
    return this.contactsService.getQuotaSummary(user.id);
  }

  @Get('worker/:workerProfileId')
  getUnlocked(
    @CurrentUser() user: User,
    @Param('workerProfileId', ParseUUIDPipe) workerProfileId: string,
  ) {
    return this.contactsService.getUnlockedContact(user.id, workerProfileId);
  }

  @Post('unlock')
  unlock(@CurrentUser() user: User, @Body() dto: UnlockContactDto) {
    return this.contactsService.unlock(user.id, dto.workerProfileId);
  }
}
