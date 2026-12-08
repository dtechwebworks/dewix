import { createApiClient } from "../api/index.js";
import type { ApiClient, FetchLike } from "../api/index.js";
import { createI18n } from "../i18n/index.js";
import type { I18nManager, TranslationDictionaries } from "../i18n/index.js";
import { createThemeManager } from "../theme/index.js";
import type { ThemeDefinition, ThemeManager } from "../theme/index.js";
import {
  assertValidThemeDefinition,
  assertValidThemeName
} from "../theme/validators.js";
import { isPlainObject } from "../utils/index.js";
import { DEFAULT_CONFIG, createConfigManager } from "./config/index.js";
import type {
  ConfigManager,
  DewixConfig,
  DewixConfigInput
} from "./config/index.js";
import { createEventEmitter } from "./events/index.js";
import type { EventEmitter, EventMap } from "./events/index.js";
import { createStore } from "./store/index.js";
import type { Store, StoreOptions } from "./store/index.js";

export interface DewixBuiltInEvents {
  themeChange: ThemeDefinition;
  localeChange: { locale: string; prevLocale: string };
  configChange: { next: DewixConfig; prev: DewixConfig };
  storeCreate: { name?: string };
  destroy: void;
}

export type DewixEvents<TEvents extends EventMap = Record<string, never>> =
  DewixBuiltInEvents & TEvents;

export interface DewixOptions
  extends Omit<DewixConfigInput<DewixConfig>, "theme"> {
  theme?: string | ThemeDefinition;
  themes?: ThemeDefinition[];
  messages?: TranslationDictionaries;
  fetch?: FetchLike;
}

export interface DewixApp<TEvents extends EventMap = Record<string, never>> {
  readonly config: ConfigManager<DewixConfig>;
  readonly events: EventEmitter<DewixEvents<TEvents>>;
  readonly theme: ThemeManager;
  readonly i18n: I18nManager;
  readonly api: ApiClient;
  createStore: <TState>(
    initialState: TState,
    options?: StoreOptions<TState>
  ) => Store<TState>;
  destroy: () => void;
}

/**
 * Creates a unified, framework-independent DEWIX application core instance.
 */
