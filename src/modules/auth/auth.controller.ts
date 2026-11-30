import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { User } from '@supabase/supabase-js';
import { AuthService } from './auth.service';
import { SignUpDto } from './dto/sign-up.dto';
import { SignInDto } from './dto/sign-in.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { RefreshSessionDto } from './dto/refresh-session.dto';
import { SupabaseAuthGuard } from '../../common/guards/supabase-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';

const workerProfileInclude = {
  services: true,
  identityDocuments: true,
  subscriptions: {
    include: {
      planCatalog: {
        select: { name: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  },
  reviewsReceived: true,
  ranking: true,
} as const;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('sign-up')
  async signUp(@Body() body: SignUpDto) {
    return this.authService.signUp(body);
  }

  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  async signIn(@Body() body: SignInDto) {
    return this.authService.signIn(body);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() body: RefreshSessionDto) {
    return this.authService.refreshSession(body);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() body: ForgotPasswordDto) {
    return this.authService.forgotPassword(body.email);
  }

  @Post('resend-confirmation')
  @HttpCode(HttpStatus.OK)
  async resendConfirmation(@Body() body: ForgotPasswordDto) {
    return this.authService.resendConfirmation(body.email);
  }

  @Get('me')
  @UseGuards(SupabaseAuthGuard)
  async me(@CurrentUser() user: User) {
    const account = await this.prisma.user.findUnique({
      where: { id: user.id },
      include: {
        clientProfile: {
          include: {
            reviewsWritten: true,
            subscriptions: {
              where: { isActive: true },
              include: { planCatalog: true },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
        workerProfile: {
          include: workerProfileInclude,
        },
        searchFilters: true,
      },
    });

    return { user, account };
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SupabaseAuthGuard)
  async changePassword(
    @CurrentUser() user: User,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user.id, user.email, dto);
  }
}
