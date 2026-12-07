import { describe, expect, it } from "vitest";
import {
  custom,
  email,
  isValidEmail,
  max,
  maxLength,
  minLength,
  numberRule,
  pattern,
  required,
  stringRule,
  validateSchema,
  validateValue,
  validators
} from "../src/validation/index.js";

describe("validation", () => {
  it("validates required, email, string, and number rules consistently", () => {
    expect(isValidEmail("dev@dtechwebworks.com")).toBe(true);
    expect(isValidEmail("invalid-email")).toBe(false);

    const reqFail = validateValue("", [required("Name required")]);
    expect(reqFail.valid).toBe(false);
    expect(reqFail.firstError).toBe("Name required");
    expect(reqFail.errors[0]?.code).toBe("REQUIRED");

    const emailFail = validateValue("bad@", [required(), email()]);
    expect(emailFail.valid).toBe(false);
    expect(emailFail.errors[0]?.code).toBe("EMAIL");

    const optionalEmailOk = validateValue("", [email()]);
    expect(optionalEmailOk.valid).toBe(true);

    const strFail = validateValue("ab", [stringRule({ minLength: 3, maxLength: 10 })]);
    expect(strFail.valid).toBe(false);
    expect(strFail.errors[0]?.code).toBe("MIN_LENGTH");

    const numFail = validateValue(10.5, [
      numberRule({ integer: true }),
      validators.min(1),
      validators.max(10)
    ]);
    expect(numFail.valid).toBe(false);
    expect(numFail.errors.map((e) => e.code)).toEqual(["INTEGER", "MAX_VALUE"]);
  });

  it("validates object schemas and custom rules with context", () => {
    interface SignupForm {
      email: string;
      age: number;
      password: string;
      confirmPassword: string;
      role: string;
    }

    const result = validateSchema<SignupForm>(
      {
        email: "user@example.com",
        age: 15,
        password: "secret",
        confirmPassword: "wrong",
        role: "admin"
      },
      {
        email: [validators.required(), validators.email()],
        age: [validators.required(), validators.number({ min: 18 })],
        password: [validators.required(), validators.minLength(6)],
        confirmPassword: [
          validators.required(),
          custom(
            (val, ctx) => val === ctx?.data?.password,
            "Passwords must match",
            "PASSWORD_MISMATCH"
          )
        ],
        role: [validators.oneOf(["user", "editor"])]
      }
    );

    expect(result.valid).toBe(false);
    expect(result.firstErrors.email).toBeUndefined();
    expect(result.firstErrors.age).toContain("18");
    expect(result.firstErrors.confirmPassword).toBe("Passwords must match");
    expect(result.errors.role?.[0]?.code).toBe("ONE_OF");
  });

  it("validates maxLength, pattern, max, trim, custom context, numberRule empty/whitespace, and rejects negative length bounds", () => {
    expect(() => minLength(-1)).toThrow(RangeError);
    expect(() => maxLength(-5)).toThrow(RangeError);
    expect(() => stringRule({ minLength: -1 })).toThrow(RangeError);
    expect(() => stringRule({ maxLength: Number.NaN })).toThrow(RangeError);

    expect(validateValue("abcd", [maxLength(3)]).errors[0]?.code).toBe("MAX_LENGTH");
    expect(validateValue("abc", [maxLength(3)]).valid).toBe(true);

    expect(
      validateValue("abc-123", [pattern(/^[a-z]+$/, "Letters only")]).errors[0]
    ).toEqual({ code: "PATTERN", message: "Letters only" });
    expect(validateValue("abc", [pattern(/^[a-z]+$/)]).valid).toBe(true);

    expect(validateValue(11, [max(10)]).errors[0]?.code).toBe("MAX_VALUE");
    expect(validateValue(10, [max(10)]).valid).toBe(true);

    // trim: true trims before minLength / pattern checks and treats whitespace-only as optional when minLength is omitted
    expect(
      validateValue("  ab  ", [stringRule({ trim: true, minLength: 3 })]).errors[0]
        ?.code
    ).toBe("MIN_LENGTH");
    expect(
      validateValue("   ", [stringRule({ trim: true, pattern: /^[a-z]+$/ })]).valid
    ).toBe(true);
    expect(
      validateValue("  ok  ", [stringRule({ trim: true, pattern: /^[a-z]+$/ })]).valid
    ).toBe(true);

    // numberRule treats empty string as optional/valid, while whitespace-only fails NUMBER_TYPE
    expect(validateValue("", [numberRule({ min: 1 })]).valid).toBe(true);
    expect(validateValue("   ", [numberRule({ min: 1 })]).errors[0]?.code).toBe(
      "NUMBER_TYPE"
    );

    // validateValue propagates field and data context to custom rules
    const ctxResult = validateValue(
      "dev",
      [
        custom(
          (val, ctx) => val !== ctx?.data?.forbidden && ctx?.field === "username",
          "Reserved username",
          "RESERVED"
        )
      ],
      { field: "username", data: { forbidden: "dev" } }
    );
    expect(ctxResult.valid).toBe(false);
    expect(ctxResult.errors[0]).toEqual({
      code: "RESERVED",
      message: "Reserved username",
      field: "username"
    });
  });
});
