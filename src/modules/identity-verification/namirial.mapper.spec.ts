import {
  failureMessage,
  isTerminalNamirialStatus,
  normalizeResources,
  parseNamirialWebhook,
  pickPrimaryResourceUrl,
  pickWizardLink,
  summarizeIdentification,
} from './namirial.mapper';

describe('namirial.mapper', () => {
  it('picks the end-user wizard link', () => {
    const link = pickWizardLink([
      { actor: 'operator', link: 'https://example.com/operator' },
      {
        actor: 'userToIdentify',
        link: 'https://example.com/wizard',
        expiresAfter: '2026-11-26T00:00:00.000Z',
      },
    ]);

    expect(link?.link).toBe('https://example.com/wizard');
  });

  it('summarizes identification person and document data', () => {
    const summary = summarizeIdentification({
      personData: {
        firstName: 'Ana',
        lastName: 'García',
        nationality: 'ES',
        birthDate: '1990-01-02',
        documentDetails: {
          number: '12345678Z',
          expiryDate: '2030-01-01',
          type: 'IdentityCard',
        },
      },
    });

    expect(summary).toEqual({
      firstName: 'Ana',
      lastName: 'García',
      documentNumber: '12345678Z',
      expiryDate: '2030-01-01',
      nationality: 'ES',
      documentType: 'IdentityCard',
      birthDate: '1990-01-02',
    });
  });

  it('normalizes resource links and prefers the document front', () => {
    const resources = normalizeResources([
      {
        family: 'IDENTIFICATION_ASSET',
        type: 'IMAGE',
        subType: 'BACK',
        resourceUrl: 'https://files.example/back',
        status: 'AVAILABLE',
      },
      {
        family: 'IDENTIFICATION_ASSET',
        type: 'IMAGE',
        subType: 'FRONT',
        resourceUrl: 'https://files.example/front',
        status: 'AVAILABLE',
      },
    ]);

    expect(pickPrimaryResourceUrl(resources)).toBe('https://files.example/front');
  });

  it('parses a status webhook and ignores payloads without a request', () => {
    expect(
      parseNamirialWebhook({
        id: 'notification-1',
        type: 'STATUS_UPDATE',
        request: {
          requestId: 'request-1',
          status: 'COMPLETED',
        },
      }),
    ).toEqual({
      notificationId: 'notification-1',
      type: 'STATUS_UPDATE',
      requestId: 'request-1',
      status: 'COMPLETED',
      terminationReason: null,
    });

    expect(parseNamirialWebhook({ type: 'STATUS_UPDATE' })).toBeNull();
    expect(isTerminalNamirialStatus('RUNNING')).toBe(false);
    expect(isTerminalNamirialStatus('COMPLETED')).toBe(true);
    expect(failureMessage('CANCELLED_BY_USER')).toBe('Cancelaste la verificación.');
  });
});
