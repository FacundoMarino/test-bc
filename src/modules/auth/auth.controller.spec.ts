jest.mock('../../prisma/prisma.service', () => {
  class PrismaServiceMock {}
  return { PrismaService: PrismaServiceMock };
});

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PrismaService } from '../../prisma/prisma.service';
import { SignUpDto } from './dto/sign-up.dto';
import { SignInDto } from './dto/sign-in.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { RefreshSessionDto } from './dto/refresh-session.dto';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: jest.Mocked<AuthService>;
  let prisma: jest.Mocked<Pick<PrismaService, 'user'>>;

  beforeEach(() => {
    authService = {
      signUp: jest.fn(),
      signIn: jest.fn(),
      forgotPassword: jest.fn(),
      changePassword: jest.fn(),
      refreshSession: jest.fn(),
    } as unknown as jest.Mocked<AuthService>;

    prisma = {
      user: {
        findUnique: jest.fn(),
      },
    } as unknown as jest.Mocked<Pick<PrismaService, 'user'>>;

    controller = new AuthController(authService, prisma as unknown as PrismaService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should call authService.signUp', async () => {
    const dto = { email: 'a', password: 'b' } as SignUpDto;
    const response = { ok: true };
    authService.signUp.mockResolvedValue(response as never);

    const result = await controller.signUp(dto);

    expect(authService.signUp).toHaveBeenCalledWith(dto);
    expect(result).toBe(response);
  });

  it('should call authService.signIn', async () => {
    const dto = { email: 'a', password: 'b' } as SignInDto;
    const response = { token: 'x' };
    authService.signIn.mockResolvedValue(response as never);

    const result = await controller.signIn(dto);

    expect(authService.signIn).toHaveBeenCalledWith(dto);
    expect(result).toBe(response);
  });

  it('should call authService.refreshSession', async () => {
    const dto = { refreshToken: 'r' } as RefreshSessionDto;
    const response = { accessToken: 'a' };
    authService.refreshSession.mockResolvedValue(response as never);

    const result = await controller.refresh(dto);

    expect(authService.refreshSession).toHaveBeenCalledWith(dto);
    expect(result).toBe(response);
  });

  it('should call authService.forgotPassword', async () => {
    const dto = { email: 'a@b.com' } as ForgotPasswordDto;
    const response = { message: 'ok' };
    authService.forgotPassword.mockResolvedValue(response as never);

    const result = await controller.forgotPassword(dto);

    expect(authService.forgotPassword).toHaveBeenCalledWith(dto.email);
    expect(result).toBe(response);
  });

  it('me should return supabase user and account with profile', async () => {
    const user = { id: 'u', email: 'e@test.com' } as never;
    const account = {
      id: 'u',
      email: 'e@test.com',
      profile: { id: 'p1', firstName: 'Ana', services: [] },
    };
    prisma.user.findUnique.mockResolvedValue(account as never);

    const result = await controller.me(user);

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'u' },
      include: {
        profile: {
          include: {
            services: true,
            identityDocuments: true,
            subscriptions: true,
            reviewsReceived: true,
            ranking: true,
          },
        },
      },
    });
    expect(result).toEqual({ user, account });
  });
});
