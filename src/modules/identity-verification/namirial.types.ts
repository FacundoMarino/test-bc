export const NAMIRIAL_OPEN_STATUSES = ['DRAFT', 'CREATED', 'RUNNING'] as const;
export const NAMIRIAL_FAILURE_STATUSES = ['FAILED', 'CANCELLED', 'EXPIRED'] as const;

export const NAMIRIAL_WEBHOOK_HEADER = 'x-webhook-auth';

export type NamirialLink = {
  actor?: string;
  link?: string;
  expiresAfter?: string;
};

export type NamirialRequest = {
  id: string;
  status: string;
  referenceId?: string;
  requestTypeId?: string;
  terminationReason?: string;
  operatorPending?: boolean;
  links?: NamirialLink[];
  finalizedAt?: string;
};

export type NamirialResource = {
  family?: string;
  type?: string;
  subType?: string;
  resourceUrl?: string;
  urlValidBefore?: string;
  status?: string;
  metadata?: Record<string, unknown>;
};

export type NamirialWebhookConfig = {
  id?: string;
  url?: string;
  topics?: string[];
};

export type IdentitySummary = {
  firstName: string | null;
  lastName: string | null;
  documentNumber: string | null;
  expiryDate: string | null;
  nationality: string | null;
  documentType: string | null;
  birthDate: string | null;
};

export type IdentityResourceView = {
  label: string;
  url: string | null;
  status: string | null;
  expiresAt: string | null;
  family: string | null;
  type: string | null;
  subType: string | null;
};

export type ParsedNamirialWebhook = {
  notificationId: string | null;
  type: string;
  requestId: string;
  status: string | null;
  terminationReason: string | null;
};
