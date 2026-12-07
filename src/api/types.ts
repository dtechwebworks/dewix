export interface FetchHeadersLike {
  forEach: (callback: (value: string, key: string) => void) => void;
  get?: (name: string) => string | null;
}

export interface FetchResponseLike {
  ok: boolean;
  status: number;
  statusText: string;
  headers: FetchHeadersLike;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
}

export interface AbortSignalLike {
  aborted: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export interface FetchRequestInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignalLike;
}

export type FetchLike = (
  input: string,
  init?: FetchRequestInit
) => Promise<FetchResponseLike>;

export type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS";

export type ResponseType = "json" | "text" | "auto";

export type QueryParamValue = string | number | boolean | null | undefined;

export interface ApiClientConfig {
  baseUrl?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  fetch?: FetchLike;
}

export interface ApiRequestOptions {
  method?: HttpMethod;
  headers?: Record<string, string>;
  query?: Record<string, QueryParamValue>;
  body?: unknown;
  timeoutMs?: number;
  responseType?: ResponseType;
  signal?: AbortSignalLike;
  fetch?: FetchLike;
}

export interface ApiResponse<T = unknown> {
  data: T;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  ok: boolean;
  url: string;
}

export type ApiErrorCode =
  | "HTTP_ERROR"
  | "NETWORK_ERROR"
  | "TIMEOUT_ERROR"
  | "PARSE_ERROR"
  | "ABORT_ERROR"
  | "MISSING_FETCH";

export interface ApiClient {
  request: <T = unknown>(
    path: string,
    options?: ApiRequestOptions
  ) => Promise<ApiResponse<T>>;
  get: <T = unknown>(
    path: string,
    options?: Omit<ApiRequestOptions, "method" | "body">
  ) => Promise<ApiResponse<T>>;
  post: <T = unknown>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">
  ) => Promise<ApiResponse<T>>;
  put: <T = unknown>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">
  ) => Promise<ApiResponse<T>>;
  patch: <T = unknown>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">
  ) => Promise<ApiResponse<T>>;
  delete: <T = unknown>(
    path: string,
    options?: Omit<ApiRequestOptions, "method">
  ) => Promise<ApiResponse<T>>;
  setBaseUrl: (baseUrl: string) => void;
  setTimeoutMs: (timeoutMs: number) => void;
  setHeader: (key: string, value: string) => void;
  removeHeader: (key: string) => void;
  getConfig: () => Required<Pick<ApiClientConfig, "baseUrl" | "timeoutMs">> & {
    headers: Record<string, string>;
  };
}
