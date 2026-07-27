import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AccountStatus, UserRole } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  RequestWithUser,
  SupabaseAuthGuard,
} from './supabase-auth.guard';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly authGuard: SupabaseAuthGuard,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await this.authGuard.canActivate(context);

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const supabaseUser = request.user;
    if (!supabaseUser?.id) {
      throw new UnauthorizedException('Missing authenticated user');
    }

    const account = await this.prisma.user.findUnique({
      where: { id: supabaseUser.id },
      select: { role: true, accountStatus: true },
    });

    if (!account) {
      throw new ForbiddenException('Account not found');
    }

    if (account.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Admin access required');
    }

    if (account.accountStatus !== AccountStatus.ACTIVE) {
      throw new ForbiddenException('Account is not active');
    }

    return true;
  }
}
