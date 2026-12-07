/**
 * String manipulation helpers.
 */

export function capitalize(value: string): string {
  if (value.length === 0) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function splitWords(value: string): string[] {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-\s]+/g, " ")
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
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isBlank(value: string): boolean {
  return value.trim().length === 0;
}
