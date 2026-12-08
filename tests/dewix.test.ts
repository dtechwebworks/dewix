import { describe, expect, it, vi } from "vitest";
import { createDewix, createTheme, darkTheme, lightTheme } from "../src/index.js";

describe("createDewix integration", () => {
  it("initializes light, dark, and custom themes correctly", () => {
    const defaultApp = createDewix();
    expect(defaultApp.theme.getName()).toBe("light");
    expect(defaultApp.theme.get().mode).toBe("light");
    expect(defaultApp.theme.get().tokens).toEqual(lightTheme.tokens);
    defaultApp.destroy();

    const darkApp = createDewix({ theme: "dark" });
    expect(darkApp.theme.getName()).toBe("dark");
    expect(darkApp.theme.get().mode).toBe("dark");
    expect(darkApp.theme.get().tokens).toEqual(darkTheme.tokens);
    expect(darkApp.config.get("theme")).toBe("dark");
    darkApp.destroy();

    const customTheme = createTheme("aurora", {
      mode: "dark",
      tokens: { colors: { primary: "#ec4899" } }
    });
    const customApp = createDewix({ theme: customTheme });
    expect(customApp.theme.getName()).toBe("aurora");
    expect(customApp.theme.get().mode).toBe("dark");
    expect(customApp.theme.getToken<string>("colors.primary")).toBe("#ec4899");
    expect(customApp.config.get("theme")).toBe("aurora");
    customApp.destroy();
  });

  it("orchestrates config, stores, events, themes, i18n, and api cleanly", async () => {
    const customOcean = createTheme({
      name: "ocean",
      mode: "dark",
      tokens: { colors: { primary: "#0ea5e9" } }
    });

    const app = createDewix<{ userLogin: { id: string } }>({
      appName: "Dtech Portal",
      theme: "light",
      locale: "en",
      themes: [customOcean],
      messages: {
        en: { greeting: "Hello {{name}}" },
        es: { greeting: "Hola {{name}}" }
      },
      api: { baseUrl: "https://api.example.com" },
      fetch: async (url) => ({
        ok: true,
        status: 200,
        statusText: "OK",
        headers: {
          forEach(cb) {
            cb("application/json", "content-type");
          }
        },
        async json() {
          return { url };
        },
        async text() {
          return JSON.stringify({ url });
        }
      })
    });

    const counter = app.createStore({ count: 0 }, { name: "counter" });
    counter.setState({ count: 1 });
    expect(counter.getState()).toEqual({ count: 1 });

    const onThemeChange = vi.fn();
    const onLocaleChange = vi.fn();
    const onUserLogin = vi.fn();

    app.events.on("themeChange", onThemeChange);
    app.events.on("localeChange", onLocaleChange);
    app.events.on("userLogin", onUserLogin);

    app.theme.set("dark");
    expect(app.theme.getName()).toBe("dark");
    expect(app.config.get("theme")).toBe("dark");
    expect(onThemeChange).toHaveBeenCalledWith(
      expect.objectContaining({ name: "dark", mode: "dark" })
    );

    // Repeating set("dark") with identical theme should not emit duplicate themeChange
    app.theme.set("dark");
    expect(onThemeChange).toHaveBeenCalledTimes(1);

    app.theme.set("ocean");
    expect(app.theme.getToken<string>("colors.primary")).toBe("#0ea5e9");

    app.i18n.setLocale("es");
    expect(app.i18n.t("greeting", { name: "DEWIX" })).toBe("Hola DEWIX");
    expect(app.config.get("locale")).toBe("es");
    expect(onLocaleChange).toHaveBeenCalledWith({
      locale: "es",
      prevLocale: "en"
    });

    app.events.emit("userLogin", { id: "u_1" });
    expect(onUserLogin).toHaveBeenCalledWith({ id: "u_1" });

    const response = await app.api.get<{ url: string }>("/health");
    expect(response.data.url).toBe("https://api.example.com/health");

    app.destroy();
    expect(app.events.listenerCount("themeChange")).toBe(0);
  });

  it("synchronizes api baseUrl, timeoutMs, and headers from config updates and reset", async () => {
    let lastUrl = "";
    let lastHeaders: Record<string, string> | undefined;

    const app = createDewix({
      api: {
        baseUrl: "https://v1.example.com",
        timeoutMs: 5000,
        headers: { Authorization: "Bearer v1" }
      },
      fetch: async (url, init) => {
        lastUrl = url;
        lastHeaders = init?.headers;
        return {
          ok: true,
          status: 200,
          statusText: "OK",
          headers: {
            forEach(cb) {
              cb("application/json", "content-type");
            }
          },
          async json() {
            return { ok: true };
          },
          async text() {
            return JSON.stringify({ ok: true });
          }
        };
      }
    });

    app.config.update({
      api: {
        baseUrl: "https://v2.example.com",
        timeoutMs: 2500,
        headers: { authorization: "Bearer v2", "x-app": "dewix" }
      }
    });

    expect(app.api.getConfig()).toEqual({
      baseUrl: "https://v2.example.com",
      timeoutMs: 2500,
      headers: {
        authorization: "Bearer v2",
        "x-app": "dewix"
      }
    });

    await app.api.get("/ping");
    expect(lastUrl).toBe("https://v2.example.com/ping");
    expect(lastHeaders).toEqual({
      authorization: "Bearer v2",
      "x-app": "dewix"
    });

    app.config.set("api", {
      baseUrl: "https://v3.example.com",
      timeoutMs: 1200,
      headers: { "x-only": "yes" }
    });
    expect(app.api.getConfig()).toEqual({
      baseUrl: "https://v3.example.com",
      timeoutMs: 1200,
      headers: { "x-only": "yes" }
    });

    app.config.reset();
    expect(app.api.getConfig()).toEqual({
      baseUrl: "",
      timeoutMs: 10000,
      headers: {}
    });

    app.destroy();
  });

  it("rejects invalid theme and empty locale without desyncing config or emitting events", () => {
    expect(() => createDewix({ locale: "" })).toThrow(/Locale must be a non-empty string/);
    expect(() => createDewix({ fallbackLocale: "   " })).toThrow(
      /Fallback locale must be a non-empty string/
    );
    expect(() =>
      createDewix({
        theme: { name: "broken", mode: "light" } as unknown as string
      })
    ).toThrow(TypeError);
    expect(() => createDewix({ theme: "__proto__" })).toThrow(/Unsafe theme name/);

    const app = createDewix({ theme: "light", locale: "en" });
    const onConfigChange = vi.fn();
    const onThemeChange = vi.fn();
    const onLocaleChange = vi.fn();

    app.events.on("configChange", onConfigChange);
    app.events.on("themeChange", onThemeChange);
    app.events.on("localeChange", onLocaleChange);

    expect(() => app.config.set("theme", "nonexistent")).toThrow(/not registered/);
    expect(() => app.config.set("theme", "__proto__")).toThrow(/Unsafe theme name/);
    expect(() => app.config.update({ theme: "nonexistent" })).toThrow(/not registered/);
    expect(app.config.get("theme")).toBe("light");
    expect(app.theme.getName()).toBe("light");

    expect(() => app.config.set("locale", "")).toThrow(/non-empty string/);
    expect(() => app.config.update({ locale: "   " })).toThrow(/non-empty string/);
    expect(() => app.config.set("fallbackLocale", "")).toThrow(/non-empty string/);
    expect(app.config.get("locale")).toBe("en");
    expect(app.i18n.getLocale()).toBe("en");
    expect(app.config.get("fallbackLocale")).toBe("en");
    expect(app.i18n.getFallbackLocale()).toBe("en");

    expect(onConfigChange).not.toHaveBeenCalled();
    expect(onThemeChange).not.toHaveBeenCalled();
    expect(onLocaleChange).not.toHaveBeenCalled();

    app.destroy();
  });
});
