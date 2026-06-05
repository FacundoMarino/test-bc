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
      user: { findUnique: jest.fn() },
    } as unknown as jest.Mocked<Pick<PrismaService, 'user'>>;

    controller = new AuthController(authService, prisma as unknown as PrismaService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should call authService.signUp', async () => {
    const dto = { email: 'a', password: 'b' } as SignUpDto;
    authService.signUp.mockResolvedValue({ ok: true } as never);

    await controller.signUp(dto);

    expect(authService.signUp).toHaveBeenCalledWith(dto);
  });

  it('should call authService.signIn', async () => {
    const dto = { email: 'a', password: 'b' } as SignInDto;
    authService.signIn.mockResolvedValue({ token: 'x' } as never);

    await controller.signIn(dto);

    expect(authService.signIn).toHaveBeenCalledWith(dto);
  });

  it('me should return user and account with client/worker profiles', async () => {
    const user = { id: 'u', email: 'e@test.com' } as never;
    const account = {
      id: 'u',
      clientProfile: { id: 'cp1', city: 'Madrid' },
      workerProfile: null,
      searchFilters: [],
    };
    prisma.user.findUnique.mockResolvedValue(account as never);

    const result = await controller.me(user);

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'u' },
      include: {
        clientProfile: { include: { reviewsWritten: true } },
        workerProfile: {
          include: {
            services: true,
            identityDocuments: true,
            subscriptions: true,
            reviewsReceived: true,
            ranking: true,
          },
        },
        searchFilters: true,
      },
    });
    expect(result).toEqual({ user, account });
  });
});
