import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  NamirialRequest,
  NamirialResource,
  NamirialWebhookConfig,
} from './namirial.types';

export class NamirialApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detail?: string,
  ) {
    super(message);
  }
}

const DEFAULT_BASE_URL = 'https://test-eu-ie1-api.namirialonboarding.com/api/v2';

@Injectable()
export class NamirialClient {
  private readonly logger = new Logger(NamirialClient.name);

  constructor(private readonly config: ConfigService) {}

  private baseUrl(): string {
    return (
      this.config.get<string>('NAMIRIAL_BASE_URL')?.replace(/\/$/, '') ||
      DEFAULT_BASE_URL
    );
  }

  private apiKey(): string {
    const apiKey = this.config.get<string>('NAMIRIAL_API_KEY')?.trim();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'Namirial Onboarding no está configurado',
      );
    }
    return apiKey;
  }

  requestTypeId(): string {
    const requestTypeId = this.config
      .get<string>('NAMIRIAL_REQUEST_TYPE_ID')
      ?.trim();
    if (!requestTypeId) {
      throw new ServiceUnavailableException(
        'Namirial Onboarding no está configurado',
      );
    }
    return requestTypeId;
  }

  async createRequest(input: {
    referenceId: string;
    language?: string;
    idempotencyKey: string;
    parameters?: Record<string, string>;
  }): Promise<NamirialRequest> {
    const params = new URLSearchParams();
    params.set('idempotencyKey', input.idempotencyKey);
    if (input.language) params.set('language', input.language);

    return this.request<NamirialRequest>(
      'POST',
      `/requests?${params.toString()}`,
      {
        requestTypeId: this.requestTypeId(),
        referenceId: input.referenceId,
        ...(input.parameters && Object.keys(input.parameters).length > 0
          ? { parameters: input.parameters }
          : {}),
      },
    );
  }

  /**
   * The API welcome URL redirects to the public wizard. Chrome Custom Tabs crash
   * on that cross-host hop, so callers should open the final app URL directly.
   */
  async resolvePublicWizardUrl(link: string): Promise<string> {
    try {
      const response = await fetch(link, { method: 'GET', redirect: 'manual' });
      const location = response.headers.get('location');
      if (
        location &&
        response.status >= 300 &&
        response.status < 400 &&
        location.startsWith('https://')
      ) {
        return location;
      }
    } catch (error) {
      this.logger.warn(
        `No se pudo resolver el enlace del wizard: ${
          error instanceof Error ? error.message : 'error'
        }`,
      );
    }
    return link;
  }

  async getRequest(requestId: string): Promise<NamirialRequest> {
    return this.request<NamirialRequest>('GET', `/request/${requestId}`);
  }

  async refreshLinks(requestId: string): Promise<NamirialRequest | null> {
    try {
      return await this.request<NamirialRequest>(
        'POST',
        `/request/${requestId}/links`,
        {},
      );
    } catch (error) {
      if (error instanceof NamirialApiError) {
        this.logger.warn(
          `No se pudieron renovar los enlaces de ${requestId}: ${error.detail ?? error.message}`,
        );
        return null;
      }
      throw error;
    }
  }

  async getIdentification(requestId: string): Promise<unknown | null> {
    try {
      return await this.request<unknown>(
        'GET',
        `/request/${requestId}/identification`,
      );
    } catch (error) {
      if (error instanceof NamirialApiError && error.status === 404) {
        return null;
      }
      throw error;
    }
  }

  async getResourceLinks(requestId: string): Promise<NamirialResource[]> {
    const urlValidBefore = new Date(
      Date.now() + 4 * 24 * 60 * 60 * 1000,
    ).toISOString();
    const result = await this.request<unknown>(
      'POST',
      `/request/${requestId}/resources/links`,
      {
        disposition: 'INLINE',
        urlValidBefore,
        downloadArchive: false,
        orFilters: [],
      },
    );
    if (Array.isArray(result)) return result as NamirialResource[];
    return [];
  }

  async listWebhookConfigurations(
    requestTypeId: string,
  ): Promise<NamirialWebhookConfig[]> {
    const result = await this.request<unknown>(
      'GET',
      `/requestType/${requestTypeId}/webhookConfigurations`,
    );
    if (Array.isArray(result)) return result as NamirialWebhookConfig[];
    const content = (result as { content?: NamirialWebhookConfig[] } | null)
      ?.content;
    return Array.isArray(content) ? content : [];
  }

  async createWebhookConfiguration(input: {
    requestTypeId: string;
    url: string;
    secret: string;
  }): Promise<void> {
    await this.request(
      'POST',
      `/requestType/${input.requestTypeId}/webhookConfigurations`,
      {
        url: input.url,
        topics: ['REQUEST_STATUS', 'REQUEST_LIFECYCLE'],
        authentication: {
          type: 'CUSTOM_HEADERS',
          headers: {
            'X-Webhook-Auth': input.secret,
          },
        },
      },
    );
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const response = await fetch(`${this.baseUrl()}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Api-Key': this.apiKey(),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const text = await response.text();
    const payload = text ? safeJson(text) : null;
    if (!response.ok) {
      const detail =
        (payload && typeof payload === 'object' && 'detail' in payload
          ? String((payload as { detail?: unknown }).detail ?? '')
          : '') || text;
      throw new NamirialApiError(
        `Namirial respondió ${response.status}`,
        response.status,
        detail,
      );
    }

    return payload as T;
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}
