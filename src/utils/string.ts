/**
 * String manipulation helpers.
 */

function assertString(value: unknown, label = "value"): asserts value is string {
  if (typeof value !== "string") {
    throw new TypeError(`${label} must be a string`);
  }
}

export function capitalize(value: string): string {
  assertString(value);
  if (value.length === 0) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function splitWords(value: string): string[] {
  assertString(value);
  return value
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

export function camelCase(value: string): string {
  const words = splitWords(value);
  if (words.length === 0) {
    return "";
  }
  return words
    .map((word, index) =>
      index === 0
        ? word.toLowerCase()
        : capitalize(word.toLowerCase())
    )
    .join("");
}

export function kebabCase(value: string): string {
  return splitWords(value)
    .map((word) => word.toLowerCase())
    .join("-");
}

export function snakeCase(value: string): string {
  return splitWords(value)
    .map((word) => word.toLowerCase())
    .join("_");
}

export function truncate(
  value: string,
  maxLength: number,
  suffix = "..."
): string {
  assertString(value);
  assertString(suffix, "suffix");
  if (!Number.isInteger(maxLength) || maxLength < 0) {
    throw new RangeError("maxLength must be a non-negative integer");
  }
  if (value.length <= maxLength) {
    return value;
  }
  if (maxLength <= suffix.length) {
    return suffix.slice(0, maxLength);
  }
  return value.slice(0, maxLength - suffix.length) + suffix;
}

export function slugify(value: string): string {
  assertString(value);
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isBlank(value: string): boolean {
  assertString(value);
  return value.trim().length === 0;
}
