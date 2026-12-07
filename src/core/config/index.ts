import { deepClone, deepMerge, isPlainObject } from "../../utils/index.js";
import type { DeepPartial } from "../../utils/index.js";

export interface DewixApiConfig {
  baseUrl: string;
  timeoutMs: number;
  headers: Record<string, string>;
}

export interface DewixConfig {
  appName: string;
  theme: string;
  locale: string;
  fallbackLocale: string;
  debug: boolean;
  api: DewixApiConfig;
  [key: string]: unknown;
}

export type DewixConfigInput<TConfig extends DewixConfig = DewixConfig> =
  DeepPartial<TConfig>;

export type ConfigListener<TConfig extends DewixConfig = DewixConfig> = (
  nextConfig: TConfig,
  prevConfig: TConfig
) => void;

export type ConfigValidator<TConfig extends DewixConfig = DewixConfig> = (
  nextConfig: TConfig,
  prevConfig: TConfig
) => void;

export interface ConfigManagerOptions<TConfig extends DewixConfig = DewixConfig> {
  validate?: ConfigValidator<TConfig>;
}

export interface ConfigManager<TConfig extends DewixConfig = DewixConfig> {
  getAll: () => TConfig;
  get: <K extends keyof TConfig>(key: K) => TConfig[K];
  set: <K extends keyof TConfig>(key: K, value: TConfig[K]) => TConfig;
  update: (patch: DewixConfigInput<TConfig>) => TConfig;
  reset: () => TConfig;
  subscribe: (listener: ConfigListener<TConfig>) => () => void;
}

export const DEFAULT_CONFIG: DewixConfig = {
  appName: "DEWIX App",
  theme: "light",
  locale: "en",
  fallbackLocale: "en",
  debug: false,
  api: {
    baseUrl: "",
    timeoutMs: 10000,
    headers: {}
  }
};

/**
 * Creates an isolated, type-safe configuration manager with deep defaults merging
 * and reactive change subscriptions.
 */
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function areConfigValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    return false;
  }
  if (a instanceof Date || b instanceof Date) {
    return (
      a instanceof Date &&
      b instanceof Date &&
      Object.is(a.getTime(), b.getTime())
    );
  }
  if (a instanceof RegExp || b instanceof RegExp) {
    return (
      a instanceof RegExp &&
      b instanceof RegExp &&
      a.source === b.source &&
      a.flags === b.flags
    );
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((item, index) => areConfigValuesEqual(item, b[index]));
  }
  if (!isPlainObject(a) || !isPlainObject(b)) {
    return false;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }
  return keysA.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      areConfigValuesEqual(a[key], b[key])
  );
}

export function createConfigManager<TConfig extends DewixConfig = DewixConfig>(
  initialConfig?: DewixConfigInput<TConfig>,
  defaults: TConfig = DEFAULT_CONFIG as TConfig,
  options: ConfigManagerOptions<TConfig> = {}
): ConfigManager<TConfig> {
  const baseDefaults = deepClone(defaults);
  let current: TConfig = initialConfig
    ? deepMerge(baseDefaults, initialConfig as Record<string, unknown>)
    : deepClone(baseDefaults);

  const listeners = new Set<ConfigListener<TConfig>>();
  const validate = options.validate;

  const notify = (next: TConfig, prev: TConfig): void => {
    for (const listener of Array.from(listeners)) {
      if (listeners.has(listener)) {
        listener(deepClone(next), deepClone(prev));
      }
    }
  };

  const commit = (next: TConfig): TConfig => {
    const prev = current;
    validate?.(deepClone(next), deepClone(prev));
    current = next;
    notify(next, prev);
    return deepClone(next);
  };

  return {
    getAll(): TConfig {
      return deepClone(current);
    },

    get<K extends keyof TConfig>(key: K): TConfig[K] {
      return deepClone(current[key]);
    },

    set<K extends keyof TConfig>(key: K, value: TConfig[K]): TConfig {
      if (typeof key === "string" && UNSAFE_KEYS.has(key)) {
        throw new Error(`Invalid configuration key "${key}"`);
      }
      const next = deepClone(current);
      (next as Record<string, unknown>)[String(key)] = deepClone(value);
      return commit(next);
    },

    update(patch: DewixConfigInput<TConfig>): TConfig {
      if (!isPlainObject(patch)) {
        throw new TypeError("Configuration patch must be a plain object");
      }
      const next = deepMerge(current, patch as Record<string, unknown>);
      return commit(next);
    },

    reset(): TConfig {
      const next = deepClone(baseDefaults);
      if (areConfigValuesEqual(current, next)) {
        return next;
      }
      return commit(next);
    },

    subscribe(listener: ConfigListener<TConfig>): () => void {
      if (typeof listener !== "function") {
        throw new TypeError("Config listener must be a function");
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }
  };
}

const globalConfigManager = createConfigManager();

export function getGlobalConfigManager(): ConfigManager<DewixConfig> {
  return globalConfigManager;
}

export function configureDewix(
  patch: DewixConfigInput<DewixConfig>
): DewixConfig {
  return globalConfigManager.update(patch);
}

export function getGlobalConfig(): DewixConfig {
  return globalConfigManager.getAll();
}

export function resetGlobalConfig(): DewixConfig {
  return globalConfigManager.reset();
}
