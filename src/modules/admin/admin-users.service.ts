import { Injectable, NotFoundException } from '@nestjs/common';
import { AccountStatus } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { BanUserDto } from './dto/users.dto';

function workerDisplayName(profile: {
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
}): string {
  if (profile.businessName?.trim()) return profile.businessName.trim();
  return (
    [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() ||
    'Sin nombre'
  );
}

@Injectable()
export class AdminUsersService {
  constructor(private readonly prisma: PrismaService) {}

  async listWorkers() {
    const workers = await this.prisma.workerProfile.findMany({
      include: {
        user: {
          select: {
            id: true,
            email: true,
            accountStatus: true,
            banReason: true,
            createdAt: true,
          },
        },
        ranking: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return workers.map((w) => ({
      id: w.id,
      userId: w.userId,
      nombre: workerDisplayName(w),
      email: w.user.email,
      tipo: w.accountType === 'COMPANY' ? 'Empresa' : 'Particular',
      ciudad: w.locality ?? '—',
      verificationStatus: w.verificationStatus,
      subscriptionStatus: w.subscriptionStatus,
      isActive: w.isActive,
      accountStatus: w.user.accountStatus,
      rating: w.ranking ? Number(w.ranking.avgRating) : 0,
      createdAt: w.createdAt.toISOString(),
    }));
  }

  async listClients() {
    const clients = await this.prisma.clientProfile.findMany({
      include: {
        user: {
          select: {
            id: true,
            email: true,
            accountStatus: true,
            banReason: true,
            createdAt: true,
          },
        },
        _count: { select: { reviewsWritten: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return clients.map((c) => ({
      id: c.id,
      userId: c.userId,
      nombre:
        [c.firstName, c.lastName].filter(Boolean).join(' ').trim() ||
        c.businessName ||
        'Sin nombre',
      email: c.user.email,
      ciudad: c.city ?? '—',
      fechaAlta: c.createdAt.toISOString(),
      cantidadResenas: c._count.reviewsWritten,
      accountStatus: c.user.accountStatus,
      clientType: c.clientType,
    }));
  }

  async ban(userId: string, dto: BanUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const reason = [dto.reason, dto.comment].filter(Boolean).join(' — ');

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        accountStatus: AccountStatus.BANNED,
        banReason: reason,
        bannedAt: new Date(),
      },
      select: {
        id: true,
        email: true,
        role: true,
        accountStatus: true,
        banReason: true,
        bannedAt: true,
      },
    });
  }

  async unban(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        accountStatus: AccountStatus.ACTIVE,
        banReason: null,
        bannedAt: null,
      },
      select: {
        id: true,
        email: true,
        role: true,
        accountStatus: true,
        banReason: true,
        bannedAt: true,
      },
    });
  }
}
