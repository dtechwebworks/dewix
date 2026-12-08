import { deepClone, deepMerge, getPath, isPlainObject } from "../utils/index.js";
import type {
  I18nManager,
  I18nOptions,
  LocaleChangeListener,
  TranslationDictionary,
  TranslationParams,
  TranslateOptions
} from "./types.js";

export * from "./types.js";

const UNSAFE_I18N_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function assertValidLocale(locale: unknown, label = "Locale"): string {
  if (typeof locale !== "string") {
    throw new TypeError(`${label} must be a non-empty string`);
  }
  const trimmed = locale.trim();
  if (trimmed.length === 0) {
    throw new Error(`${label} must be a non-empty string`);
  }
  if (UNSAFE_I18N_KEYS.has(trimmed)) {
    throw new Error(`Unsafe ${label.toLowerCase()} "${trimmed}" is not allowed`);
  }
  return trimmed;
}

function assertValidTranslationDictionary(
  messages: unknown,
  path = "messages",
  active = new WeakSet<object>()
): asserts messages is TranslationDictionary {
  if (!isPlainObject(messages)) {
    throw new TypeError(`Translation dictionary "${path}" must be a plain object`);
  }
  if (active.has(messages)) {
    throw new Error("Circular reference detected in translation dictionary");
  }

  active.add(messages);
  try {
    for (const key of Object.keys(messages)) {
      if (UNSAFE_I18N_KEYS.has(key)) {
        throw new Error(`Unsafe translation key "${key}" is not allowed`);
      }
      const value = messages[key];
      if (typeof value === "string") {
        continue;
      }
      if (isPlainObject(value)) {
        assertValidTranslationDictionary(value, `${path}.${key}`, active);
        continue;
      }
      throw new TypeError(
        `Translation value at "${path}.${key}" must be a string or plain object`
      );
    }
  } finally {
    active.delete(messages);
  }
}

function interpolate(
  template: string,
  params?: TranslationParams
): string {
  if (!params || typeof params !== "object") {
    return template;
  }
  return template.replace(
    /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}|\{\s*([a-zA-Z0-9_.-]+)\s*\}/g,
    (match, doubleKey?: string, singleKey?: string) => {
      const key = doubleKey ?? singleKey;
      if (!key || !Object.prototype.hasOwnProperty.call(params, key)) {
        return match;
      }
      const value = (params as Record<string, unknown>)[key];
      if (value === undefined || value === null) {
        return match;
      }
      return String(value);
    }
  );
}

function lookupTranslation(
  dictionary: TranslationDictionary | undefined,
  key: string
): string | undefined {
  if (!dictionary) {
    return undefined;
  }
  if (Object.prototype.hasOwnProperty.call(dictionary, key)) {
    const direct = dictionary[key];
    if (typeof direct === "string") {
      return direct;
    }
  }
  const nested = getPath<unknown>(
    dictionary as Record<string, unknown>,
    key
  );
  return typeof nested === "string" ? nested : undefined;
}

/**
 * Creates a lightweight, framework-independent i18n manager with nested dictionaries,
 * parameter interpolation, and fallback locale resolution.
 */
export function createI18n(options: I18nOptions = {}): I18nManager {
  if (!isPlainObject(options)) {
    throw new TypeError("i18n options must be a plain object");
  }

  let currentLocale =
    options.locale !== undefined
      ? assertValidLocale(options.locale, "Locale")
      : "en";
  let fallbackLocale =
    options.fallbackLocale !== undefined
      ? assertValidLocale(options.fallbackLocale, "Fallback locale")
      : "en";

  const validatedEntries: Array<[string, TranslationDictionary]> = [];
  if (options.messages !== undefined) {
    if (!isPlainObject(options.messages)) {
      throw new TypeError("i18n messages must be a plain object");
    }
    for (const key of Object.keys(options.messages)) {
      const normalizedLocale = assertValidLocale(key, "Locale");
      const dict = options.messages[key];
      assertValidTranslationDictionary(dict, `messages.${normalizedLocale}`);
      validatedEntries.push([normalizedLocale, deepClone(dict)]);
    }
  }

  const dictionaries = new Map<string, TranslationDictionary>(validatedEntries);
  const listeners = new Set<LocaleChangeListener>();

  return {
    getLocale(): string {
      return currentLocale;
    },

    setLocale(locale: string): void {
      const normalizedLocale = assertValidLocale(locale, "Locale");
      const prev = currentLocale;
      if (prev === normalizedLocale) {
        return;
      }
      currentLocale = normalizedLocale;
      for (const listener of Array.from(listeners)) {
        if (listeners.has(listener)) {
          listener(normalizedLocale, prev);
        }
      }
    },

    getFallbackLocale(): string {
      return fallbackLocale;
    },

    setFallbackLocale(locale: string): void {
      fallbackLocale = assertValidLocale(locale, "Fallback locale");
    },

    getLocales(): string[] {
      return Array.from(dictionaries.keys());
    },

    addMessages(locale: string, messages: TranslationDictionary): void {
      const normalizedLocale = assertValidLocale(locale, "Locale");
      assertValidTranslationDictionary(messages);
      const existing = dictionaries.get(normalizedLocale) ?? {};
      const merged = deepMerge(
        existing as Record<string, unknown>,
        messages as Record<string, unknown>
      ) as TranslationDictionary;
      dictionaries.set(normalizedLocale, merged);
    },

    setMessages(locale: string, messages: TranslationDictionary): void {
      const normalizedLocale = assertValidLocale(locale, "Locale");
      assertValidTranslationDictionary(messages);
      dictionaries.set(normalizedLocale, deepClone(messages));
    },

    hasKey(key: string, locale?: string): boolean {
      if (typeof key !== "string") {
        throw new TypeError("Translation key must be a string");
      }
      const targetLocale =
        locale !== undefined
          ? assertValidLocale(locale, "Locale")
          : currentLocale;
      return lookupTranslation(dictionaries.get(targetLocale), key) !== undefined;
    },

    t(
      key: string,
      params?: TranslationParams,
      translateOptions?: TranslateOptions
    ): string {
      if (typeof key !== "string") {
        throw new TypeError("Translation key must be a string");
      }
      if (translateOptions !== undefined && !isPlainObject(translateOptions)) {
        throw new TypeError("Translate options must be a plain object");
      }
      if (
        translateOptions?.defaultValue !== undefined &&
        typeof translateOptions.defaultValue !== "string"
      ) {
        throw new TypeError("defaultValue must be a string");
      }

      const targetLocale =
        translateOptions?.locale !== undefined
          ? assertValidLocale(translateOptions.locale, "Locale")
          : currentLocale;

      const primary = lookupTranslation(dictionaries.get(targetLocale), key);
      if (primary !== undefined) {
        return interpolate(primary, params);
      }

      if (targetLocale !== fallbackLocale) {
        const fallback = lookupTranslation(
          dictionaries.get(fallbackLocale),
          key
        );
        if (fallback !== undefined) {
          return interpolate(fallback, params);
        }
      }

      if (translateOptions?.defaultValue !== undefined) {
        return interpolate(translateOptions.defaultValue, params);
      }

      return key;
    },

    subscribe(listener: LocaleChangeListener): () => void {
      if (typeof listener !== "function") {
        throw new TypeError("Locale listener must be a function");
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }
  };
}
