import {
  isBlank,
  isFiniteNumber,
  isNil,
  isPlainObject,
  isString
} from "../utils/index.js";
import type { ValidationContext, ValidationError, ValidationRule } from "./types.js";

const LOCAL_ATOM = "[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+";
const EMAIL_REGEX = new RegExp(
  `^${LOCAL_ATOM}(?:\\.${LOCAL_ATOM})*@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$`
);

const MAX_EMAIL_LENGTH = 254;
const MAX_EMAIL_LOCAL_LENGTH = 64;

function isRequiredEmpty(value: unknown): boolean {
  if (isNil(value)) {
    return true;
  }
  if (typeof value === "string") {
    return isBlank(value);
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return false;
}

function isOptionalEmpty(value: unknown): boolean {
  return isNil(value) || value === "";
}

function makeError(
  code: string,
  message: string,
  context?: ValidationContext
): ValidationError {
  return context?.field !== undefined
    ? { code, message, field: context.field }
    : { code, message };
}

export function isValidEmail(value: unknown): boolean {
  if (typeof value !== "string") {
    return false;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_EMAIL_LENGTH) {
    return false;
  }
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0 || atIndex > MAX_EMAIL_LOCAL_LENGTH) {
    return false;
  }
  return EMAIL_REGEX.test(trimmed);
}

export function required(message = "This field is required"): ValidationRule {
  if (typeof message !== "string") {
    throw new TypeError("message must be a string");
  }
  return (value, context) => {
    if (isRequiredEmpty(value)) {
      return makeError("REQUIRED", message, context);
    }
    return null;
  };
}

export function email(
  message = "Please enter a valid email address"
): ValidationRule {
  if (typeof message !== "string") {
    throw new TypeError("message must be a string");
  }
  return (value, context) => {
    if (isOptionalEmpty(value)) {
      return null;
    }
    if (!isValidEmail(value)) {
      return makeError("EMAIL", message, context);
    }
    return null;
  };
}

export interface StringRuleOptions {
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
  trim?: boolean;
  message?: string;
}

