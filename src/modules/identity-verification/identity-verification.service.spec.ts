import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

jest.mock('../../prisma/prisma.service', () => {
  class PrismaServiceMock {}
  return { PrismaService: PrismaServiceMock };
});

import { IdentityVerificationService } from './identity-verification.service';
import type { NamirialClient } from './namirial.client';
import type { PrismaService } from '../../prisma/prisma.service';

describe('IdentityVerificationService', () => {
  const profile = {
    id: 'profile-1',
    userId: 'user-1',
    verificationStatus: 'PENDING',
    firstName: 'Ana',
    lastName: 'García',
    onboardingCompletedAt: null,
  };

  function setup() {
    const prisma = {
      user: { findUnique: jest.fn() },
      identityVerificationSession: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    const namirial = {
      createRequest: jest.fn(),
      refreshLinks: jest.fn(),
      resolvePublicWizardUrl: jest.fn(async (link: string) => link),
      requestTypeId: jest.fn(),
    };
    const config = {
      get: jest.fn((key: string) =>
        key === 'NAMIRIAL_WEBHOOK_SECRET' ? 'webhook-secret' : undefined,
      ),
    };

    const service = new IdentityVerificationService(
      prisma as unknown as PrismaService,
      namirial as unknown as NamirialClient,
      config as unknown as ConfigService,
    );

    return { service, prisma, namirial };
  }

  it('reuses an open Namirial session instead of creating another request', async () => {
    const { service, prisma, namirial } = setup();
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      role: 'WORKER',
      workerProfile: profile,
    });
    const openSession = {
      id: 'session-1',
      namirialRequestId: 'request-1',
      status: 'RUNNING',
      wizardUrl: 'https://example.com/wizard',
      wizardExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
      terminationReason: null,
      docType: 'DNI',
      personData: null,
      resources: null,
      updatedAt: new Date('2026-10-27T12:00:00.000Z'),
      workerProfile: profile,
    };
    prisma.identityVerificationSession.findFirst.mockResolvedValue(openSession);

    const result = await service.startForUser('user-1', { docType: 'DNI' });

    expect(namirial.createRequest).not.toHaveBeenCalled();
    expect(namirial.refreshLinks).toHaveBeenCalledWith('request-1');
    expect(result.session.requestId).toBe('request-1');
    expect(result.session.wizardUrl).toBe('https://example.com/wizard');
    expect(result.session.resources).toEqual([]);
  });

  it('creates a Namirial request with person parameters and without custom attributes', async () => {
    const { service, prisma, namirial } = setup();
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'ana@example.com',
      role: 'WORKER',
      workerProfile: {
        ...profile,
        firstName: 'Ana',
        lastName: 'García',
        phone: '+34600111222',
      },
    });
    prisma.identityVerificationSession.findFirst.mockResolvedValue(null);
    namirial.createRequest.mockResolvedValue({
      id: 'request-new',
      status: 'CREATED',
      links: [
        {
          actor: 'userToIdentify',
          link: 'https://test-eu-ie1-api.namirialonboarding.com/api/v2/welcome?t=new',
          expiresAfter: '2026-11-29T11:21:01.000Z',
        },
      ],
    });
    prisma.identityVerificationSession.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'session-new',
        ...data,
        personData: null,
        resources: null,
        updatedAt: new Date('2026-10-27T12:00:00.000Z'),
        workerProfile: profile,
      }),
    );

    await service.startForUser('user-1', { docType: 'DNI', language: 'es' });

    expect(namirial.createRequest).toHaveBeenCalledWith({
      referenceId: 'profile-1',
      language: 'es',
      idempotencyKey: expect.any(String),
      parameters: {
        firstName: 'Ana',
        lastName: 'García',
        email: 'ana@example.com',
        phoneNumber: '+34600111222',
      },
    });
  });

  it('returns a fresh welcome URL without resolving the one-shot app link', async () => {
    const { service, prisma, namirial } = setup();
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      role: 'WORKER',
      workerProfile: profile,
    });
    const openSession = {
      id: 'session-1',
      namirialRequestId: 'request-1',
      status: 'RUNNING',
      wizardUrl: 'https://test-eu-ie1-app.namirialonboarding.com/es/request/old',
      wizardExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
      terminationReason: null,
      docType: 'DNI',
      personData: null,
      resources: null,
      updatedAt: new Date('2026-10-27T12:00:00.000Z'),
      workerProfile: profile,
    };
    prisma.identityVerificationSession.findFirst.mockResolvedValue(openSession);
    prisma.identityVerificationSession.update.mockImplementation(
      async ({ data }: { data: { wizardUrl: string; wizardExpiresAt: Date } }) => ({
        ...openSession,
        ...data,
      }),
    );
    namirial.refreshLinks.mockResolvedValue({
      links: [
        {
          actor: 'userToIdentify',
          link: 'https://test-eu-ie1-api.namirialonboarding.com/api/v2/welcome?t=fresh',
          expiresAfter: '2026-11-29T11:21:01.000Z',
        },
      ],
    });

    const result = await service.startForUser('user-1', { docType: 'DNI' });

    expect(namirial.resolvePublicWizardUrl).not.toHaveBeenCalled();
    expect(result.session.wizardUrl).toBe(
      'https://test-eu-ie1-api.namirialonboarding.com/api/v2/welcome?t=fresh',
    );
  });

  it('rejects a webhook with the wrong secret', async () => {
    const { service } = setup();

    await expect(
      service.handleWebhook('nope', {
        type: 'STATUS_UPDATE',
        request: { requestId: 'request-1', status: 'COMPLETED' },
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('ignores a webhook for a request that is not local', async () => {
    const { service, prisma } = setup();
    prisma.identityVerificationSession.findUnique.mockResolvedValue(null);

    await expect(
      service.handleWebhook('webhook-secret', {
        id: 'notification-1',
        type: 'STATUS_UPDATE',
        request: { requestId: 'missing', status: 'RUNNING' },
      }),
    ).resolves.toEqual({ ok: true, ignored: true });
  });
});
