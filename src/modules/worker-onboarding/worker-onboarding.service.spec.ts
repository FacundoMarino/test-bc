import { BadRequestException } from '@nestjs/common';
import { UserRole } from '../../generated/prisma/client';

jest.mock('../../prisma/prisma.service', () => {
  class PrismaServiceMock {}
  return { PrismaService: PrismaServiceMock };
});

import { WorkerOnboardingService } from './worker-onboarding.service';
import type { PrismaService } from '../../prisma/prisma.service';

describe('WorkerOnboardingService', () => {
  let service: WorkerOnboardingService;
  let prisma: jest.Mocked<
    Pick<PrismaService, 'user' | 'workerProfile' | '$transaction'>
  >;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn() },
      workerProfile: { findUniqueOrThrow: jest.fn() },
      $transaction: jest.fn((fn) =>
        fn({
          service: {
            deleteMany: jest.fn(),
            createMany: jest.fn(),
          },
          workerProfile: { update: jest.fn() },
        }),
      ),
    } as unknown as jest.Mocked<
      Pick<PrismaService, 'user' | 'workerProfile' | '$transaction'>
    >;

    service = new WorkerOnboardingService(prisma as unknown as PrismaService);
  });

  it('should reject onboarding for non-worker users', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      role: UserRole.CLIENT,
      workerProfile: null,
    } as never);

    await expect(service.getForUser('u1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('should return onboarding state for worker', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      role: UserRole.WORKER,
      workerProfile: {
        onboardingStep: 'SERVICES',
        onboardingCompletedAt: null,
        verificationStatus: 'PENDING',
        subscriptionStatus: 'NONE',
        accountType: null,
        businessName: null,
        hourlyRate: null,
        country: null,
        locality: null,
        address: null,
        experienceYears: null,
        aboutMe: null,
        phone: null,
        photoUrl: null,
        availability: {},
        onboardingDraft: {},
        services: [{ name: 'Limpieza hogar' }],
        identityDocuments: [],
      },
    } as never);

    const result = await service.getForUser('u1');

    expect(result.step).toBe('SERVICES');
    expect(result.data.services).toEqual(['Limpieza hogar']);
    expect(result.completed).toBe(false);
    expect(result.verificationStatus).toBe('PENDING');
  });

  it('should complete onboarding, keep verification pending and create identity document', async () => {
    const profileId = 'wp1';
    const tx = {
      service: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
      workerProfile: { update: jest.fn() },
      identityDocument: { create: jest.fn() },
    };

    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      role: UserRole.WORKER,
      workerProfile: {
        id: profileId,
        onboardingStep: 'IDENTITY',
        onboardingCompletedAt: null,
        verificationStatus: 'PENDING',
        subscriptionStatus: 'NONE',
        accountType: null,
        businessName: null,
        hourlyRate: null,
        country: null,
        locality: null,
        address: null,
        experienceYears: null,
        aboutMe: null,
        phone: null,
        photoUrl: null,
        availability: {},
        onboardingDraft: {},
        services: [],
        identityDocuments: [],
      },
    } as never);

    prisma.$transaction.mockImplementation(async (fn) => fn(tx));

    prisma.workerProfile.findUniqueOrThrow.mockResolvedValue({
      onboardingStep: 'COMPLETED',
      onboardingCompletedAt: new Date('2026-06-04T12:00:00.000Z'),
      verificationStatus: 'PENDING',
      subscriptionStatus: 'NONE',
      accountType: null,
      businessName: null,
      hourlyRate: null,
      country: null,
      locality: null,
      address: null,
      experienceYears: null,
      aboutMe: null,
      phone: null,
      photoUrl: null,
      availability: {},
      onboardingDraft: { documentsUploaded: true },
      services: [],
      identityDocuments: [{ docType: 'DNI' }],
    } as never);

    const result = await service.updateForUser('u1', {
      step: 'COMPLETED',
      identityDocType: 'DNI',
      onboardingDraft: { documentsUploaded: true },
    });

    expect(tx.workerProfile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          onboardingStep: 'COMPLETED',
          verificationStatus: 'PENDING',
        }),
      }),
    );
    expect(tx.identityDocument.create).toHaveBeenCalledWith({
      data: {
        workerProfileId: profileId,
        docType: 'DNI',
        fileUrl: 'pending-upload',
      },
    });
    expect(result.completed).toBe(true);
    expect(result.verificationStatus).toBe('PENDING');
  });
});