function assertValidLengthBound(
  name: "minLength" | "maxLength",
  value: number | undefined
): void {
  if (value === undefined) {
    return;
  }
  if (typeof value !== "number") {
    throw new TypeError(`${name} must be a non-negative finite number`);
  }
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative finite number`);
  }
}

export function stringRule(options: StringRuleOptions = {}): ValidationRule {
  if (!isPlainObject(options as unknown)) {
    throw new TypeError("stringRule options must be a plain object");
  }
  assertValidLengthBound("minLength", options.minLength);
  assertValidLengthBound("maxLength", options.maxLength);
  if (
    options.minLength !== undefined &&
    options.maxLength !== undefined &&
    options.minLength > options.maxLength
  ) {
    throw new RangeError("minLength must be less than or equal to maxLength");
  }
  if (options.pattern !== undefined && !(options.pattern instanceof RegExp)) {
    throw new TypeError("pattern must be a RegExp");
  }
  if (options.trim !== undefined && typeof options.trim !== "boolean") {
    throw new TypeError("trim must be a boolean");
  }
  if (options.message !== undefined && typeof options.message !== "string") {
    throw new TypeError("message must be a string");
  }

  const {
    minLength: minLen,
    maxLength: maxLen,
    pattern: patternRegex,
    trim: shouldTrim = false,
    message: customMessage
  } = options;

  return (value, context) => {
    if (isNil(value)) {
      return null;
    }
    if (!isString(value)) {
      return makeError(
        "STRING_TYPE",
        customMessage ?? "Value must be a string",
        context
      );
    }

    const candidate = shouldTrim ? value.trim() : value;
    if (candidate.length === 0 && minLen === undefined) {
      return null;
    }

    if (minLen !== undefined && candidate.length < minLen) {
      return makeError(
        "MIN_LENGTH",
        customMessage ?? `Must be at least ${minLen} character(s)`,
        context
      );
    }

    if (maxLen !== undefined && candidate.length > maxLen) {
      return makeError(
        "MAX_LENGTH",
        customMessage ?? `Must be at most ${maxLen} character(s)`,
        context
      );
    }

    if (patternRegex) {
      const matcher =
        patternRegex.global || patternRegex.sticky
          ? new RegExp(patternRegex.source, patternRegex.flags)
          : patternRegex;
      if (!matcher.test(candidate)) {
        return makeError(
          "PATTERN",
          customMessage ?? "Value does not match the required format",
          context
        );
      }
    }

    return null;
  };
}

export interface NumberRuleOptions {
  min?: number;
  max?: number;
  integer?: boolean;
  message?: string;
}

function assertValidNumericBound(
  name: "min" | "max",
  value: number | undefined
): void {
  if (value === undefined) {
    return;
  }
  if (typeof value !== "number") {
    throw new TypeError(`${name} must be a finite number`);
  }
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
}

export function numberRule(options: NumberRuleOptions = {}): ValidationRule {
  if (!isPlainObject(options as unknown)) {
    throw new TypeError("numberRule options must be a plain object");
  }
  assertValidNumericBound("min", options.min);
  assertValidNumericBound("max", options.max);
  if (
    options.min !== undefined &&
    options.max !== undefined &&
    options.min > options.max
  ) {
    throw new RangeError("min must be less than or equal to max");
  }
  if (options.integer !== undefined && typeof options.integer !== "boolean") {
    throw new TypeError("integer must be a boolean");
  }
  if (options.message !== undefined && typeof options.message !== "string") {
    throw new TypeError("message must be a string");
  }

  const {
    min: minVal,
    max: maxVal,
    integer: requireInteger = false,
    message: customMessage
  } = options;

  return (value, context) => {
    if (isOptionalEmpty(value)) {
      return null;
    }
    if (!isFiniteNumber(value)) {
      return makeError(
        "NUMBER_TYPE",
        customMessage ?? "Value must be a valid finite number",
        context
      );
    }

    if (requireInteger && !Number.isInteger(value)) {
      return makeError(
        "INTEGER",
        customMessage ?? "Value must be an integer",
        context
      );
    }

    if (minVal !== undefined && value < minVal) {
      return makeError(
        "MIN_VALUE",
        customMessage ?? `Value must be at least ${minVal}`,
        context
      );
    }

    if (maxVal !== undefined && value > maxVal) {
      return makeError(
        "MAX_VALUE",
        customMessage ?? `Value must be at most ${maxVal}`,
        context
      );
    }

    return null;
  };
}

export function minLength(length: number, message?: string): ValidationRule {
  return stringRule({ minLength: length, message });
}

export function maxLength(length: number, message?: string): ValidationRule {
  return stringRule({ maxLength: length, message });
}

export function pattern(regex: RegExp, message?: string): ValidationRule {
  if (!(regex instanceof RegExp)) {
    throw new TypeError("pattern must be a RegExp");
  }
  return stringRule({ pattern: regex, message });
}

export function min(minValue: number, message?: string): ValidationRule {
  return numberRule({ min: minValue, message });
}

export function max(maxValue: number, message?: string): ValidationRule {
  return numberRule({ max: maxValue, message });
}

function formatAllowedValue(value: unknown): string {
  try {
    return String(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}

export function oneOf<T = unknown>(
  allowed: readonly T[],
  message?: string
): ValidationRule {
  if (!Array.isArray(allowed as unknown)) {
    throw new TypeError("allowed must be an array");
  }
  if (message !== undefined && typeof message !== "string") {
    throw new TypeError("message must be a string");
  }

  const allowedSnapshot = allowed.slice();

  return (value, context) => {
    if (isOptionalEmpty(value)) {
      return null;
    }
    if (!allowedSnapshot.includes(value as T)) {
      return makeError(
        "ONE_OF",
        message ??
          `Value must be one of: ${allowedSnapshot.map(formatAllowedValue).join(", ")}`,
        context
      );
    }
    return null;
  };
}

export function custom<T = unknown>(
  predicate: (value: T, context?: ValidationContext) => boolean,
  message = "Validation failed",
  code = "CUSTOM"
): ValidationRule<T> {
  if (typeof predicate !== "function") {
    throw new TypeError("predicate must be a function");
  }
  if (typeof message !== "string") {
    throw new TypeError("message must be a string");
  }
  if (typeof code !== "string" || code.trim().length === 0) {
    throw new TypeError("code must be a non-empty string");
  }

  return (value, context) => {
    if (!predicate(value, context)) {
      return makeError(code, message, context);
    }
    return null;
  };
}
