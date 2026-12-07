import { ApiError } from "./error.js";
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
  QueryParamValue,
  ResponseType
} from "./types.js";

export * from "./types.js";
export * from "./error.js";

export function buildUrl(
  baseUrl: string,
  path: string,
  query?: Record<string, QueryParamValue>
): string {
  const isAbsolute = /^https?:\/\//i.test(path);
  let url: string;

  if (isAbsolute || !baseUrl) {
    url = path;
  } else {
    const cleanBase = baseUrl.replace(/\/+$/, "");
    const cleanPath = path.replace(/^\/+/, "");
    url = cleanPath ? `${cleanBase}/${cleanPath}` : cleanBase;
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

  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}${pairs.join("&")}`;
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
  const lowerKey = key.toLowerCase();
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
    if (!source) {
      continue;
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
  if (customFetch) {
    return customFetch;
  }
  const candidate = (globalThis as { fetch?: unknown }).fetch;
  return typeof candidate === "function" ? (candidate as FetchLike) : undefined;
}

async function parseResponseBody(
  response: FetchResponseLike,
  responseType: ResponseType,
  headers: Record<string, string>,
  url: string,
  method: string
): Promise<unknown> {
  if (response.status === 204) {
    return undefined;
  }

  const contentType = headers["content-type"] ?? "";
  const shouldParseJson =
    responseType === "json" ||
    (responseType === "auto" && isJsonContentType(contentType));

  if (shouldParseJson) {
    const rawText = await response.text();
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

  return response.text();
}

/**
 * Performs a single fetch-compatible HTTP request with structured error handling and timeout support.
 */
export async function httpRequest<T = unknown>(
  url: string,
  options: ApiRequestOptions = {}
): Promise<ApiResponse<T>> {
  const method = options.method ?? "GET";
  const finalUrl = buildUrl("", url, options.query);
  const fetchImpl = resolveFetch(options.fetch);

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

  if (options.timeoutMs !== undefined) {
    assertValidTimeoutMs(options.timeoutMs);
  }

  const headers = mergeHeaders(options.headers);
  let serializedBody: string | undefined;

  if (options.body !== undefined) {
    if (typeof options.body === "string") {
      serializedBody = options.body;
    } else {
      serializedBody = JSON.stringify(options.body);
      if (
        !Object.keys(headers).some((k) => k.toLowerCase() === "content-type")
      ) {
        headers["content-type"] = "application/json";
      }
    }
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

  const externalSignal = options.signal;
  const onExternalAbort = () => {
    controller?.abort();
  };

  if (AbortCtor && (options.timeoutMs !== undefined || externalSignal)) {
    controller = new AbortCtor();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener?.("abort", onExternalAbort);
      }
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

  if (controller) {
    init.signal = controller.signal;
  } else if (externalSignal) {
    init.signal = externalSignal;
  }

  let response: FetchResponseLike;
  try {
    response = await fetchImpl(finalUrl, init);
  } catch (error) {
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
    const isAbort =
      error instanceof Error &&
      (error.name === "AbortError" || externalSignal?.aborted);
    throw new ApiError(
      isAbort
        ? "Request was aborted"
        : error instanceof Error
          ? error.message
          : "Network request failed",
      {
        code: isAbort ? "ABORT_ERROR" : "NETWORK_ERROR",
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

  const responseHeaders = normalizeHeaders(response.headers);
  const parsedData = await parseResponseBody(
    response,
    options.responseType ?? "auto",
    responseHeaders,
    finalUrl,
    method
  );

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
  let baseUrl = initialConfig.baseUrl ?? "";
  let defaultTimeoutMs = initialConfig.timeoutMs ?? 10000;
  assertValidTimeoutMs(defaultTimeoutMs);
  const defaultHeaders = mergeHeaders(initialConfig.headers);
  const clientFetch = initialConfig.fetch;

  const request = <T = unknown>(
    path: string,
    options: ApiRequestOptions = {}
  ): Promise<ApiResponse<T>> => {
    const targetUrl = buildUrl(baseUrl, path);
    return httpRequest<T>(targetUrl, {
      ...options,
      headers: mergeHeaders(defaultHeaders, options.headers),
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
