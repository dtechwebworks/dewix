import { deepClone, deepMerge, getPath, isPlainObject } from "../utils/index.js";
import type { DeepPartial } from "../utils/index.js";
import { darkTheme, lightTheme } from "./presets.js";
import type {
  ShadowToken,
  ThemeDefinition,
  ThemeInput,
  ThemeListener,
  ThemeManager,
  ThemeManagerOptions,
  ThemeMode,
  ThemeOverrides,
  ThemeTokens
} from "./types.js";
import {
  ROOT_TOKEN_GROUPS,
  UNSAFE_THEME_KEYS,
  areThemesEqual,
  assertNoUnsafeKeys,
  assertValidMode,
  assertValidThemeDefinition,
  assertValidThemeName,
  validateThemeTokens
} from "./validators.js";

export * from "./types.js";
export { lightTheme, darkTheme } from "./presets.js";

function getPresetTheme(mode: ThemeMode): ThemeDefinition {
  return mode === "dark" ? darkTheme : lightTheme;
}

function isCompleteThemeCandidate(value: unknown): value is ThemeDefinition {
  if (!isPlainObject(value)) {
    return false;
  }
  if (!("name" in value && "mode" in value && "tokens" in value)) {
    return false;
  }
  if (!isPlainObject(value.tokens)) {
    return false;
  }
  const tokenKeys = Object.keys(value.tokens);
  return (
    tokenKeys.includes("colors") &&
    tokenKeys.includes("typography") &&
    tokenKeys.includes("spacing") &&
    tokenKeys.includes("borders") &&
    tokenKeys.includes("shadows")
  );
}

/**
 * Creates a theme definition from a built-in preset name ("light" | "dark"),
 * a theme name with configuration overrides, or a ThemeInput configuration object.
 */
export function createTheme(
  preset: ThemeMode,
  overrides?: ThemeOverrides
): ThemeDefinition;
export function createTheme(
  name: string,
  config: ThemeOverrides | ThemeDefinition
): ThemeDefinition;
export function createTheme(
  input: ThemeInput,
  baseTheme?: ThemeDefinition
): ThemeDefinition;
export function createTheme(
  input: ThemeMode | string | ThemeInput,
  secondArg?: ThemeOverrides | ThemeDefinition
): ThemeDefinition {
  if (typeof input === "string") {
    const trimmedName = assertValidThemeName(input);
    const isBuiltInPreset = trimmedName === "light" || trimmedName === "dark";

    if (secondArg === undefined) {
      if (!isBuiltInPreset) {
        throw new Error(
          `Unknown built-in theme "${trimmedName}". Pass "light", "dark", or a theme configuration object.`
        );
      }
      return deepClone(getPresetTheme(trimmedName));
    }

    if (isCompleteThemeCandidate(secondArg)) {
      const validatedBase = assertValidThemeDefinition(secondArg);
      return {
        name: trimmedName,
        mode: validatedBase.mode,
        tokens: validatedBase.tokens
      };
    }

    if (!isPlainObject(secondArg)) {
      throw new TypeError("Theme configuration overrides must be a plain object");
    }

    if (secondArg.mode !== undefined) {
      assertValidMode(secondArg.mode);
    }

    const resolvedName =
      secondArg.name !== undefined
        ? assertValidThemeName(secondArg.name)
        : trimmedName;

    if (secondArg.tokens !== undefined) {
      if (!isPlainObject(secondArg.tokens)) {
        throw new TypeError("Theme tokens must be a plain object");
      }
      assertNoUnsafeKeys(secondArg.tokens);
    }

    const resolvedMode: ThemeMode =
      secondArg.mode ?? (isBuiltInPreset ? trimmedName : "light");
    const base = isBuiltInPreset
      ? getPresetTheme(trimmedName)
      : getPresetTheme(resolvedMode);

    const mergedTokens = secondArg.tokens
      ? deepMerge(
          base.tokens as unknown as Record<string, unknown>,
          secondArg.tokens as unknown as Record<string, unknown>
        )
      : deepClone(base.tokens);

    validateThemeTokens(mergedTokens);

    return {
      name: resolvedName,
      mode: resolvedMode,
      tokens: mergedTokens as unknown as ThemeTokens
    };
  }

  if (!isPlainObject(input)) {
    throw new TypeError(
      'Theme input must be "light", "dark", or a theme configuration object'
    );
  }

  const resolvedName = assertValidThemeName(input.name);

  if (input.mode !== undefined) {
    assertValidMode(input.mode);
  }

  const baseTheme =
    secondArg !== undefined ? assertValidThemeDefinition(secondArg) : undefined;

  if (input.tokens !== undefined) {
    if (!isPlainObject(input.tokens)) {
      throw new TypeError("Theme tokens must be a plain object");
    }
    assertNoUnsafeKeys(input.tokens);
  }

  const resolvedMode: ThemeMode = input.mode ?? baseTheme?.mode ?? "light";
  const base = baseTheme ?? getPresetTheme(resolvedMode);

  const mergedTokens = input.tokens
    ? deepMerge(
        base.tokens as unknown as Record<string, unknown>,
        input.tokens as unknown as Record<string, unknown>
      )
    : deepClone(base.tokens);

  validateThemeTokens(mergedTokens);

  return {
    name: resolvedName,
    mode: resolvedMode,
    tokens: mergedTokens as unknown as ThemeTokens
  };
}

