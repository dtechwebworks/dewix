import { isPlainObject } from "../utils/index.js";
import { ApiError, isApiError } from "./error.js";
import type {
  AbortSignalLike,
  ApiClient,
  ApiClientConfig,
  ApiRequestOptions,
  ApiResponse,
  FetchHeadersLike,
  FetchLike,
  FetchRequestInit,
  FetchResponseLike,
  HttpMethod,
  QueryParamValue,
  ResponseType
} from "./types.js";

export * from "./types.js";
export * from "./error.js";

const UNSAFE_HEADER_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const VALID_HEADER_NAME_REGEX = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const SENSITIVE_HEADER_REGEX =
  /^(authorization|proxy-authorization|cookie|x-api-key|api-key|x-auth-token|x-access-token|x-csrf-token|x-xsrf-token)$|(?:^|[-_])(auth|token|secret|key|credential|session)(?:$|[-_])/i;

function splitAtFirst(value: string, delimiter: string): [string, string | undefined] {
  const index = value.indexOf(delimiter);
  if (index === -1) {
    return [value, undefined];
  }
  return [value.slice(0, index), value.slice(index + 1)];
}

export function buildUrl(
  baseUrl: string,
  path: string,
  query?: Record<string, QueryParamValue>
): string {
  if (typeof baseUrl !== "string") {
    throw new TypeError("baseUrl must be a string");
  }
  if (typeof path !== "string") {
    throw new TypeError("path must be a string");
  }
  if (query !== undefined && !isPlainObject(query as unknown)) {
    throw new TypeError("query must be a plain object");
  }

  const isAbsolute = /^https?:\/\//i.test(path);
  if (!isAbsolute && !baseUrl && path.startsWith("//")) {
    throw new TypeError("Protocol-relative URLs are not allowed");
  }

  let url: string;

  if (isAbsolute || !baseUrl) {
    url = path;
  } else {
    const [baseWithoutHash] = splitAtFirst(baseUrl, "#");
    const [basePathPart, baseQueryPart] = splitAtFirst(baseWithoutHash, "?");
    const [pathWithoutHash, pathHashPart] = splitAtFirst(path, "#");
    const [relPathPart, pathQueryPart] = splitAtFirst(pathWithoutHash, "?");

    const cleanBase = basePathPart.replace(/\/+$/, "");
    const cleanPath = relPathPart.replace(/^\/+/, "");
    const joinedPath = cleanPath
      ? cleanBase
        ? `${cleanBase}/${cleanPath}`
        : cleanPath
      : cleanBase;

    const combinedQuery = [baseQueryPart, pathQueryPart]
      .filter((part): part is string => Boolean(part && part.length > 0))
      .join("&");

    url = combinedQuery ? `${joinedPath}?${combinedQuery}` : joinedPath;
    if (pathHashPart !== undefined) {
      url = `${url}#${pathHashPart}`;
    }
  }

  if (!query) {
    return url;
  }

  const pairs: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) {
      continue;
    }
    pairs.push(
      `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`
    );
  }

  if (pairs.length === 0) {
    return url;
  }

  const [urlWithoutHash, hashPart] = splitAtFirst(url, "#");
  const separator = urlWithoutHash.includes("?") ? "&" : "?";
  const withQuery = `${urlWithoutHash}${separator}${pairs.join("&")}`;
  return hashPart !== undefined ? `${withQuery}#${hashPart}` : withQuery;
}

