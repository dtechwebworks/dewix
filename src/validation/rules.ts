import { isBlank, isFiniteNumber, isNil, isString } from "../utils/index.js";
import type { ValidationContext, ValidationError, ValidationRule } from "./types.js";

const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

function isEmptyInput(value: unknown): boolean {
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

function makeError(
  code: string,
  message: string,
  context?: ValidationContext
): ValidationError {
  return context?.field ? { code, message, field: context.field } : { code, message };
}

export function isValidEmail(value: unknown): boolean {
  return typeof value === "string" && EMAIL_REGEX.test(value.trim());
}

export function required(message = "This field is required"): ValidationRule {
  return (value, context) => {
    if (isEmptyInput(value)) {
      return makeError("REQUIRED", message, context);
    }
    return null;
  };
}

export function email(
  message = "Please enter a valid email address"
): ValidationRule {
  return (value, context) => {
    if (isEmptyInput(value)) {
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
  if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
    throw new RangeError(`${name} must be a non-negative finite number`);
  }
}

export function stringRule(options: StringRuleOptions = {}): ValidationRule {
  assertValidLengthBound("minLength", options.minLength);
  assertValidLengthBound("maxLength", options.maxLength);

  return (value, context) => {
    if (isNil(value)) {
      return null;
    }
    if (!isString(value)) {
      return makeError(
        "STRING_TYPE",
        options.message ?? "Value must be a string",
        context
      );
    }

    const candidate = options.trim ? value.trim() : value;
    if (candidate.length === 0 && options.minLength === undefined) {
      return null;
    }

    if (
      options.minLength !== undefined &&
      candidate.length < options.minLength
    ) {
      return makeError(
        "MIN_LENGTH",
        options.message ??
          `Must be at least ${options.minLength} character(s)`,
        context
      );
    }

    if (
      options.maxLength !== undefined &&
      candidate.length > options.maxLength
    ) {
      return makeError(
        "MAX_LENGTH",
        options.message ??
          `Must be at most ${options.maxLength} character(s)`,
        context
      );
    }

    if (options.pattern && !options.pattern.test(candidate)) {
      return makeError(
        "PATTERN",
        options.message ?? "Value does not match the required format",
        context
      );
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

export function numberRule(options: NumberRuleOptions = {}): ValidationRule {
  return (value, context) => {
    if (isNil(value) || value === "") {
      return null;
    }
    if (!isFiniteNumber(value)) {
      return makeError(
        "NUMBER_TYPE",
        options.message ?? "Value must be a valid finite number",
        context
      );
    }

    if (options.integer && !Number.isInteger(value)) {
      return makeError(
        "INTEGER",
        options.message ?? "Value must be an integer",
        context
      );
    }

    if (options.min !== undefined && value < options.min) {
      return makeError(
        "MIN_VALUE",
        options.message ?? `Value must be at least ${options.min}`,
        context
      );
    }

    if (options.max !== undefined && value > options.max) {
      return makeError(
        "MAX_VALUE",
        options.message ?? `Value must be at most ${options.max}`,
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
  return stringRule({ pattern: regex, message });
}

export function min(minValue: number, message?: string): ValidationRule {
  return numberRule({ min: minValue, message });
}

export function max(maxValue: number, message?: string): ValidationRule {
  return numberRule({ max: maxValue, message });
}

export function oneOf<T>(
  allowed: readonly T[],
  message?: string
): ValidationRule {
  return (value, context) => {
    if (isEmptyInput(value)) {
      return null;
    }
    if (!allowed.includes(value as T)) {
      return makeError(
        "ONE_OF",
        message ?? `Value must be one of: ${allowed.join(", ")}`,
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
  return (value, context) => {
    if (!predicate(value, context)) {
      return makeError(code, message, context);
    }
    return null;
  };
}
