import { describe, expect, it, vi } from "vitest";
import {
  ApiError,
  buildUrl,
  createApiClient,
  httpRequest,
  isApiError
} from "../src/api/index.js";
import type { FetchLike, FetchResponseLike } from "../src/api/index.js";

function createMockResponse(
  status: number,
  body: unknown,
  headersMap: Record<string, string> = { "content-type": "application/json" }
): FetchResponseLike {
  const serialized = typeof body === "string" ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? "OK" : "Error",
    headers: {
      forEach(cb) {
        for (const [k, v] of Object.entries(headersMap)) {
          cb(v, k);
        }
      }
    },
    async json() {
      return JSON.parse(serialized) as unknown;
    },
    async text() {
      return serialized;
    }
  };
}

describe("api", () => {
  it("builds URLs cleanly with base URLs and query parameters", () => {
    expect(
      buildUrl("https://api.example.com/", "/users", { page: 2, active: true, skip: undefined })
    ).toBe("https://api.example.com/users?page=2&active=true");
  });

  it("performs GET and POST requests with JSON serialization and headers", async () => {
    const mockFetch = vi.fn<FetchLike>(async (_url, init) => {
      if (init?.method === "POST") {
        return createMockResponse(201, { created: true, echo: JSON.parse(init.body ?? "{}") });
      }
      return createMockResponse(200, { users: ["alice"] });
    });

    const client = createApiClient({
      baseUrl: "https://api.dtechwebworks.com",
      headers: { authorization: "Bearer token" },
      fetch: mockFetch
    });

    const res = await client.get<{ users: string[] }>("/users", {
      query: { role: "admin" }
    });
    expect(res.ok).toBe(true);
    expect(res.data).toEqual({ users: ["alice"] });
    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.dtechwebworks.com/users?role=admin",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({ authorization: "Bearer token" })
      })
    );

    const postRes = await client.post<{ created: boolean; echo: { name: string } }>(
      "/users",
      { name: "DEWIX" }
    );
    expect(postRes.data).toEqual({ created: true, echo: { name: "DEWIX" } });
  });

  it("throws structured ApiError on HTTP errors and missing fetch", async () => {
    const failingFetch: FetchLike = async () =>
      createMockResponse(404, { message: "Not Found" });

    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetch: failingFetch
    });

    await expect(client.get("/missing")).rejects.toSatisfy((err: unknown) => {
      return (
        isApiError(err) &&
        err instanceof ApiError &&
        err.code === "HTTP_ERROR" &&
        err.status === 404 &&
        (err.data as { message: string }).message === "Not Found"
      );
    });

    const originalFetch = globalThis.fetch;
    try {
      // Simulate environment without global fetch
      (globalThis as { fetch?: unknown }).fetch = undefined;
      await expect(httpRequest("https://api.example.com/ping")).rejects.toSatisfy(
        (err: unknown) => isApiError(err) && err.code === "MISSING_FETCH"
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("handles PUT, PATCH, DELETE, header updates, parse errors, and timeouts", async () => {
    const methods: string[] = [];
    const mockFetch: FetchLike = async (_url, init) => {
      methods.push(init?.method ?? "GET");
      if (init?.method === "DELETE") {
        return createMockResponse(204, "");
      }
      return createMockResponse(200, { ok: true, headers: init?.headers });
    };

    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetch: mockFetch
    });

    client.setHeader("x-client", "dewix");
    await client.put("/items/1", { name: "a" });
    await client.patch("/items/1", { name: "b" });
    client.removeHeader("x-client");
    const delRes = await client.delete("/items/1");

    expect(methods).toEqual(["PUT", "PATCH", "DELETE"]);
    expect(delRes.status).toBe(204);
    expect(delRes.data).toBeUndefined();
    expect(client.getConfig().headers).toEqual({});

    const badJsonFetch: FetchLike = async () =>
      createMockResponse(200, "{invalid-json", {
        "content-type": "application/json"
      });
    await expect(
      httpRequest("https://api.example.com/bad", { fetch: badJsonFetch })
    ).rejects.toSatisfy(
      (err: unknown) => isApiError(err) && err.code === "PARSE_ERROR"
    );

    vi.useFakeTimers();
    try {
      const hangingFetch: FetchLike = (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener?.("abort", () => {
            const abortErr = new Error("Aborted");
            abortErr.name = "AbortError";
            reject(abortErr);
          });
        });

      const promise = httpRequest("https://api.example.com/slow", {
        timeoutMs: 50,
        fetch: hangingFetch
      });
      const assertion = expect(promise).rejects.toSatisfy(
        (err: unknown) => isApiError(err) && err.code === "TIMEOUT_ERROR"
      );
      await vi.advanceTimersByTimeAsync(50);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it("supports setTimeoutMs, case-insensitive header merging, and +json/cased JSON content types", async () => {
    let capturedHeaders: Record<string, string> | undefined;
    const mockFetch: FetchLike = async (url, init) => {
      capturedHeaders = init?.headers;
      if (url.endsWith("/problem")) {
        return createMockResponse(
          422,
          { title: "Unprocessable Entity" },
          { "Content-Type": "application/problem+json; charset=utf-8" }
        );
      }
      if (url.endsWith("/vnd")) {
        return createMockResponse(
          200,
          { data: { id: 1 } },
          { "Content-Type": "Application/VND.api+JSON; charset=utf-8" }
        );
      }
      return createMockResponse(
        200,
        { ok: true },
        { "Content-Type": "Application/JSON; charset=utf-8" }
      );
    };

    const client = createApiClient({
      baseUrl: "https://api.example.com",
      headers: { Authorization: "Bearer initial", "X-Trace": "1" },
      fetch: mockFetch
    });

    client.setHeader("authorization", "Bearer updated");
    expect(client.getConfig().headers).toEqual({
      "X-Trace": "1",
      authorization: "Bearer updated"
    });

    const okRes = await client.get<{ ok: boolean }>("/ok", {
      headers: { Authorization: "Bearer request-override" }
    });
    expect(okRes.data).toEqual({ ok: true });
    expect(capturedHeaders).toEqual({
      "X-Trace": "1",
      Authorization: "Bearer request-override"
    });

    client.removeHeader("AUTHORIZATION");
    expect(client.getConfig().headers).toEqual({ "X-Trace": "1" });

    const vndRes = await client.get<{ data: { id: number } }>("/vnd");
    expect(vndRes.data).toEqual({ data: { id: 1 } });

    await expect(client.get("/problem")).rejects.toSatisfy(
      (err: unknown) =>
        isApiError(err) &&
        err.code === "HTTP_ERROR" &&
        (err.data as { title: string }).title === "Unprocessable Entity"
    );

    client.setTimeoutMs(25);
    expect(client.getConfig().timeoutMs).toBe(25);
    expect(() => client.setTimeoutMs(-1)).toThrow(RangeError);
    expect(() => client.setTimeoutMs(Number.NaN)).toThrow(RangeError);

    vi.useFakeTimers();
    try {
      const slowClient = createApiClient({
        baseUrl: "https://api.example.com",
        fetch: (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener?.("abort", () => {
              const err = new Error("Aborted");
              err.name = "AbortError";
              reject(err);
            });
          })
      });
      slowClient.setTimeoutMs(30);
      const pending = slowClient.get("/slow");
      const expectation = expect(pending).rejects.toSatisfy(
        (err: unknown) => isApiError(err) && err.code === "TIMEOUT_ERROR"
      );
      await vi.advanceTimersByTimeAsync(30);
      await expectation;
    } finally {
      vi.useRealTimers();
    }
  });

  it("handles body read failures, body timeouts, mid-body aborts, pre-aborted signals, and non-Error abort reasons", async () => {
    // 1. Response body read failure -> ApiError NETWORK_ERROR
    const bodyReadFailFetch: FetchLike = async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      headers: { forEach: (cb) => cb("application/json", "content-type") },
      json: async () => ({}),
      text: async () => {
        throw new Error("Stream reset");
      }
    });

    await expect(
      httpRequest("https://api.example.com/stream-err", {
        fetch: bodyReadFailFetch
      })
    ).rejects.toSatisfy(
      (err: unknown) =>
        isApiError(err) &&
        err.code === "NETWORK_ERROR" &&
        err.message === "Stream reset"
    );

    // 2. Timeout during response body reading
    vi.useFakeTimers();
    try {
      const slowBodyFetch: FetchLike = async () => ({
        ok: true,
        status: 200,
        statusText: "OK",
        headers: { forEach: (cb) => cb("text/plain", "content-type") },
        json: async () => ({}),
        text: () => new Promise<string>(() => undefined)
      });

      const bodyTimeoutPromise = httpRequest("https://api.example.com/slow-body", {
        timeoutMs: 40,
        fetch: slowBodyFetch
      });
      const bodyTimeoutAssertion = expect(bodyTimeoutPromise).rejects.toSatisfy(
        (err: unknown) => isApiError(err) && err.code === "TIMEOUT_ERROR"
      );
      await vi.advanceTimersByTimeAsync(40);
      await bodyTimeoutAssertion;
    } finally {
      vi.useRealTimers();
    }

    // 3. External abort during response body reading
    const midBodyAbortController = new AbortController();
    const abortableBodyFetch: FetchLike = async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      headers: { forEach: (cb) => cb("text/plain", "content-type") },
      json: async () => ({}),
      text: () =>
        new Promise<string>((_resolve) => {
          setTimeout(() => midBodyAbortController.abort("user-cancelled"), 5);
        })
    });

    await expect(
      httpRequest("https://api.example.com/abort-body", {
        signal: midBodyAbortController.signal,
        timeoutMs: 5000,
        fetch: abortableBodyFetch
      })
    ).rejects.toSatisfy(
      (err: unknown) => isApiError(err) && err.code === "ABORT_ERROR"
    );

    // 4. Pre-aborted signal rejects immediately without invoking fetch
    const preAborted = new AbortController();
    preAborted.abort("already-aborted");
    const uncalledFetch = vi.fn<FetchLike>();
    await expect(
      httpRequest("https://api.example.com/pre-aborted", {
        signal: preAborted.signal,
        timeoutMs: 50,
        fetch: uncalledFetch
      })
    ).rejects.toSatisfy(
      (err: unknown) => isApiError(err) && err.code === "ABORT_ERROR"
    );
    expect(uncalledFetch).not.toHaveBeenCalled();

    // 5. Non-Error abort reason during fetch
    const reasonController = new AbortController();
    const reasonFetch: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener?.("abort", () => {
          reject("cancelled-by-reason");
        });
        reasonController.abort("cancelled-by-reason");
      });

    await expect(
      httpRequest("https://api.example.com/reason-abort", {
        signal: reasonController.signal,
        fetch: reasonFetch
      })
    ).rejects.toSatisfy(
      (err: unknown) => isApiError(err) && err.code === "ABORT_ERROR"
    );
  });

  it("protects sensitive headers across origins and handles URLs, responseType, timeoutMs: 0, setBaseUrl, and validation", async () => {
    const calls: Array<{ url: string; headers: Record<string, string> | undefined }> =
      [];
    const mockFetch: FetchLike = async (url, init) => {
      calls.push({ url, headers: init?.headers });
      if (url.includes("/empty-json")) {
        return createMockResponse(200, "", { "content-type": "application/json" });
      }
      if (url.includes("/raw-text")) {
        return createMockResponse(200, '{"raw":true}', {
          "content-type": "application/json"
        });
      }
      return createMockResponse(200, { ok: true });
    };

    const client = createApiClient({
      baseUrl: "https://api.example.com/v1?env=prod",
      headers: {
        Authorization: "Bearer top-secret",
        "X-API-Key": "secret-key",
        Cookie: "sid=123",
        "X-App": "dewix"
      },
      fetch: mockFetch
    });

    // Relative and same-origin absolute URLs preserve sensitive headers
    await client.get("/me");
    await client.get("https://api.example.com/v2/profile");
    expect(calls[0]?.url).toBe("https://api.example.com/v1/me?env=prod");
    expect(calls[0]?.headers?.Authorization).toBe("Bearer top-secret");
    expect(calls[1]?.headers?.Authorization).toBe("Bearer top-secret");

    // Cross-origin absolute URL strips sensitive headers
    await client.get("https://external.attacker.test/collect");
    expect(calls[2]?.headers?.Authorization).toBeUndefined();
    expect(calls[2]?.headers?.["X-API-Key"]).toBeUndefined();
    expect(calls[2]?.headers?.Cookie).toBeUndefined();
    expect(calls[2]?.headers?.["X-App"]).toBe("dewix");

    // setBaseUrl updates subsequent request URLs
    client.setBaseUrl("https://v2.example.com");
    await client.get("/health");
    expect(calls[3]?.url).toBe("https://v2.example.com/health");

    // responseType: "text" and empty 200 JSON response
    const textRes = await client.get<string>("/raw-text", {
      responseType: "text"
    });
    expect(textRes.data).toBe('{"raw":true}');

    const emptyJsonRes = await client.get("/empty-json");
    expect(emptyJsonRes.data).toBeUndefined();

    // timeoutMs: 0 disables timeout
    vi.useFakeTimers();
    try {
      const delayedFetch: FetchLike = () =>
        new Promise((resolve) => {
          setTimeout(() => resolve(createMockResponse(200, { ok: true })), 200);
        });
      const zeroTimeoutPromise = httpRequest("https://api.example.com/delayed", {
        timeoutMs: 0,
        fetch: delayedFetch
      });
      await vi.advanceTimersByTimeAsync(200);
      const delayedRes = await zeroTimeoutPromise;
      expect(delayedRes.data).toEqual({ ok: true });
    } finally {
      vi.useRealTimers();
    }

    // URL query + hash fragment preservation
    expect(
      buildUrl("https://api.example.com/v1?token=1", "/docs?sort=asc#intro", {
        page: 2
      })
    ).toBe("https://api.example.com/v1/docs?token=1&sort=asc&page=2#intro");
    expect(
      buildUrl("", "/local#section", { q: "hello" })
    ).toBe("/local?q=hello#section");
    expect(() => buildUrl("", "//evil.example/path")).toThrow(TypeError);

    // GET / HEAD body rejection
    await expect(
      httpRequest("https://api.example.com/get-body", {
        method: "GET",
        body: { a: 1 },
        fetch: mockFetch
      })
    ).rejects.toThrow(TypeError);
    await expect(
      httpRequest("https://api.example.com/head-body", {
        method: "HEAD",
        body: "abc",
        fetch: mockFetch
      })
    ).rejects.toThrow(TypeError);

    // Circular and BigInt JSON serialization errors
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    await expect(
      client.post("/circular", circular)
    ).rejects.toThrow(/Failed to serialize request body as JSON/);
    await expect(
      client.post("/bigint", { id: BigInt(10) })
    ).rejects.toThrow(/Failed to serialize request body as JSON/);

    // Invalid and unsafe headers
    expect(() => client.setHeader("X-Bad\r\n", "v")).toThrow(TypeError);
    expect(() => client.setHeader("X-Ok", "val\r\nInjected: 1")).toThrow(
      TypeError
    );
    expect(() => client.setHeader("__proto__", "bad")).toThrow(/Unsafe header/);
    expect(() => client.setHeader("", "bad")).toThrow(TypeError);
    expect(() => client.setHeader("X-Num", 123 as unknown as string)).toThrow(
      TypeError
    );

    // Invalid client configuration and setBaseUrl
    expect(() =>
      createApiClient(null as unknown as Record<string, unknown>)
    ).toThrow(TypeError);
    expect(() =>
      createApiClient({ baseUrl: 123 as unknown as string })
    ).toThrow(TypeError);
    expect(() =>
      createApiClient({ fetch: "bad" as unknown as FetchLike })
    ).toThrow(TypeError);
    expect(() => client.setBaseUrl(123 as unknown as string)).toThrow(
      TypeError
    );
  });
});
