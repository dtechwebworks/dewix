import { deepClone, isFiniteNumber, isPlainObject } from "../utils/index.js";
import type { ThemeDefinition, ThemeMode, ThemeTokens } from "./types.js";

export const UNSAFE_THEME_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype"
]);

export const ROOT_TOKEN_GROUPS = new Set([
  "colors",
  "typography",
  "spacing",
  "borders",
  "shadows"
]);

export function assertValidThemeName(name: unknown): string {
  if (typeof name !== "string") {
    throw new TypeError("Theme requires a non-empty string name");
  }
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    throw new Error("Theme requires a non-empty string name");
  }
  if (UNSAFE_THEME_KEYS.has(trimmed)) {
    throw new Error(`Unsafe theme name "${trimmed}" is not allowed`);
  }
  return trimmed;
}

export function assertValidMode(mode: unknown): asserts mode is ThemeMode {
  if (mode !== "light" && mode !== "dark") {
    throw new Error(
      `Invalid theme mode "${String(mode)}". Expected "light" or "dark".`
    );
  }
}

export function assertNoUnsafeKeys(
  value: unknown,
  seen = new WeakSet<object>()
): void {
  if (!isPlainObject(value)) {
    return;
  }
  if (seen.has(value)) {
    return;
  }
  seen.add(value);
  for (const key of Object.keys(value)) {
    if (UNSAFE_THEME_KEYS.has(key)) {
      throw new Error(`Unsafe token key "${key}" is not allowed`);
    }
    assertNoUnsafeKeys(value[key], seen);
  }
}

function assertRecordOf(
  obj: unknown,
  predicate: (val: unknown) => boolean,
  groupName: string,
  expectedType: string
): void {
  if (!isPlainObject(obj)) {
    throw new TypeError(`Theme token group "${groupName}" must be a plain object`);
  }
  for (const [key, val] of Object.entries(obj)) {
    if (UNSAFE_THEME_KEYS.has(key)) {
      throw new Error(`Unsafe token key "${key}" is not allowed`);
    }
    if (!predicate(val)) {
      throw new TypeError(
        `Theme token "${groupName}.${key}" must be ${expectedType}`
      );
    }
  }
}

function assertValidShadowToken(shadow: unknown, key: string): void {
  if (!isPlainObject(shadow)) {
    throw new TypeError(`Theme token "shadows.${key}" must be a plain object`);
  }
  for (const shadowKey of Object.keys(shadow)) {
    if (UNSAFE_THEME_KEYS.has(shadowKey)) {
      throw new Error(`Unsafe token key "${shadowKey}" is not allowed`);
    }
  }
  const numericFields = [
    "offsetX",
    "offsetY",
    "blurRadius",
    "spreadRadius",
    "opacity",
    "elevation"
  ] as const;
  for (const field of numericFields) {
    if (!isFiniteNumber(shadow[field])) {
      throw new TypeError(
        `Theme token "shadows.${key}.${field}" must be a finite number`
      );
    }
  }
  if (typeof shadow.color !== "string") {
    throw new TypeError(`Theme token "shadows.${key}.color" must be a string`);
  }
}

export function validateThemeTokens(
  tokens: unknown
): asserts tokens is ThemeTokens {
  if (!isPlainObject(tokens)) {
    throw new TypeError("Theme tokens must be a plain object");
  }

  assertNoUnsafeKeys(tokens);

  for (const key of Object.keys(tokens)) {
    if (!ROOT_TOKEN_GROUPS.has(key)) {
      throw new Error(`Unknown theme token group "${key}"`);
    }
  }

  assertRecordOf(
    tokens.colors,
    (v) => typeof v === "string",
    "colors",
    "a string"
  );
  assertRecordOf(
    tokens.spacing,
    isFiniteNumber,
    "spacing",
    "a finite number"
  );

  if (!isPlainObject(tokens.typography)) {
    throw new TypeError('Theme token group "typography" must be a plain object');
  }
  const allowedTypographyKeys = new Set([
    "fontFamily",
    "fontSize",
    "fontWeight",
    "lineHeight"
  ]);
  for (const key of Object.keys(tokens.typography)) {
    if (!allowedTypographyKeys.has(key)) {
      throw new Error(`Unknown typography token group "${key}"`);
    }
  }
  assertRecordOf(
    tokens.typography.fontFamily,
    (v) => typeof v === "string",
    "typography.fontFamily",
    "a string"
  );
  assertRecordOf(
    tokens.typography.fontSize,
    isFiniteNumber,
    "typography.fontSize",
    "a finite number"
  );
  assertRecordOf(
    tokens.typography.fontWeight,
    isFiniteNumber,
    "typography.fontWeight",
    "a finite number"
  );
  assertRecordOf(
    tokens.typography.lineHeight,
    isFiniteNumber,
    "typography.lineHeight",
    "a finite number"
  );

  if (!isPlainObject(tokens.borders)) {
    throw new TypeError('Theme token group "borders" must be a plain object');
  }
  const allowedBorderKeys = new Set(["radius", "width"]);
  for (const key of Object.keys(tokens.borders)) {
    if (!allowedBorderKeys.has(key)) {
      throw new Error(`Unknown border token group "${key}"`);
    }
  }
  assertRecordOf(
    tokens.borders.radius,
    isFiniteNumber,
    "borders.radius",
    "a finite number"
  );
  assertRecordOf(
    tokens.borders.width,
    isFiniteNumber,
    "borders.width",
    "a finite number"
  );

  if (!isPlainObject(tokens.shadows)) {
    throw new TypeError('Theme token group "shadows" must be a plain object');
  }
  for (const [key, val] of Object.entries(tokens.shadows)) {
    if (UNSAFE_THEME_KEYS.has(key)) {
      throw new Error(`Unsafe token key "${key}" is not allowed`);
    }
    assertValidShadowToken(val, key);
  }
}

export function assertValidThemeDefinition(theme: unknown): ThemeDefinition {
  if (!isPlainObject(theme)) {
    throw new TypeError("Theme definition must be a plain object");
  }
  const name = assertValidThemeName(theme.name);
  assertValidMode(theme.mode);
  validateThemeTokens(theme.tokens);

  return {
    name,
    mode: theme.mode,
    tokens: deepClone(theme.tokens)
  };
}

function areThemeValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((item, index) => areThemeValuesEqual(item, b[index]));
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
      areThemeValuesEqual(a[key], b[key])
  );
}

export function areThemesEqual(
  a: ThemeDefinition,
  b: ThemeDefinition
): boolean {
  return (
    a.name === b.name &&
    a.mode === b.mode &&
    areThemeValuesEqual(a.tokens, b.tokens)
  );
}
