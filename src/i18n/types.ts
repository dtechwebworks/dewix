export interface TranslationDictionary {
  [key: string]: string | TranslationDictionary;
}

export type TranslationDictionaries = Record<string, TranslationDictionary>;

export type TranslationParams = Record<string, string | number | boolean>;

export interface TranslateOptions {
  locale?: string;
  defaultValue?: string;
}

export interface I18nOptions {
  locale?: string;
  fallbackLocale?: string;
  messages?: TranslationDictionaries;
}

export type LocaleChangeListener = (
  nextLocale: string,
  prevLocale: string
) => void;

export interface I18nManager {
  getLocale: () => string;
  setLocale: (locale: string) => void;
  getFallbackLocale: () => string;
  setFallbackLocale: (locale: string) => void;
  getLocales: () => string[];
  addMessages: (locale: string, messages: TranslationDictionary) => void;
  setMessages: (locale: string, messages: TranslationDictionary) => void;
  hasKey: (key: string, locale?: string) => boolean;
  t: (
    key: string,
    params?: TranslationParams,
    options?: TranslateOptions
  ) => string;
  subscribe: (listener: LocaleChangeListener) => () => void;
}
