import {
  BadRequestException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import {
  UserRole,
  WorkerAccountType,
  ClientType,
} from '../../generated/prisma/client';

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
    admin: { updateUserById: jest.Mock };
  };
};

describe('AuthService', () => {
  let service: AuthService;
  let supabaseService: jest.Mocked<SupabaseService>;
  let client: SupabaseAuthClientMock;
  let prisma: jest.Mocked<
    Pick<PrismaService, 'user' | 'clientProfile' | 'workerProfile'>
  >;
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
        admin: { updateUserById: jest.fn() },
      },
    };

    supabaseService = {
      getClient: jest.fn().mockReturnValue(client),
    } as unknown as jest.Mocked<SupabaseService>;

    prisma = {
      user: { create: jest.fn().mockResolvedValue({}) },
      clientProfile: { create: jest.fn().mockResolvedValue({}) },
      workerProfile: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as jest.Mocked<
      Pick<PrismaService, 'user' | 'clientProfile' | 'workerProfile'>
    >;

    service = new AuthService(
      supabaseService,
      prisma as unknown as PrismaService,
    );
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('signUp', () => {
    it('should create user and worker profile', async () => {
      const dto: SignUpDto = {
        email: 'worker@example.com',
        password: 'Password123!',
        role: UserRole.WORKER,
        firstName: 'Ana',
        accountType: WorkerAccountType.INDEPENDENT,
        services: ['Plumbing'],
      };

      const user = { id: 'worker-id', email: dto.email };

      client.auth.signUp.mockResolvedValue({ data: { user }, error: null });

      await service.signUp(dto);

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          id: 'worker-id',
          role: UserRole.WORKER,
        }),
      });
      expect(prisma.workerProfile.create).toHaveBeenCalled();
      expect(prisma.clientProfile.create).not.toHaveBeenCalled();
    });

    it('should create user and client profile by default', async () => {
      const dto: SignUpDto = {
        email: 'client@example.com',
        password: 'Password123!',
        firstName: 'Luis',
        clientType: ClientType.PARTICULAR,
        city: 'Madrid',
        district: 'Centro',
      };

      const user = { id: 'client-id', email: dto.email };

      client.auth.signUp.mockResolvedValue({ data: { user }, error: null });

      await service.signUp(dto);

      expect(prisma.clientProfile.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          user: { connect: { id: 'client-id' } },
          firstName: 'Luis',
          city: 'Madrid',
          district: 'Centro',
        }),
      });
      expect(prisma.workerProfile.create).not.toHaveBeenCalled();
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

      const session = { access_token: 'access', refresh_token: 'refresh' };
      const user = { id: 'user-id', email: dto.email };

      client.auth.signInWithPassword.mockResolvedValue({
        data: { session, user },
        error: null,
      });

      const result = await service.signIn(dto);

      expect(result).toEqual({
        accessToken: 'access',
        refreshToken: 'refresh',
        user,
      });
    });
  });

  describe('forgotPassword', () => {
    it('should succeed when resetPasswordForEmail has no error', async () => {
      client.auth.resetPasswordForEmail.mockResolvedValue({
        data: {},
        error: null,
      });

      const result = await service.forgotPassword('test@example.com');

      expect(result.message).toContain('password reset link');
    });
  });

  describe('changePassword', () => {
    it('should change password successfully', async () => {
      client.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
      client.auth.admin.updateUserById.mockResolvedValue({ data: {}, error: null });

      const result = await service.changePassword('user-id', 'mail@test.com', {
        currentPassword: 'old',
        newPassword: 'new',
      });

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
      client.auth.refreshSession.mockResolvedValue({
        data: {
          session: { access_token: 'a', refresh_token: 'r' },
          user: { id: 'u' },
        },
        error: null,
      });

      const result = await service.refreshSession({
        refreshToken: 'r',
      } as RefreshSessionDto);

      expect(result.accessToken).toBe('a');
    });
  });
});