function formatAlpha(alpha: number): number {
  return Number(Math.max(0, Math.min(1, alpha)).toFixed(4));
}

function applyColorOpacity(color: string, opacity: number): string {
  const alpha = formatAlpha(opacity);
  if (alpha >= 1) {
    return color;
  }

  const trimmed = color.trim();
  const hex = trimmed.startsWith("#") ? trimmed.slice(1) : null;

  if (hex !== null && /^[0-9a-fA-F]+$/.test(hex)) {
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0]! + hex[0]!, 16);
      const g = parseInt(hex[1]! + hex[1]!, 16);
      const b = parseInt(hex[2]! + hex[2]!, 16);
      const baseAlpha = hex.length === 4 ? parseInt(hex[3]! + hex[3]!, 16) / 255 : 1;
      return `rgba(${r}, ${g}, ${b}, ${formatAlpha(baseAlpha * alpha)})`;
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const baseAlpha = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return `rgba(${r}, ${g}, ${b}, ${formatAlpha(baseAlpha * alpha)})`;
    }
  }

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i
  );
  if (rgbMatch) {
    const baseAlpha = rgbMatch[4] !== undefined ? Number(rgbMatch[4]) : 1;
    const effectiveAlpha = Number.isFinite(baseAlpha)
      ? formatAlpha(baseAlpha * alpha)
      : alpha;
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${effectiveAlpha})`;
  }

  return color;
}

/**
 * Formats a framework-independent ShadowToken as a CSS box-shadow string.
 */
export function formatShadowCss(shadow: ShadowToken): string {
  if (!Number.isFinite(shadow.opacity) || shadow.opacity <= 0) {
    return "none";
  }
  const color = applyColorOpacity(shadow.color, shadow.opacity);
  return `${shadow.offsetX}px ${shadow.offsetY}px ${shadow.blurRadius}px ${shadow.spreadRadius}px ${color}`;
}

/**
 * Creates a framework-independent theme manager supporting light, dark, and custom themes.
 */
export function createThemeManager(
  options: ThemeManagerOptions = {}
): ThemeManager {
  if (!isPlainObject(options)) {
    throw new TypeError("Theme manager options must be a plain object");
  }

  const validatedCustomThemes: ThemeDefinition[] = [];
  if (options.themes !== undefined) {
    if (!Array.isArray(options.themes)) {
      throw new TypeError("Theme manager options.themes must be an array");
    }
    for (const theme of options.themes) {
      validatedCustomThemes.push(assertValidThemeDefinition(theme));
    }
  }

  const initialName =
    options.initialTheme !== undefined
      ? assertValidThemeName(options.initialTheme)
      : lightTheme.name;

  const registry = new Map<string, ThemeDefinition>();
  registry.set(lightTheme.name, deepClone(lightTheme));
  registry.set(darkTheme.name, deepClone(darkTheme));

  for (const theme of validatedCustomThemes) {
    registry.set(theme.name, theme);
  }

  const initial = registry.get(initialName);
  if (!initial) {
    throw new Error(`Unknown initial theme: "${initialName}"`);
  }

  let activeTheme = deepClone(initial);
  const listeners = new Set<ThemeListener>();

  const notify = (next: ThemeDefinition, prev: ThemeDefinition): void => {
    for (const listener of Array.from(listeners)) {
      if (listeners.has(listener)) {
        listener(deepClone(next), deepClone(prev));
      }
    }
  };

  const set = (nameOrTheme: string | ThemeDefinition): ThemeDefinition => {
    const prev = activeTheme;
    let target: ThemeDefinition;

    if (typeof nameOrTheme === "string") {
      const normalizedName = assertValidThemeName(nameOrTheme);
      const found = registry.get(normalizedName);
      if (!found) {
        throw new Error(`Theme "${normalizedName}" is not registered`);
      }
      target = deepClone(found);
    } else {
      target = assertValidThemeDefinition(nameOrTheme);
      registry.set(target.name, deepClone(target));
    }

    activeTheme = target;
    if (!areThemesEqual(target, prev)) {
      notify(target, prev);
    }
    return deepClone(activeTheme);
  };

  const getThemeValue = <T = unknown>(path: string): T | undefined => {
    const value = getPath<T>(
      activeTheme.tokens as unknown as Record<string, unknown>,
      path
    );
    return value === undefined ? undefined : deepClone(value);
  };

  const setThemeValue = (path: string, value: unknown): ThemeDefinition => {
    if (typeof path !== "string" || path.trim().length === 0) {
      throw new Error("Token path must be a non-empty string");
    }
    if (value === undefined) {
      throw new TypeError("Token value must not be undefined");
    }

    const segments = path.split(".");
    for (const segment of segments) {
      if (segment.length === 0 || segment !== segment.trim()) {
        throw new Error(`Invalid token path "${path}"`);
      }
      if (UNSAFE_THEME_KEYS.has(segment)) {
        throw new Error(`Unsafe token key "${segment}" is not allowed`);
      }
    }

    const rootGroup = segments[0]!;
    if (!ROOT_TOKEN_GROUPS.has(rootGroup)) {
      throw new Error(`Unknown theme token group "${rootGroup}"`);
    }

    assertNoUnsafeKeys(value);

    const candidateTokens = deepClone(activeTheme.tokens) as unknown as Record<
      string,
      unknown
    >;
    let cursor: Record<string, unknown> = candidateTokens;

    for (let i = 0; i < segments.length - 1; i++) {
      const segment = segments[i]!;
      const nextVal = cursor[segment];
      if (!isPlainObject(nextVal)) {
        throw new Error(
          `Cannot traverse non-object token at "${segments.slice(0, i + 1).join(".")}"`
        );
      }
      cursor = nextVal;
    }

    const leafKey = segments[segments.length - 1]!;
    cursor[leafKey] = deepClone(value);
    validateThemeTokens(candidateTokens);

    const prev = activeTheme;
    const nextTheme: ThemeDefinition = {
      ...deepClone(activeTheme),
      tokens: candidateTokens as unknown as ThemeTokens
    };
    activeTheme = nextTheme;
    registry.set(nextTheme.name, deepClone(nextTheme));
    notify(nextTheme, prev);
    return deepClone(activeTheme);
  };

  const updateTheme = (patch: DeepPartial<ThemeTokens>): ThemeDefinition => {
    if (!isPlainObject(patch)) {
      throw new TypeError("Theme token patch must be a plain object");
    }
    assertNoUnsafeKeys(patch);

    for (const key of Object.keys(patch)) {
      if (!ROOT_TOKEN_GROUPS.has(key)) {
        throw new Error(`Unknown theme token group "${key}"`);
      }
    }

    const candidateTokens = deepMerge(
      activeTheme.tokens as unknown as Record<string, unknown>,
      patch as Record<string, unknown>
    );
    validateThemeTokens(candidateTokens);

    const prev = activeTheme;
    const nextTheme: ThemeDefinition = {
      ...deepClone(activeTheme),
      tokens: candidateTokens as unknown as ThemeTokens
    };
    activeTheme = nextTheme;
    registry.set(nextTheme.name, deepClone(nextTheme));
    notify(nextTheme, prev);
    return deepClone(activeTheme);
  };

  return {
    get(): ThemeDefinition {
      return deepClone(activeTheme);
    },

    getName(): string {
      return activeTheme.name;
    },

    set,

    toggle(): ThemeDefinition {
      const nextName = activeTheme.mode === "dark" ? "light" : "dark";
      if (!registry.has(nextName)) {
        throw new Error(`Cannot toggle: "${nextName}" theme is not registered`);
      }
      return set(nextName);
    },

    register(theme: ThemeDefinition): void {
      const validated = assertValidThemeDefinition(theme);
      registry.set(validated.name, validated);
      if (
        validated.name === activeTheme.name &&
        !areThemesEqual(validated, activeTheme)
      ) {
        const prev = activeTheme;
        activeTheme = deepClone(validated);
        notify(activeTheme, prev);
      }
    },

    unregister(name: string): boolean {
      const normalizedName = assertValidThemeName(name);
      if (activeTheme.name === normalizedName) {
        throw new Error(
          `Cannot unregister the currently active theme "${normalizedName}"`
        );
      }
      return registry.delete(normalizedName);
    },

    has(name: string): boolean {
      return typeof name === "string" ? registry.has(name.trim()) : false;
    },

    list(): string[] {
      return Array.from(registry.keys());
    },

    getTheme(name: string): ThemeDefinition | undefined {
      if (typeof name !== "string") {
        return undefined;
      }
      const found = registry.get(name.trim());
      return found ? deepClone(found) : undefined;
    },

    getThemeValue,
    setThemeValue,
    updateTheme,

    /** @deprecated Use `getThemeValue()` instead. */
    getToken<T = unknown>(path: string): T | undefined {
      return getThemeValue<T>(path);
    },

    /** @deprecated Use `setThemeValue()` instead. */
    setToken(path: string, value: unknown): ThemeDefinition {
      return setThemeValue(path, value);
    },

    /** @deprecated Use `updateTheme()` instead. */
    updateTokens(patch: DeepPartial<ThemeTokens>): ThemeDefinition {
      return updateTheme(patch);
    },

    subscribe(listener: ThemeListener): () => void {
      if (typeof listener !== "function") {
        throw new TypeError("Theme listener must be a function");
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }
  };
}
