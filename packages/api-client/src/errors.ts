import type { ApiErrorCode, ApiErrorIssue } from '@poultry/validation';

export type ApiClientErrorCode =
  ApiErrorCode | 'NETWORK_ERROR' | 'INVALID_RESPONSE';

export interface ApiClientErrorOptions {
  status: number | null;
  code: ApiClientErrorCode;
  message: string;
  requestId?: string | null;
  issues?: ApiErrorIssue[];
}

export class ApiClientError extends Error {
  readonly status: number | null;
  readonly code: ApiClientErrorCode;
  readonly requestId: string | null;
  readonly issues: ApiErrorIssue[];

  constructor(options: ApiClientErrorOptions) {
    super(options.message);
    this.name = 'ApiClientError';
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId ?? null;
    this.issues = options.issues ?? [];
  }
}
