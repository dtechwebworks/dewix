import type { ApiErrorCode } from "./types.js";

export interface ApiErrorDetails {
  code: ApiErrorCode;
  status?: number;
  statusText?: string;
  url: string;
  method: string;
  data?: unknown;
  cause?: unknown;
}

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status?: number;
  readonly statusText?: string;
  readonly url: string;
  readonly method: string;
  readonly data?: unknown;
  override readonly cause?: unknown;

  constructor(message: string, details: ApiErrorDetails) {
    super(message);
    this.name = "ApiError";
    this.code = details.code;
    this.status = details.status;
    this.statusText = details.statusText;
    this.url = details.url;
    this.method = details.method;
    this.data = details.data;
    this.cause = details.cause;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