function getUrlOrigin(url: string): string | null {
  if (!/^https?:\/\//i.test(url)) {
    return null;
  }
  const URLCtor = (globalThis as { URL?: typeof URL }).URL;
  if (typeof URLCtor === "function") {
    try {
      const parsed = new URLCtor(url);
      if (parsed.origin && parsed.origin !== "null") {
        return parsed.origin.toLowerCase();
      }
    } catch {
      return null;
    }
  }
  const match = url.match(/^(https?):\/\/([^/?#]+)/i);
  if (!match) {
    return null;
  }
  const protocol = match[1]!.toLowerCase();
  const host = match[2]!.toLowerCase();
  if (protocol === "http" && host.endsWith(":80")) {
    return `http://${host.slice(0, -3)}`;
  }
  if (protocol === "https" && host.endsWith(":443")) {
    return `https://${host.slice(0, -4)}`;
  }
  return `${protocol}://${host}`;
}

function isCrossOriginTarget(baseUrl: string, path: string): boolean {
  if (!baseUrl || !/^https?:\/\//i.test(path)) {
    return false;
  }
  const targetOrigin = getUrlOrigin(path);
  if (!targetOrigin) {
    return true;
  }
  const baseOrigin = getUrlOrigin(baseUrl);
  if (!baseOrigin) {
    return true;
  }
  return baseOrigin !== targetOrigin;
}

function stripSensitiveHeaders(
  headers: Record<string, string>
): Record<string, string> {
  const safe: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (!SENSITIVE_HEADER_REGEX.test(key)) {
      safe[key] = value;
    }
  }
  return safe;
}

function assertValidHeaderName(key: unknown): string {
  if (typeof key !== "string" || key.trim().length === 0) {
    throw new TypeError("Header name must be a non-empty string");
  }
  if (/[\r\n]/.test(key) || !VALID_HEADER_NAME_REGEX.test(key)) {
    throw new TypeError(`Invalid HTTP header name "${key}"`);
  }
  if (UNSAFE_HEADER_KEYS.has(key) || UNSAFE_HEADER_KEYS.has(key.toLowerCase())) {
    throw new Error(`Unsafe header name "${key}" is not allowed`);
  }
  return key;
}

function assertValidHeaderEntry(key: unknown, value: unknown): void {
  const validKey = assertValidHeaderName(key);
  if (typeof value !== "string") {
    throw new TypeError(`Header value for "${validKey}" must be a string`);
  }
  if (/[\r\n]/.test(value)) {
    throw new TypeError(
      `Header value for "${validKey}" must not contain CR or LF characters`
    );
  }
}

function normalizeHeaders(headers: FetchHeadersLike): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, key) => {
    result[key.toLowerCase()] = value;
  });
  return result;
}

function setHeaderCaseInsensitive(
  headers: Record<string, string>,
  key: string,
  value: string
): void {
  assertValidHeaderEntry(key, value);
  const lowerKey = key.toLowerCase();
  for (const existingKey of Object.keys(headers)) {
    if (existingKey.toLowerCase() === lowerKey && existingKey !== key) {
      delete headers[existingKey];
    }
  }
  headers[key] = value;
}

function removeHeaderCaseInsensitive(
  headers: Record<string, string>,
  key: string
): void {
  const validKey = assertValidHeaderName(key);
  const lowerKey = validKey.toLowerCase();
  for (const existingKey of Object.keys(headers)) {
    if (existingKey.toLowerCase() === lowerKey) {
      delete headers[existingKey];
    }
  }
}

function mergeHeaders(
  ...sources: Array<Record<string, string> | undefined>
): Record<string, string> {
  const merged: Record<string, string> = {};
  for (const source of sources) {
    if (source === undefined) {
      continue;
    }
    if (!isPlainObject(source)) {
      throw new TypeError("Headers must be a plain object");
    }
    for (const [key, value] of Object.entries(source)) {
      setHeaderCaseInsensitive(merged, key, value);
    }
  }
  return merged;
}

function isJsonContentType(contentType: string): boolean {
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  return (
    mediaType === "application/json" ||
    mediaType === "text/json" ||
    mediaType.endsWith("+json")
  );
}

function assertValidTimeoutMs(timeoutMs: number): void {
  if (typeof timeoutMs !== "number" || !Number.isFinite(timeoutMs) || timeoutMs < 0) {
    throw new RangeError("timeoutMs must be a non-negative finite number");
  }
}

function resolveFetch(customFetch?: FetchLike): FetchLike | undefined {
  if (customFetch !== undefined) {
    if (typeof customFetch !== "function") {
      throw new TypeError("fetch option must be a function");
    }
    return customFetch;
  }
  const candidate = (globalThis as { fetch?: unknown }).fetch;
  return typeof candidate === "function" ? (candidate as FetchLike) : undefined;
}

function isAbortFailure(
  error: unknown,
  externalSignal?: AbortSignalLike,
  controllerAborted?: boolean
): boolean {
  if (externalSignal?.aborted || controllerAborted) {
    return true;
  }
  if (typeof error === "object" && error !== null) {
    return (error as { name?: unknown }).name === "AbortError";
  }
  return false;
}

function raceWithAbort<T>(
  promise: Promise<T>,
  signal?: AbortSignalLike
): Promise<T> {
  if (!signal || typeof signal.addEventListener !== "function") {
    return promise;
  }
  if (signal.aborted) {
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    return Promise.reject(abortErr);
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      const abortErr = new Error("Aborted");
      abortErr.name = "AbortError";
      reject(abortErr);
    };

    signal.addEventListener?.("abort", onAbort);
    promise.then(
      (value) => {
        signal.removeEventListener?.("abort", onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener?.("abort", onAbort);
        reject(err);
      }
    );
  });
}

