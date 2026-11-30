import { Injectable, NotFoundException } from '@nestjs/common';
import {
  IdentityDocStatus,
  Prisma,
  VerificationStatus,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { IdentityVerificationService } from '../identity-verification/identity-verification.service';
import {
  ListVerificationsDto,
  RejectVerificationDto,
} from './dto/verifications.dto';

function displayName(profile: {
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
export class AdminVerificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identityVerification: IdentityVerificationService,
  ) {}

  async list(query: ListVerificationsDto) {
    const where: Prisma.WorkerProfileWhereInput = {};

    if (query.status) {
      where.verificationStatus = query.status;
    }
    if (query.accountType) {
      where.accountType = query.accountType;
    }
    if (query.locality) {
      where.locality = { equals: query.locality, mode: 'insensitive' };
    }
    if (query.q?.trim()) {
      const q = query.q.trim();
      where.OR = [
        { firstName: { contains: q, mode: 'insensitive' } },
        { lastName: { contains: q, mode: 'insensitive' } },
        { businessName: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
      ];
    }

    const profiles = await this.prisma.workerProfile.findMany({
      where,
      include: {
        services: true,
        identityDocuments: { orderBy: { submittedAt: 'desc' } },
        identityVerificationSessions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { status: true },
        },
        user: { select: { email: true, accountStatus: true, createdAt: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return profiles.map((p) => ({
      id: p.id,
      userId: p.userId,
      nombre: displayName(p),
      email: p.user.email,
      tipo: p.accountType === 'COMPANY' ? 'Empresa' : 'Particular',
      accountType: p.accountType,
      ciudad: p.locality ?? '—',
      country: p.country,
      fechaSolicitud: p.createdAt.toISOString(),
      estado: p.verificationStatus,
      telefono: p.phone,
      photoUrl: p.photoUrl,
      accountStatus: p.user.accountStatus,
      namirialStatus: p.identityVerificationSessions[0]?.status ?? null,
    }));
  }

  async getById(workerProfileId: string) {
    await this.identityVerification.tryRefreshLatest(workerProfileId);

    const p = await this.prisma.workerProfile.findUnique({
      where: { id: workerProfileId },
      include: {
        services: true,
        identityDocuments: { orderBy: { submittedAt: 'desc' } },
        identityVerificationSessions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        user: { select: { email: true, accountStatus: true, createdAt: true } },
        ranking: true,
      },
    });

    if (!p) throw new NotFoundException('Worker profile not found');

    return {
      id: p.id,
      userId: p.userId,
      nombre: displayName(p),
      email: p.user.email,
      tipo: p.accountType === 'COMPANY' ? 'Empresa' : 'Particular',
      accountType: p.accountType,
      ciudad: p.locality ?? '—',
      country: p.country,
      address: p.address,
      zona: [p.locality, p.country].filter(Boolean).join(' · ') || '—',
      fechaSolicitud: p.createdAt.toISOString(),
      estado: p.verificationStatus,
      rejectionReason: p.rejectionReason,
      reviewedAt: p.reviewedAt?.toISOString() ?? null,
      telefono: p.phone,
      bio: p.aboutMe,
      anios: p.experienceYears,
      tarifa: p.hourlyRate != null ? Number(p.hourlyRate) : null,
      photoUrl: p.photoUrl,
      availability: p.availability,
      servicios: p.services.map((s) => s.name),
      documentos: p.identityDocuments.map((d) => ({
        id: d.id,
        docType: d.docType,
        fileUrl: d.fileUrl,
        status: d.status,
        rejectionReason: d.rejectionReason,
        submittedAt: d.submittedAt.toISOString(),
        reviewedAt: d.reviewedAt?.toISOString() ?? null,
      })),
      ranking: p.ranking
        ? {
            avgRating: Number(p.ranking.avgRating),
            reviewCount: p.ranking.reviewCount,
          }
        : null,
      identidad: p.identityVerificationSessions[0]
        ? this.identityVerification.toAdminView(
            p.identityVerificationSessions[0],
            p.verificationStatus,
          )
        : null,
    };
  }

  async approve(workerProfileId: string) {
    const existing = await this.prisma.workerProfile.findUnique({
      where: { id: workerProfileId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Worker profile not found');

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.workerProfile.update({
        where: { id: workerProfileId },
        data: {
          verificationStatus: VerificationStatus.VERIFIED,
          rejectionReason: null,
          reviewedAt: now,
        },
      }),
      this.prisma.identityDocument.updateMany({
        where: {
          workerProfileId,
          status: IdentityDocStatus.PENDING,
        },
        data: {
          status: IdentityDocStatus.VERIFIED,
          reviewedAt: now,
          rejectionReason: null,
        },
      }),
    ]);

    return this.getById(workerProfileId);
  }

  async reject(workerProfileId: string, dto: RejectVerificationDto) {
    const existing = await this.prisma.workerProfile.findUnique({
      where: { id: workerProfileId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Worker profile not found');

    const reason = [dto.reason, dto.comment].filter(Boolean).join(' — ');
    const now = new Date();

    await this.prisma.$transaction([
      this.prisma.workerProfile.update({
        where: { id: workerProfileId },
        data: {
          verificationStatus: VerificationStatus.REJECTED,
          rejectionReason: reason,
          reviewedAt: now,
        },
      }),
      this.prisma.identityDocument.updateMany({
        where: {
          workerProfileId,
          status: IdentityDocStatus.PENDING,
        },
        data: {
          status: IdentityDocStatus.REJECTED,
          rejectionReason: reason,
          reviewedAt: now,
        },
      }),
    ]);

    return this.getById(workerProfileId);
  }
}
