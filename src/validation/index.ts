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

/**
 * Validates a single value against an ordered list of validation rules.
 */
export function validateValue<T = unknown>(
  value: T,
  rules: ReadonlyArray<ValidationRule<T> | ValidationRule<unknown>>,
  context?: ValidationContext
): ValidationResult {
  const errors: ValidationError[] = [];

  for (const rule of rules) {
    const error = (rule as ValidationRule<T>)(value, context);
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
  const errors: Partial<Record<keyof TData, ValidationError[]>> = {};
  const firstErrors: Partial<Record<keyof TData, string>> = {};
  let valid = true;

  for (const field of Object.keys(schema) as Array<keyof TData>) {
    const rules = schema[field];
    if (!rules || rules.length === 0) {
      continue;
    }

    const result = validateValue(data[field], rules, {
      field: String(field),
      data: data as Record<string, unknown>
    });

    if (!result.valid) {
      valid = false;
      errors[field] = result.errors;
      if (result.firstError !== undefined) {
        firstErrors[field] = result.firstError;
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