async function parseResponseBody(
  response: FetchResponseLike,
  responseType: ResponseType,
  headers: Record<string, string>,
  url: string,
  method: string,
  signal?: AbortSignalLike
): Promise<unknown> {
  if (response.status === 204) {
    return undefined;
  }

  const contentType = headers["content-type"] ?? "";
  const shouldParseJson =
    responseType === "json" ||
    (responseType === "auto" && isJsonContentType(contentType));

  if (shouldParseJson) {
    const rawText = await raceWithAbort(response.text(), signal);
    if (rawText.length === 0) {
      return undefined;
    }
    try {
      return JSON.parse(rawText) as unknown;
    } catch (error) {
      throw new ApiError("Failed to parse JSON response body", {
        code: "PARSE_ERROR",
        status: response.status,
        statusText: response.statusText,
        url,
        method,
        data: rawText,
        cause: error
      });
    }
  }

  return raceWithAbort(response.text(), signal);
}

/**
 * Performs a single fetch-compatible HTTP request with structured error handling and timeout support.
 */
export async function httpRequest<T = unknown>(
  url: string,
  options: ApiRequestOptions = {}
): Promise<ApiResponse<T>> {
  if (typeof url !== "string" || url.trim().length === 0) {
    throw new TypeError("Request URL must be a non-empty string");
  }
  if (!isPlainObject(options as unknown)) {
    throw new TypeError("Request options must be a plain object");
  }

  const method = (options.method ?? "GET").toUpperCase() as HttpMethod;
  const finalUrl = buildUrl("", url, options.query);
  const fetchImpl = resolveFetch(options.fetch);

  if (options.timeoutMs !== undefined) {
    assertValidTimeoutMs(options.timeoutMs);
  }

  const headers = mergeHeaders(options.headers);
  let serializedBody: string | undefined;

  if (options.body !== undefined) {
    if (method === "GET" || method === "HEAD") {
      throw new TypeError(`Request body is not allowed for ${method} requests`);
    }
    if (typeof options.body === "string") {
      serializedBody = options.body;
    } else {
      try {
        serializedBody = JSON.stringify(options.body);
      } catch (error) {
        throw new TypeError(
          error instanceof Error
            ? `Failed to serialize request body as JSON: ${error.message}`
            : "Failed to serialize request body as JSON"
        );
      }
      if (
        !Object.keys(headers).some((k) => k.toLowerCase() === "content-type")
      ) {
        headers["content-type"] = "application/json";
      }
    }
  }

  if (!fetchImpl) {
    throw new ApiError(
      "No fetch implementation available. Provide a fetch option or run in a fetch-capable environment.",
      {
        code: "MISSING_FETCH",
        url: finalUrl,
        method
      }
    );
  }

  const externalSignal = options.signal;
  if (externalSignal?.aborted) {
    throw new ApiError("Request was aborted", {
      code: "ABORT_ERROR",
      url: finalUrl,
      method
    });
  }

  const AbortCtor = (
    globalThis as {
      AbortController?: new () => {
        signal: AbortSignalLike;
        abort: () => void;
      };
    }
  ).AbortController;

  let controller:
    | { signal: AbortSignalLike; abort: () => void }
    | undefined;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;

  const onExternalAbort = () => {
    controller?.abort();
  };

  if (AbortCtor && (options.timeoutMs !== undefined || externalSignal)) {
    controller = new AbortCtor();
    if (externalSignal) {
      externalSignal.addEventListener?.("abort", onExternalAbort);
    }
    if (options.timeoutMs !== undefined && options.timeoutMs > 0) {
      timeoutId = setTimeout(() => {
        timedOut = true;
        controller?.abort();
      }, options.timeoutMs);
    }
  }

  const init: FetchRequestInit = {
    method,
    headers
  };

  if (serializedBody !== undefined) {
    init.body = serializedBody;
  }

  const activeSignal = controller?.signal ?? externalSignal;
  if (activeSignal) {
    init.signal = activeSignal;
  }

  let response: FetchResponseLike;
  let responseHeaders: Record<string, string>;
  let parsedData: unknown;

  try {
    response = await fetchImpl(finalUrl, init);
    responseHeaders = normalizeHeaders(response.headers);
    parsedData = await parseResponseBody(
      response,
      options.responseType ?? "auto",
      responseHeaders,
      finalUrl,
      method,
      activeSignal
    );
  } catch (error) {
    if (isApiError(error)) {
      throw error;
    }
    if (timedOut) {
      throw new ApiError(
        `Request timed out after ${options.timeoutMs}ms`,
        {
          code: "TIMEOUT_ERROR",
          url: finalUrl,
          method,
          cause: error
        }
      );
    }
    const aborted = isAbortFailure(
      error,
      externalSignal,
      controller?.signal.aborted
    );
    throw new ApiError(
      aborted
        ? "Request was aborted"
        : error instanceof Error
          ? error.message
          : "Network request failed",
      {
        code: aborted ? "ABORT_ERROR" : "NETWORK_ERROR",
        url: finalUrl,
        method,
        cause: error
      }
    );
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
    externalSignal?.removeEventListener?.("abort", onExternalAbort);
  }

  if (!response.ok) {
    throw new ApiError(
      `Request failed with status ${response.status} ${response.statusText}`.trim(),
      {
        code: "HTTP_ERROR",
        status: response.status,
        statusText: response.statusText,
        url: finalUrl,
        method,
        data: parsedData
      }
    );
  }

  return {
    data: parsedData as T,
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
    ok: response.ok,
    url: finalUrl
  };
}

