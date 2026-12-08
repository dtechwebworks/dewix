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

  it("uses Map storage safely, rejects unsafe keys and malformed dicts/options, and normalizes locales", () => {
    // Rejects malformed initial options
    expect(() =>
      createI18n(null as unknown as Record<string, unknown>)
    ).toThrow(TypeError);
    expect(() => createI18n({ locale: "" })).toThrow(/non-empty string/);
    expect(() => createI18n({ fallbackLocale: "   " })).toThrow(
      /non-empty string/
    );
    expect(() => createI18n({ locale: "__proto__" })).toThrow(
      /Unsafe locale/
    );
    expect(() =>
      createI18n({
        messages: { en: "not-an-object" } as unknown as Record<
          string,
          Record<string, string>
        >
      })
    ).toThrow(TypeError);
    expect(() =>
      createI18n({
        messages: { en: { count: 123 } } as unknown as Record<
          string,
          Record<string, string>
        >
      })
    ).toThrow(TypeError);

    const i18n = createI18n({
      locale: "  en  ",
      fallbackLocale: "  en  ",
      messages: {
        "  en  ": {
          hello: "Hello",
          "flat.dotted": "Flat dotted value"
        }
      }
    });

    expect(i18n.getLocale()).toBe("en");
    expect(i18n.getFallbackLocale()).toBe("en");
    expect(i18n.getLocales()).toEqual(["en"]);
    expect(i18n.t("flat.dotted")).toBe("Flat dotted value");

    // Inherited Object.prototype property names do not collide with dictionary lookup
    expect(i18n.hasKey("hello", "toString")).toBe(false);
    expect(i18n.t("hello", undefined, { locale: "toString" })).toBe("Hello");
    expect(i18n.t("valueOf")).toBe("valueOf");

    // Unsafe locale names & dictionary keys are rejected
    for (const unsafe of ["__proto__", "constructor", "prototype"]) {
      expect(() => i18n.setLocale(unsafe)).toThrow(/Unsafe locale/);
      expect(() => i18n.setFallbackLocale(unsafe)).toThrow(/Unsafe fallback/);
      expect(() => i18n.addMessages(unsafe, { a: "b" })).toThrow(/Unsafe locale/);
      expect(() => i18n.setMessages(unsafe, { a: "b" })).toThrow(/Unsafe locale/);
      expect(() => i18n.hasKey("a", unsafe)).toThrow(/Unsafe locale/);
      expect(() => i18n.t("a", undefined, { locale: unsafe })).toThrow(
        /Unsafe locale/
      );
    }

    const unsafeDict = JSON.parse(
      '{"nested":{"__proto__":{"polluted":"yes"}}}'
    ) as Record<string, Record<string, string>>;
    expect(() => i18n.addMessages("en", unsafeDict)).toThrow(
      /Unsafe translation key/
    );
    expect(() => i18n.setMessages("fr", unsafeDict)).toThrow(
      /Unsafe translation key/
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    // Malformed dictionaries do not partially mutate existing dictionaries
    expect(() =>
      i18n.addMessages("en", { valid: "ok", bad: 42 } as unknown as Record<
        string,
        string
      >)
    ).toThrow(TypeError);
    expect(i18n.hasKey("valid", "en")).toBe(false);
    expect(i18n.t("hello")).toBe("Hello");

    // Normalization across setLocale, addMessages, hasKey, and t()
    i18n.addMessages("  fr  ", { hello: "Bonjour" });
    expect(i18n.getLocales()).toEqual(["en", "fr"]);
    expect(i18n.hasKey("hello", "  fr  ")).toBe(true);
    expect(i18n.t("hello", undefined, { locale: "  fr  " })).toBe("Bonjour");
    i18n.setLocale("  fr  ");
    expect(i18n.getLocale()).toBe("fr");
  });

  it("isolates dictionary mutations, handles interpolation edge cases, suppresses duplicate notifications, and validates keys", () => {
    const sourceMessages = {
      en: {
        nested: { label: "Label" },
        greet: "Hello {{name}}, count={count}, active={active}, missing={{missing}}",
        price: "Total: {{amount}}"
      }
    };
    const i18n = createI18n({ locale: "en", messages: sourceMessages });

    // Mutating caller-owned objects after init/addMessages/setMessages does not mutate i18n state
    sourceMessages.en.nested.label = "Mutated";
    expect(i18n.t("nested.label")).toBe("Label");

    const added = { group: { item: "Original" } };
    i18n.addMessages("en", added);
    added.group.item = "Mutated";
    expect(i18n.t("group.item")).toBe("Original");

    const replaced = { title: "Initial" };
    i18n.setMessages("es", replaced);
    replaced.title = "Mutated";
    expect(i18n.t("title", undefined, { locale: "es" })).toBe("Initial");

    // Key pointing to nested dictionary object returns key/defaultValue, never "[object Object]"
    expect(i18n.hasKey("nested")).toBe(false);
    expect(i18n.t("nested")).toBe("nested");
    expect(i18n.t("nested", undefined, { defaultValue: "Fallback" })).toBe(
      "Fallback"
    );

    // Invalid translation key types throw TypeError cleanly
    expect(() => i18n.t(null as unknown as string)).toThrow(
      /Translation key must be a string/
    );
    expect(() => i18n.hasKey(123 as unknown as string)).toThrow(
      /Translation key must be a string/
    );

    // Interpolation: falsy 0/false, missing/null/undefined placeholders, and $&/$$/$100 literal values
    expect(
      i18n.t("greet", {
        name: undefined as unknown as string,
        count: 0,
        active: false
      })
    ).toBe("Hello {{name}}, count=0, active=false, missing={{missing}}");

    expect(
      i18n.t("greet", {
        name: null as unknown as string,
        count: 0,
        active: false
      })
    ).toBe("Hello {{name}}, count=0, active=false, missing={{missing}}");

    expect(i18n.t("price", { amount: "$& $$ $100" })).toBe(
      "Total: $& $$ $100"
    );

    // Duplicate locale notification suppression (including whitespace variants)
    const listener = vi.fn();
    i18n.subscribe(listener);
    i18n.setLocale("en");
    i18n.setLocale("  en  ");
    expect(listener).not.toHaveBeenCalled();

    i18n.setLocale("  es  ");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith("es", "en");
    i18n.setLocale("es");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
