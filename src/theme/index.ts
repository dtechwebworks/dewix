import { deepClone, deepMerge, getPath, isPlainObject } from "../utils/index.js";
import { darkTheme, lightTheme } from "./presets.js";
import type {
  ShadowToken,
  ThemeDefinition,
  ThemeInput,
  ThemeListener,
  ThemeManager,
  ThemeManagerOptions,
  ThemeMode,
  ThemeOverrides
} from "./types.js";

export * from "./types.js";
export { lightTheme, darkTheme } from "./presets.js";

function isThemeDefinition(value: unknown): value is ThemeDefinition {
  return (
    isPlainObject(value) &&
    typeof value.name === "string" &&
    (value.mode === "light" || value.mode === "dark") &&
    isPlainObject(value.tokens) &&
    isPlainObject((value.tokens as Record<string, unknown>).colors)
  );
}

function getPresetTheme(mode: ThemeMode): ThemeDefinition {
  return mode === "dark" ? darkTheme : lightTheme;
}

function assertValidMode(mode: unknown): asserts mode is ThemeMode {
  if (mode !== "light" && mode !== "dark") {
    throw new Error(
      `Invalid theme mode "${String(mode)}". Expected "light" or "dark".`
    );
  }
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
    const trimmedName = input.trim();
    if (trimmedName.length === 0) {
      throw new Error("Theme name must be a non-empty string");
    }

    const isBuiltInPreset = trimmedName === "light" || trimmedName === "dark";

    if (secondArg === undefined) {
      if (!isBuiltInPreset) {
        throw new Error(
          `Unknown built-in theme "${trimmedName}". Pass "light", "dark", or a theme configuration object.`
        );
      }
      return deepClone(getPresetTheme(trimmedName));
    }

    if (isThemeDefinition(secondArg)) {
      return {
        name: trimmedName,
        mode: secondArg.mode,
        tokens: deepClone(secondArg.tokens)
      };
    }

    if (!isPlainObject(secondArg)) {
      throw new TypeError("Theme configuration overrides must be a plain object");
    }

    if (secondArg.mode !== undefined) {
      assertValidMode(secondArg.mode);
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

    const resolvedName =
      typeof secondArg.name === "string" && secondArg.name.trim().length > 0
        ? secondArg.name.trim()
        : trimmedName;

    return {
      name: resolvedName,
      mode: resolvedMode,
      tokens: mergedTokens as unknown as ThemeDefinition["tokens"]
    };
  }

  if (!isPlainObject(input)) {
    throw new TypeError(
      'Theme input must be "light", "dark", or a theme configuration object'
    );
  }

  if (typeof input.name !== "string" || input.name.trim().length === 0) {
    throw new Error("Theme configuration requires a non-empty string name");
  }

  if (input.mode !== undefined) {
    assertValidMode(input.mode);
  }

  const baseTheme = isThemeDefinition(secondArg) ? secondArg : undefined;
  const resolvedMode: ThemeMode = input.mode ?? baseTheme?.mode ?? "light";
  const base = baseTheme ?? getPresetTheme(resolvedMode);

  const mergedTokens = input.tokens
    ? deepMerge(
        base.tokens as unknown as Record<string, unknown>,
        input.tokens as unknown as Record<string, unknown>
      )
    : deepClone(base.tokens);

  return {
    name: input.name.trim(),
    mode: resolvedMode,
    tokens: mergedTokens as unknown as ThemeDefinition["tokens"]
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
  const registry = new Map<string, ThemeDefinition>();
  registry.set(lightTheme.name, deepClone(lightTheme));
  registry.set(darkTheme.name, deepClone(darkTheme));

  if (options.themes) {
    for (const theme of options.themes) {
      if (!theme || typeof theme.name !== "string" || theme.name.trim().length === 0) {
        throw new Error("Theme name must be a non-empty string");
      }
      registry.set(theme.name, deepClone(theme));
    }
  }

  const initialName = options.initialTheme ?? lightTheme.name;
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
      const found = registry.get(nameOrTheme);
      if (!found) {
        throw new Error(`Theme "${nameOrTheme}" is not registered`);
      }
      target = deepClone(found);
    } else {
      if (!isThemeDefinition(nameOrTheme) || nameOrTheme.name.trim().length === 0) {
        throw new Error("Theme definition requires a valid non-empty name, mode, and tokens");
      }
      target = deepClone(nameOrTheme);
      registry.set(target.name, deepClone(target));
    }

    activeTheme = target;
    notify(target, prev);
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
      if (!theme || typeof theme.name !== "string" || theme.name.trim().length === 0) {
        throw new Error("Theme name must be a non-empty string");
      }
      registry.set(theme.name, deepClone(theme));
    },

    unregister(name: string): boolean {
      if (activeTheme.name === name) {
        throw new Error(`Cannot unregister the currently active theme "${name}"`);
      }
      return registry.delete(name);
    },

    has(name: string): boolean {
      return registry.has(name);
    },

    list(): string[] {
      return Array.from(registry.keys());
    },

    getTheme(name: string): ThemeDefinition | undefined {
      const found = registry.get(name);
      return found ? deepClone(found) : undefined;
    },

    getToken<T = unknown>(path: string): T | undefined {
      return getPath<T>(
        activeTheme.tokens as unknown as Record<string, unknown>,
        path
      );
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