/**
 * Creates a configurable, framework-independent HTTP API client.
 */
export function createApiClient(initialConfig: ApiClientConfig = {}): ApiClient {
  if (!isPlainObject(initialConfig as unknown)) {
    throw new TypeError("API client config must be a plain object");
  }
  if (
    initialConfig.baseUrl !== undefined &&
    typeof initialConfig.baseUrl !== "string"
  ) {
    throw new TypeError("baseUrl must be a string");
  }
  if (
    initialConfig.fetch !== undefined &&
    typeof initialConfig.fetch !== "function"
  ) {
    throw new TypeError("fetch option must be a function");
  }

  let baseUrl = initialConfig.baseUrl ?? "";
  let defaultTimeoutMs = initialConfig.timeoutMs ?? 10000;
  assertValidTimeoutMs(defaultTimeoutMs);
  const defaultHeaders = mergeHeaders(initialConfig.headers);
  const clientFetch = initialConfig.fetch;

  const request = <T = unknown>(
    path: string,
    options: ApiRequestOptions = {}
  ): Promise<ApiResponse<T>> => {
    if (typeof path !== "string") {
      throw new TypeError("path must be a string");
    }
    if (!isPlainObject(options as unknown)) {
      throw new TypeError("Request options must be a plain object");
    }

    const effectiveDefaultHeaders = isCrossOriginTarget(baseUrl, path)
      ? stripSensitiveHeaders(defaultHeaders)
      : defaultHeaders;

    const targetUrl = buildUrl(baseUrl, path);
    return httpRequest<T>(targetUrl, {
      ...options,
      headers: mergeHeaders(effectiveDefaultHeaders, options.headers),
      timeoutMs: options.timeoutMs ?? defaultTimeoutMs,
      fetch: options.fetch ?? clientFetch
    });
  };

  return {
    request,

    get<T = unknown>(
      path: string,
      options?: Omit<ApiRequestOptions, "method" | "body">
    ) {
      return request<T>(path, { ...options, method: "GET" });
    },

    post<T = unknown>(
      path: string,
      body?: unknown,
      options?: Omit<ApiRequestOptions, "method" | "body">
    ) {
      return request<T>(path, { ...options, method: "POST", body });
    },

    put<T = unknown>(
      path: string,
      body?: unknown,
      options?: Omit<ApiRequestOptions, "method" | "body">
    ) {
      return request<T>(path, { ...options, method: "PUT", body });
    },

    patch<T = unknown>(
      path: string,
      body?: unknown,
      options?: Omit<ApiRequestOptions, "method" | "body">
    ) {
      return request<T>(path, { ...options, method: "PATCH", body });
    },

    delete<T = unknown>(
      path: string,
      options?: Omit<ApiRequestOptions, "method">
    ) {
      return request<T>(path, { ...options, method: "DELETE" });
    },

    setBaseUrl(nextBaseUrl: string): void {
      if (typeof nextBaseUrl !== "string") {
        throw new TypeError("baseUrl must be a string");
      }
      baseUrl = nextBaseUrl;
    },

    setTimeoutMs(nextTimeoutMs: number): void {
      assertValidTimeoutMs(nextTimeoutMs);
      defaultTimeoutMs = nextTimeoutMs;
    },

    setHeader(key: string, value: string): void {
      setHeaderCaseInsensitive(defaultHeaders, key, value);
    },

    removeHeader(key: string): void {
      removeHeaderCaseInsensitive(defaultHeaders, key);
    },

    getConfig() {
      return {
        baseUrl,
        timeoutMs: defaultTimeoutMs,
        headers: { ...defaultHeaders }
      };
    }
  };
}
