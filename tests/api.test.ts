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
});