export function createDewix<TEvents extends EventMap = Record<string, never>>(
  options: DewixOptions = {}
): DewixApp<TEvents> {
  const {
    themes,
    messages,
    fetch: customFetch,
    theme: themeOption,
    ...restConfigInput
  } = options;

  const extraThemes = themes ? [...themes] : [];
  let resolvedThemeName: string | undefined;

  if (themeOption !== undefined) {
    if (typeof themeOption === "string") {
      resolvedThemeName = assertValidThemeName(themeOption);
    } else if (typeof themeOption === "object" && themeOption !== null) {
      const validatedTheme = assertValidThemeDefinition(themeOption);
      extraThemes.push(validatedTheme);
      resolvedThemeName = validatedTheme.name;
    } else {
      throw new TypeError(
        "Theme option must be a theme name string or ThemeDefinition object"
      );
    }
  }

  const configInput: DewixConfigInput<DewixConfig> =
    resolvedThemeName !== undefined
      ? { ...restConfigInput, theme: resolvedThemeName }
      : restConfigInput;

  const validateAppConfig = (
    next: DewixConfig,
    themeManager?: ThemeManager
  ): void => {
    const normalizedTheme = assertValidThemeName(next.theme);
    if (themeManager && !themeManager.has(normalizedTheme)) {
      throw new Error(`Theme "${normalizedTheme}" is not registered`);
    }
    if (typeof next.locale !== "string" || next.locale.trim().length === 0) {
      throw new Error("Locale must be a non-empty string");
    }
    if (
      typeof next.fallbackLocale !== "string" ||
      next.fallbackLocale.trim().length === 0
    ) {
      throw new Error("Fallback locale must be a non-empty string");
    }
    if (!isPlainObject(next.api)) {
      throw new TypeError("api configuration must be a plain object");
    }
    if (typeof next.api.baseUrl !== "string") {
      throw new TypeError("api.baseUrl must be a string");
    }
    if (
      typeof next.api.timeoutMs !== "number" ||
      !Number.isFinite(next.api.timeoutMs) ||
      next.api.timeoutMs < 0
    ) {
      throw new RangeError(
        "api.timeoutMs must be a non-negative finite number"
      );
    }
    if (!isPlainObject(next.api.headers)) {
      throw new TypeError("api.headers must be a plain object");
    }
  };

  let themeManagerRef: ThemeManager | undefined;

  const config = createConfigManager(configInput, DEFAULT_CONFIG, {
    validate(next) {
      validateAppConfig(next, themeManagerRef);
    }
  });
  const events = createEventEmitter<DewixEvents<TEvents>>();
  const initialConfig = config.getAll();
  validateAppConfig(initialConfig);

  const theme = createThemeManager({
    initialTheme: initialConfig.theme,
    themes: extraThemes
  });
  themeManagerRef = theme;

  const i18n = createI18n({
    locale: initialConfig.locale,
    fallbackLocale: initialConfig.fallbackLocale,
    messages
  });

  const api = createApiClient({
    baseUrl: initialConfig.api.baseUrl,
    timeoutMs: initialConfig.api.timeoutMs,
    headers: initialConfig.api.headers,
    fetch: customFetch
  });

  const syncApiHeaders = (
    nextHeaders: Record<string, string>,
    prevHeaders: Record<string, string>
  ): void => {
    const nextLowerKeys = new Set(
      Object.keys(nextHeaders).map((key) => key.toLowerCase())
    );
    for (const prevKey of Object.keys(prevHeaders)) {
      if (!nextLowerKeys.has(prevKey.toLowerCase())) {
        api.removeHeader(prevKey);
      }
    }
    for (const [key, value] of Object.entries(nextHeaders)) {
      if (typeof value === "string" && prevHeaders[key] === value) {
        api.setHeader(key, value);
      }
    }
    for (const [key, value] of Object.entries(nextHeaders)) {
      if (typeof value === "string" && prevHeaders[key] !== value) {
        api.setHeader(key, value);
      }
    }
  };

  const haveHeadersChanged = (
    nextHeaders: Record<string, string>,
    prevHeaders: Record<string, string>
  ): boolean => {
    const nextKeys = Object.keys(nextHeaders);
    const prevKeys = Object.keys(prevHeaders);
    if (nextKeys.length !== prevKeys.length) {
      return true;
    }
    return nextKeys.some((key) => nextHeaders[key] !== prevHeaders[key]);
  };

  const stores = new Set<Store<never>>();
  let syncingTheme = false;
  let syncingLocale = false;

  const unsubTheme = theme.subscribe((nextTheme) => {
    if (!syncingTheme && config.get("theme") !== nextTheme.name) {
      syncingTheme = true;
      try {
        config.set("theme", nextTheme.name);
      } finally {
        syncingTheme = false;
      }
    }
    events.emit(
      "themeChange",
      nextTheme as DewixEvents<TEvents>["themeChange"]
    );
  });

  const unsubI18n = i18n.subscribe((locale, prevLocale) => {
    if (!syncingLocale && config.get("locale") !== locale) {
      syncingLocale = true;
      try {
        config.set("locale", locale);
      } finally {
        syncingLocale = false;
      }
    }
    events.emit("localeChange", {
      locale,
      prevLocale
    } as DewixEvents<TEvents>["localeChange"]);
  });

  const unsubConfig = config.subscribe((next, prev) => {
    if (!syncingTheme && next.theme !== prev.theme) {
      syncingTheme = true;
      try {
        theme.set(next.theme);
      } finally {
        syncingTheme = false;
      }
    }
    if (!syncingLocale && next.locale !== prev.locale) {
      syncingLocale = true;
      try {
        i18n.setLocale(next.locale);
      } finally {
        syncingLocale = false;
      }
    }
    if (next.fallbackLocale !== prev.fallbackLocale) {
      i18n.setFallbackLocale(next.fallbackLocale);
    }
    if (next.api.baseUrl !== prev.api.baseUrl) {
      api.setBaseUrl(next.api.baseUrl);
    }
    if (next.api.timeoutMs !== prev.api.timeoutMs) {
      api.setTimeoutMs(next.api.timeoutMs);
    }
    if (haveHeadersChanged(next.api.headers, prev.api.headers)) {
      syncApiHeaders(next.api.headers, prev.api.headers);
    }
    events.emit("configChange", {
      next,
      prev
    } as DewixEvents<TEvents>["configChange"]);
  });

  return {
    config,
    events,
    theme,
    i18n,
    api,

    createStore<TState>(
      initialState: TState,
      storeOptions?: StoreOptions<TState>
    ): Store<TState> {
      const store = createStore(initialState, storeOptions);
      stores.add(store as unknown as Store<never>);
      events.emit("storeCreate", {
        name: storeOptions?.name
      } as DewixEvents<TEvents>["storeCreate"]);
      return store;
    },

    destroy(): void {
      events.emit("destroy");
      unsubTheme();
      unsubI18n();
      unsubConfig();
      for (const store of stores) {
        store.destroy();
      }
      stores.clear();
      events.clear();
    }
  };
}
