import {
  NAMIRIAL_FAILURE_STATUSES,
  NAMIRIAL_OPEN_STATUSES,
  type IdentityResourceView,
  type IdentitySummary,
  type NamirialLink,
  type NamirialResource,
  type ParsedNamirialWebhook,
} from './namirial.types';

export function isOpenNamirialStatus(status: string | null | undefined): boolean {
  return NAMIRIAL_OPEN_STATUSES.includes(
    status as (typeof NAMIRIAL_OPEN_STATUSES)[number],
  );
}

export function isFailureNamirialStatus(status: string | null | undefined): boolean {
  return NAMIRIAL_FAILURE_STATUSES.includes(
    status as (typeof NAMIRIAL_FAILURE_STATUSES)[number],
  );
}

export function isTerminalNamirialStatus(status: string | null | undefined): boolean {
  return status === 'COMPLETED' || isFailureNamirialStatus(status);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function pickWizardLink(links: NamirialLink[] | undefined): NamirialLink | null {
  if (!links?.length) return null;
  return (
    links.find((link) => link.actor === 'userToIdentify' && link.link) ??
    links.find((link) => Boolean(link.link)) ??
    null
  );
}

export function summarizeIdentification(raw: unknown): IdentitySummary | null {
  const root = asRecord(raw);
  if (!root) return null;
  const person = asRecord(root.personData) ?? root;
  const document =
    asRecord(person.documentDetails) ?? asRecord(person.document) ?? {};

  const summary: IdentitySummary = {
    firstName: asString(person.firstName),
    lastName: asString(person.lastName),
    documentNumber: asString(document.number) ?? asString(person.documentNumber),
    expiryDate:
      asString(document.expiryDate) ??
      asString(document.expireDate) ??
      asString(person.expiryDate),
    nationality:
      asString(person.nationality) ?? asString(document.issuanceCountry),
    documentType: asString(document.type) ?? asString(person.documentType),
    birthDate: asString(person.birthDate),
  };

  const hasValue = Object.values(summary).some(Boolean);
  return hasValue ? summary : null;
}

function resourceLabel(resource: NamirialResource): string {
  const parts = [resource.subType, resource.type, resource.family].filter(
    (part): part is string => Boolean(part && part.trim()),
  );
  return parts[0] ?? 'Evidencia';
}

export function normalizeResources(raw: unknown): IdentityResourceView[] {
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(asRecord(raw)?.resources)
      ? (asRecord(raw)?.resources as unknown[])
      : Array.isArray(asRecord(raw)?.content)
        ? (asRecord(raw)?.content as unknown[])
        : [];

  return list.flatMap((item) => {
    const resource = asRecord(item);
    if (!resource) return [];
    const view: IdentityResourceView = {
      label: resourceLabel(resource as NamirialResource),
      url: asString(resource.resourceUrl) ?? asString(resource.url),
      status: asString(resource.status),
      expiresAt: asString(resource.urlValidBefore),
      family: asString(resource.family),
      type: asString(resource.type),
      subType: asString(resource.subType),
    };
    return [view];
  });
}

export function pickPrimaryResourceUrl(
  resources: IdentityResourceView[],
): string | null {
  const withUrl = resources.filter((resource) => resource.url);
  const front = withUrl.find((resource) =>
    /front|recto|anverso|document/i.test(
      `${resource.subType ?? ''} ${resource.type ?? ''} ${resource.label}`,
    ),
  );
  return (front ?? withUrl[0])?.url ?? null;
}

export function resourcesExpireSoon(
  resources: IdentityResourceView[],
  now = Date.now(),
): boolean {
  if (resources.length === 0) return true;
  const horizon = now + 60 * 60 * 1000;
  return resources.some((resource) => {
    if (!resource.url || !resource.expiresAt) return false;
    const expires = Date.parse(resource.expiresAt);
    return Number.isNaN(expires) || expires <= horizon;
  });
}

export function parseNamirialWebhook(body: unknown): ParsedNamirialWebhook | null {
  const root = asRecord(body);
  const request = asRecord(root?.request);
  const requestId = asString(request?.requestId) ?? asString(root?.requestId);
  if (!root || !requestId) return null;

  return {
    notificationId: asString(root.id),
    type: asString(root.type) ?? 'UNKNOWN',
    requestId,
    status: asString(request?.status) ?? asString(root.status),
    terminationReason:
      asString(request?.terminationReason) ?? asString(root.terminationReason),
  };
}

const FAILURE_MESSAGES: Record<string, string> = {
  CANCELLED_BY_USER: 'Cancelaste la verificación.',
  ERROR_IDENTITY_ID_SELF_DOCUMENT_EXPIRED: 'El documento está vencido.',
  ERROR_IDENTITY_ID_SELF_BAD_QUALITY: 'La imagen del documento no tiene calidad suficiente.',
  ERROR_IDENTITY_ID_SELF_DOCUMENT_NO_FRONT_SIDE_FOUND:
    'No se encontró el anverso del documento.',
  ERROR_IDENTITY_ID_SELF_DOCUMENT_NO_BACK_SIDE_FOUND:
    'No se encontró el reverso del documento.',
  ERROR_IDENTITY_TOO_MANY_RETRIES: 'Se superó el número de intentos.',
};

export function failureMessage(terminationReason: string | null | undefined): string {
  if (!terminationReason) return 'La verificación no se completó.';
  return FAILURE_MESSAGES[terminationReason] ?? 'La verificación no se completó.';
}
