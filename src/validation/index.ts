import { isPlainObject } from "../utils/index.js";
import {
  custom,
  email,
  isValidEmail,
  max,
  maxLength,
  min,
  minLength,
  numberRule,
  oneOf,
  pattern,
  required,
  stringRule
} from "./rules.js";
import type {
  SchemaValidationResult,
  ValidationContext,
  ValidationError,
  ValidationResult,
  ValidationRule,
  ValidationSchema
} from "./types.js";

export * from "./types.js";
export * from "./rules.js";

export const validators = {
  required,
  email,
  string: stringRule,
  number: numberRule,
  minLength,
  maxLength,
  min,
  max,
  pattern,
  oneOf,
  custom
};

function normalizeValidationError(
  raw: unknown,
  context?: ValidationContext
): ValidationError | null {
  if (raw === null || raw === undefined) {
    return null;
  }

  if (typeof raw === "string") {
    const message = raw.trim().length > 0 ? raw : "Validation failed";
    return context?.field !== undefined
      ? { code: "CUSTOM", message, field: context.field }
      : { code: "CUSTOM", message };
  }

  if (typeof raw === "object") {
    const candidate = raw as Record<string, unknown>;
    const code =
      typeof candidate.code === "string" && candidate.code.trim().length > 0
        ? candidate.code
        : "CUSTOM";
    const message =
      typeof candidate.message === "string" &&
      candidate.message.trim().length > 0
        ? candidate.message
        : "Validation failed";
    const field =
      typeof candidate.field === "string"
        ? candidate.field
        : context?.field;
    return field !== undefined
      ? { code, message, field }
      : { code, message };
  }

  return context?.field !== undefined
    ? { code: "CUSTOM", message: "Validation failed", field: context.field }
    : { code: "CUSTOM", message: "Validation failed" };
}

/**
 * Validates a single value against an ordered list of validation rules.
 */
export function validateValue<T = unknown>(
  value: T,
  rules: ReadonlyArray<ValidationRule<T> | ValidationRule<unknown>>,
  context?: ValidationContext
): ValidationResult {
  if (!Array.isArray(rules as unknown)) {
    throw new TypeError("rules must be an array");
  }
  if (context !== undefined && !isPlainObject(context as unknown)) {
    throw new TypeError("context must be a plain object");
  }

  const errors: ValidationError[] = [];

  for (const rule of rules) {
    if (typeof rule !== "function") {
      throw new TypeError("Each validation rule must be a function");
    }
    const rawError = (rule as ValidationRule<T>)(value, context);
    const error = normalizeValidationError(rawError, context);
    if (error !== null) {
      errors.push(error);
    }
  }

  const messages = errors.map((err) => err.message);
  return {
    valid: errors.length === 0,
    errors,
    messages,
    firstError: messages[0]
  };
}

/**
 * Validates an object against a field-level validation schema.
 */
export function validateSchema<TData extends object>(
  data: TData,
  schema: ValidationSchema<TData>
): SchemaValidationResult<TData> {
  if (!isPlainObject(data as unknown)) {
    throw new TypeError("data must be a plain object");
  }
  if (!isPlainObject(schema as unknown)) {
    throw new TypeError("schema must be a plain object");
  }

  const errors: Partial<Record<keyof TData, ValidationError[]>> = {};
  const firstErrors: Partial<Record<keyof TData, string>> = {};
  let valid = true;

  for (const field of Object.keys(schema) as Array<keyof TData>) {
    const rules = schema[field];
    if (rules === undefined) {
      continue;
    }
    if (!Array.isArray(rules as unknown)) {
      throw new TypeError(`Schema rules for field "${String(field)}" must be an array`);
    }
    if (rules.length === 0) {
      continue;
    }

    const fieldName = String(field);
    const fieldValue = Object.prototype.hasOwnProperty.call(data, field)
      ? data[field]
      : undefined;

    const result = validateValue(fieldValue as TData[keyof TData], rules, {
      field: fieldName,
      data: data as Record<string, unknown>
    });

    if (!result.valid) {
      valid = false;
      Object.defineProperty(errors, field, {
        value: result.errors,
        enumerable: true,
        writable: true,
        configurable: true
      });
      if (result.firstError !== undefined) {
        Object.defineProperty(firstErrors, field, {
          value: result.firstError,
          enumerable: true,
          writable: true,
          configurable: true
        });
      }
    }
  }

  return {
    valid,
    errors,
    firstErrors
  };
}

export { isValidEmail };
