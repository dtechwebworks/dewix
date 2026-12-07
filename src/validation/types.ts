export interface ValidationError {
  code: string;
  message: string;
  field?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  messages: string[];
  firstError?: string;
}

export interface SchemaValidationResult<TData extends object = Record<string, unknown>> {
  valid: boolean;
  errors: Partial<Record<keyof TData, ValidationError[]>>;
  firstErrors: Partial<Record<keyof TData, string>>;
}

export interface ValidationContext {
  field?: string;
  data?: Record<string, unknown>;
}

export type ValidationRule<T = unknown> = (
  value: T,
  context?: ValidationContext
) => ValidationError | null;

export type ValidationSchema<TData extends object> = {
  [K in keyof TData]?: ReadonlyArray<
    ValidationRule<TData[K]> | ValidationRule<unknown>
  >;
};
