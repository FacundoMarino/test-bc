import {
  BadRequestException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import { UserRole, ProfileAccountType } from '../../generated/prisma/client';

jest.mock('../../prisma/prisma.service', () => {
  class PrismaServiceMock {}
  return { PrismaService: PrismaServiceMock };
});

import { AuthService } from './auth.service';
import { SupabaseService } from '../../supabase/supabase.service';
import { SignUpDto } from './dto/sign-up.dto';
import { SignInDto } from './dto/sign-in.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { RefreshSessionDto } from './dto/refresh-session.dto';

type SupabaseAuthClientMock = {
  auth: {
    signUp: jest.Mock;
    signInWithPassword: jest.Mock;
    resetPasswordForEmail: jest.Mock;
    refreshSession: jest.Mock;
    admin: {
      updateUserById: jest.Mock;
    };
  };
};

describe('AuthService', () => {
  let service: AuthService;
  let supabaseService: jest.Mocked<SupabaseService>;
  let client: SupabaseAuthClientMock;
  let prisma: jest.Mocked<Pick<PrismaService, 'user' | 'profile'>>;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    process.env.EMAIL_CONFIRMATION_REDIRECT_URL =
      'http://localhost:3000/confirm-email';
    process.env.PASSWORD_RESET_REDIRECT_URL =
      'http://localhost:3000/reset-password';

    client = {
      auth: {
        signUp: jest.fn(),
        signInWithPassword: jest.fn(),
        resetPasswordForEmail: jest.fn(),
        refreshSession: jest.fn(),
        admin: {
          updateUserById: jest.fn(),
        },
      },
    };

    supabaseService = {
      getClient: jest.fn().mockReturnValue(client),
    } as unknown as jest.Mocked<SupabaseService>;

    prisma = {
      user: {
        create: jest.fn().mockResolvedValue({}),
      },
      profile: {
        create: jest.fn().mockResolvedValue({}),
      },
    } as unknown as jest.Mocked<Pick<PrismaService, 'user' | 'profile'>>;

    service = new AuthService(
      supabaseService,
      prisma as unknown as PrismaService,
    );
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('signUp', () => {
    it('should sign up user, create user row and profile', async () => {
      const dto: SignUpDto = {
        email: 'test@example.com',
        password: 'Password123!',
        role: UserRole.WORKER,
        firstName: 'Ana',
        lastName: 'García',
        accountType: ProfileAccountType.INDEPENDENT,
        hourlyRate: 50,
        services: ['Plumbing', 'Electrical'],
      };

      const user = {
        id: 'user-id',
        email: dto.email,
        email_confirmed_at: null,
      };

      client.auth.signUp.mockResolvedValue({
        data: { user },
        error: null,
      });

      const result = await service.signUp(dto);

      expect(client.auth.signUp).toHaveBeenCalledWith({
        email: dto.email,
        password: dto.password,
        options: {
          emailRedirectTo: 'http://localhost:3000/confirm-email',
        },
      });
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          id: 'user-id',
          email: dto.email,
          role: UserRole.WORKER,
          emailVerified: false,
          preferredLanguage: null,
        },
      });
      expect(prisma.profile.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          user: { connect: { id: 'user-id' } },
          firstName: 'Ana',
          lastName: 'García',
          accountType: ProfileAccountType.INDEPENDENT,
          services: {
            create: [{ name: 'Plumbing' }, { name: 'Electrical' }],
          },
        }),
      });
      expect(result).toEqual({
        user,
        message: expect.stringContaining('User registered successfully'),
      });
    });

    it('should throw UnauthorizedException on error', async () => {
      client.auth.signUp.mockResolvedValue({
        data: { user: null },
        error: { message: 'error' },
      });

      await expect(service.signUp({} as SignUpDto)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('should throw when EMAIL_CONFIRMATION_REDIRECT_URL is missing', async () => {
      delete process.env.EMAIL_CONFIRMATION_REDIRECT_URL;

      await expect(
        service.signUp({
          email: 'a@b.com',
          password: 'secret1',
        } as SignUpDto),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });

  describe('signIn', () => {
    it('should return tokens and user on success', async () => {
      const dto: SignInDto = {
        email: 'test@example.com',
        password: 'Password123!',
      };

      const session = {
        access_token: 'access',
        refresh_token: 'refresh',
      };
      const user = { id: 'user-id', email: dto.email };

      client.auth.signInWithPassword.mockResolvedValue({
        data: { session, user },
        error: null,
      });

      const result = await service.signIn(dto);

      expect(result).toEqual({
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
        user,
      });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException when session is missing', async () => {
      client.auth.signInWithPassword.mockResolvedValue({
        data: { session: null, user: null },
        error: null,
      });

      await expect(service.signIn({} as SignInDto)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  describe('forgotPassword', () => {
    it('should succeed when resetPasswordForEmail has no error', async () => {
      client.auth.resetPasswordForEmail.mockResolvedValue({
        data: {},
        error: null,
      });

      const result = await service.forgotPassword('test@example.com');

      expect(client.auth.resetPasswordForEmail).toHaveBeenCalledWith(
        'test@example.com',
        { redirectTo: 'http://localhost:3000/reset-password' },
      );
      expect(result.message).toContain('password reset link');
    });
  });

  describe('changePassword', () => {
    it('should change password successfully', async () => {
      const dto: ChangePasswordDto = {
        currentPassword: 'old',
        newPassword: 'new',
      };

      client.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
      client.auth.admin.updateUserById.mockResolvedValue({ data: {}, error: null });

      const result = await service.changePassword(
        'user-id',
        'mail@test.com',
        dto,
      );

      expect(result.message).toContain('Password changed successfully');
    });

    it('should throw BadRequestException if email is missing', async () => {
      await expect(
        service.changePassword('u', undefined, {
          currentPassword: 'x',
          newPassword: 'y',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('refreshSession', () => {
    it('should return new tokens on success', async () => {
      const body: RefreshSessionDto = { refreshToken: 'refresh-token' };
      const session = {
        access_token: 'new-access',
        refresh_token: 'new-refresh',
      };
      const user = { id: 'user-id' };

      client.auth.refreshSession.mockResolvedValue({
        data: { session, user },
        error: null,
      });

      const result = await service.refreshSession(body);

      expect(result).toEqual({
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
        user,
      });
    });
  });
});
