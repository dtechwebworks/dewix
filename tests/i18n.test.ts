import { describe, expect, it, vi } from "vitest";
import { createI18n } from "../src/i18n/index.js";

describe("i18n", () => {
  it("resolves nested keys, interpolates params, and falls back cleanly", () => {
    const i18n = createI18n({
      locale: "fr",
      fallbackLocale: "en",
      messages: {
        en: {
          common: {
            welcome: "Welcome, {{name}}!",
            items: "You have {count} items"
          },
          onlyEnglish: "Fallback text"
        },
        fr: {
          common: {
            welcome: "Bienvenue, {{name}}!"
          }
        }
      }
    });

    expect(i18n.t("common.welcome", { name: "DEWIX" })).toBe("Bienvenue, DEWIX!");
    expect(i18n.t("onlyEnglish")).toBe("Fallback text");
    expect(i18n.t("common.items", { count: 3 })).toBe("You have 3 items");
    expect(i18n.t("missing.key", undefined, { defaultValue: "Default" })).toBe(
      "Default"
    );
    expect(i18n.t("missing.key")).toBe("missing.key");
  });

  it("supports merging messages, checking keys, and subscribing to locale changes", () => {
    const i18n = createI18n({ locale: "en" });
    i18n.addMessages("en", { nav: { home: "Home" } });
    i18n.addMessages("en", { nav: { about: "About" } });

    expect(i18n.t("nav.home")).toBe("Home");
    expect(i18n.t("nav.about")).toBe("About");
    expect(i18n.hasKey("nav.home")).toBe(true);
    expect(i18n.hasKey("nav.missing")).toBe(false);
    expect(i18n.getLocales()).toEqual(["en"]);

    const listener = vi.fn();
    const unsub = i18n.subscribe(listener);
    i18n.setLocale("es");
    expect(i18n.getLocale()).toBe("es");
    expect(listener).toHaveBeenCalledWith("es", "en");

    unsub();
    i18n.setLocale("de");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("supports setMessages, setFallbackLocale, per-call locale overrides, safe listener removal, and rejects invalid locales", () => {
    const i18n = createI18n({
      locale: "fr",
      fallbackLocale: "en",
      messages: {
        en: { greeting: "Hello", farewell: "Goodbye" },
        es: { greeting: "Hola" },
        fr: { greeting: "Bonjour", oldKey: "Old" }
      }
    });

    // setMessages replaces the entire locale dictionary (unlike addMessages)
    i18n.setMessages("fr", { greeting: "Salut" });
    expect(i18n.hasKey("oldKey", "fr")).toBe(false);
    expect(i18n.t("greeting")).toBe("Salut");

    // Per-call locale override without mutating active locale
    expect(i18n.t("greeting", undefined, { locale: "es" })).toBe("Hola");
    expect(i18n.getLocale()).toBe("fr");

    // setFallbackLocale switches fallback target
    i18n.setFallbackLocale("es");
    expect(i18n.getFallbackLocale()).toBe("es");
    expect(i18n.t("farewell")).toBe("farewell");
    i18n.setFallbackLocale("en");
    expect(i18n.t("farewell")).toBe("Goodbye");

    // Listener validation & sibling removal during notification
    expect(() =>
      i18n.subscribe("bad" as unknown as () => void)
    ).toThrow(TypeError);

    let unsubSecond: () => void = () => undefined;
    const second = vi.fn();
    const first = vi.fn(() => {
      unsubSecond();
    });
    i18n.subscribe(first);
    unsubSecond = i18n.subscribe(second);

    i18n.setLocale("es");
    expect(first).toHaveBeenCalledWith("es", "fr");
    expect(second).not.toHaveBeenCalled();

    // Invalid or empty locale errors
    expect(() => i18n.setLocale("")).toThrow(/non-empty string/);
    expect(() => i18n.setLocale("   ")).toThrow(/non-empty string/);
    expect(() => i18n.setFallbackLocale("")).toThrow(/non-empty string/);
    expect(() => i18n.addMessages(" ", { a: "b" })).toThrow(/non-empty string/);
    expect(() => i18n.setMessages("", { a: "b" })).toThrow(/non-empty string/);
  });
});
