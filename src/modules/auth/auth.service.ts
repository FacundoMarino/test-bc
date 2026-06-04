import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { SupabaseService } from '../../supabase/supabase.service';
import { SignUpDto } from './dto/sign-up.dto';
import { SignInDto } from './dto/sign-in.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { RefreshSessionDto } from './dto/refresh-session.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly prisma: PrismaService,
  ) {}

  private getRequiredEnv(name: string): string {
    const value = process.env[name]?.trim();
    if (!value) {
      throw new InternalServerErrorException(
        `Missing required environment variable: ${name}`,
      );
    }
    return value;
  }

  private buildProfileData(
    userId: string,
    payload: SignUpDto,
  ): Prisma.ProfileCreateInput {
    const availability = (payload.availability ?? {}) as Prisma.InputJsonValue;

    return {
      id: userId,
      email: payload.email,
      firstName: payload.firstName ?? null,
      lastName: payload.lastName ?? null,
      businessName: payload.businessName ?? null,
      phone: payload.phone ?? null,
      address: payload.address ?? null,
      locality: payload.locality ?? null,
      country: payload.country ?? null,
      photoUrl: payload.photoUrl ?? null,
      aboutMe: payload.aboutMe ?? null,
      service: payload.service ?? null,
      availability,
      hourlyRate:
        payload.hourlyRate != null
          ? new Prisma.Decimal(payload.hourlyRate)
          : null,
      accountType: payload.accountType ?? null,
    };
  }

  private async createProfile(userId: string, payload: SignUpDto): Promise<void> {
    await this.prisma.profile.create({
      data: this.buildProfileData(userId, payload),
    });
  }

  async signUp(payload: SignUpDto) {
    const client = this.supabaseService.getClient();
    const emailRedirectTo = this.getRequiredEnv('EMAIL_CONFIRMATION_REDIRECT_URL');

    const { data, error } = await client.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        emailRedirectTo,
      },
    });

    if (error) {
      throw new UnauthorizedException(error.message);
    }

    if (data.user?.id) {
      await this.createProfile(data.user.id, payload);
    }

    return {
      user: data.user,
      message:
        'User registered successfully. Please confirm your email if required.',
    };
  }

  async signIn(payload: SignInDto) {
    const client = this.supabaseService.getClient();

    const { data, error } = await client.auth.signInWithPassword({
      email: payload.email,
      password: payload.password,
    });

    if (error || !data.session) {
      throw new UnauthorizedException(error?.message ?? 'Invalid credentials');
    }

    return {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      user: data.user,
    };
  }

  async forgotPassword(email: string) {
    const client = this.supabaseService.getClient();
    const redirectTo = this.getRequiredEnv('PASSWORD_RESET_REDIRECT_URL');

    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    if (error) {
      throw new UnauthorizedException(error.message);
    }

    return {
      message:
        'If an account exists with this email, you will receive a password reset link.',
    };
  }

  async changePassword(
    userId: string,
    userEmail: string | undefined,
    dto: ChangePasswordDto,
  ) {
    if (!userEmail) {
      throw new BadRequestException('User email is missing');
    }

    const client = this.supabaseService.getClient();

    const { error: signInError } = await client.auth.signInWithPassword({
      email: userEmail,
      password: dto.currentPassword,
    });

    if (signInError) {
      throw new BadRequestException('Current password is incorrect');
    }

    const { error: updateError } = await client.auth.admin.updateUserById(
      userId,
      { password: dto.newPassword },
    );

    if (updateError) {
      throw new BadRequestException(updateError.message);
    }

    return { message: 'Password changed successfully' };
  }

  async refreshSession(body: RefreshSessionDto) {
    const supabase = this.supabaseService.getClient();

    const { data, error } = await supabase.auth.refreshSession({
      refresh_token: body.refreshToken,
    });

    if (error || !data.session) {
      throw new UnauthorizedException(
        error?.message ?? 'Session refresh failed',
      );
    }

    return {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      user: data.user,
    };
  }
}
