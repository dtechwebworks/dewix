import { deepClone, deepMerge, getPath } from "../utils/index.js";
import type {
  I18nManager,
  I18nOptions,
  LocaleChangeListener,
  TranslationDictionaries,
  TranslationDictionary,
  TranslationParams,
  TranslateOptions
} from "./types.js";

export * from "./types.js";

function interpolate(
  template: string,
  params?: TranslationParams
): string {
  if (!params) {
    return template;
  }
  return template.replace(
    /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}|\{\s*([a-zA-Z0-9_.-]+)\s*\}/g,
    (match, doubleKey?: string, singleKey?: string) => {
      const key = doubleKey ?? singleKey;
      if (!key || !Object.prototype.hasOwnProperty.call(params, key)) {
        return match;
      }
      return String(params[key]);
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
  let currentLocale = options.locale ?? "en";
  let fallbackLocale = options.fallbackLocale ?? "en";
  const dictionaries: TranslationDictionaries = {};
  const listeners = new Set<LocaleChangeListener>();

  if (options.messages) {
    for (const [locale, messages] of Object.entries(options.messages)) {
      dictionaries[locale] = deepClone(messages);
    }
  }

  return {
    getLocale(): string {
      return currentLocale;
    },

    setLocale(locale: string): void {
      if (typeof locale !== "string" || locale.trim().length === 0) {
        throw new Error("Locale must be a non-empty string");
      }
      const prev = currentLocale;
      if (prev === locale) {
        return;
      }
      currentLocale = locale;
      for (const listener of Array.from(listeners)) {
        if (listeners.has(listener)) {
          listener(locale, prev);
        }
      }
    },

    getFallbackLocale(): string {
      return fallbackLocale;
    },

    setFallbackLocale(locale: string): void {
      if (typeof locale !== "string" || locale.trim().length === 0) {
        throw new Error("Fallback locale must be a non-empty string");
      }
      fallbackLocale = locale;
    },

    getLocales(): string[] {
      return Object.keys(dictionaries);
    },

    addMessages(locale: string, messages: TranslationDictionary): void {
      if (typeof locale !== "string" || locale.trim().length === 0) {
        throw new Error("Locale must be a non-empty string");
      }
      const existing = dictionaries[locale] ?? {};
      dictionaries[locale] = deepMerge(
        existing as Record<string, unknown>,
        messages as Record<string, unknown>
      ) as TranslationDictionary;
    },

    setMessages(locale: string, messages: TranslationDictionary): void {
      if (typeof locale !== "string" || locale.trim().length === 0) {
        throw new Error("Locale must be a non-empty string");
      }
      dictionaries[locale] = deepClone(messages);
    },

    hasKey(key: string, locale = currentLocale): boolean {
      return lookupTranslation(dictionaries[locale], key) !== undefined;
    },

    t(
      key: string,
      params?: TranslationParams,
      translateOptions?: TranslateOptions
    ): string {
      const targetLocale = translateOptions?.locale ?? currentLocale;
      const primary = lookupTranslation(dictionaries[targetLocale], key);
      if (primary !== undefined) {
        return interpolate(primary, params);
      }

      if (targetLocale !== fallbackLocale) {
        const fallback = lookupTranslation(dictionaries[fallbackLocale], key);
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
