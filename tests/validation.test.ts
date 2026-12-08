import { describe, expect, it } from "vitest";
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

  it("hardens validateSchema against invalid inputs, inherited properties, unsafe keys, and null-prototype objects", () => {
    expect(() =>
      validateSchema(null as unknown as Record<string, unknown>, {})
    ).toThrow(TypeError);
    expect(() =>
      validateSchema([] as unknown as Record<string, unknown>, {})
    ).toThrow(TypeError);
    expect(() =>
      validateSchema({}, null as unknown as Record<string, never>)
    ).toThrow(TypeError);
    expect(() =>
      validateSchema({}, { name: "not-an-array" } as unknown as Record<string, never>)
    ).toThrow(TypeError);

    // Inherited properties such as constructor/toString must not pass required()
    const emptyPayload = {} as Record<string, unknown>;
    const schemaWithProtoNames = {} as Record<
      string,
      Array<ReturnType<typeof required>>
    >;
    Object.defineProperty(schemaWithProtoNames, "__proto__", {
      value: [required("Proto required")],
      enumerable: true,
      configurable: true
    });
    Object.defineProperty(schemaWithProtoNames, "constructor", {
      value: [required("Constructor required")],
      enumerable: true,
      configurable: true
    });
    Object.defineProperty(schemaWithProtoNames, "toString", {
      value: [required("ToString required")],
      enumerable: true,
      configurable: true
    });

    const protoResult = validateSchema(emptyPayload, schemaWithProtoNames);
    expect(protoResult.valid).toBe(false);
    expect(Object.getPrototypeOf(protoResult.errors)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(
      Object.getOwnPropertyDescriptor(protoResult.errors, "__proto__")?.value
    ).toEqual([
      { code: "REQUIRED", message: "Proto required", field: "__proto__" }
    ]);
    expect(
      Object.getOwnPropertyDescriptor(protoResult.firstErrors, "constructor")
        ?.value
    ).toBe("Constructor required");
    expect(
      Object.getOwnPropertyDescriptor(protoResult.firstErrors, "toString")?.value
    ).toBe("ToString required");

    // Null-prototype data and schema objects work cleanly
    const nullData = Object.assign(Object.create(null), { name: "DEWIX" });
    const nullSchema = Object.assign(Object.create(null), {
      name: [required(), minLength(3)]
    });
    expect(validateSchema(nullData, nullSchema).valid).toBe(true);
  });

  it("handles stateful /g and /y regexes in pattern() and stringRule() without mutating lastIndex", () => {
    const globalRegex = /^[a-z]+$/g;
    globalRegex.lastIndex = 2;
    const globalRule = pattern(globalRegex);

    expect(validateValue("abc", [globalRule]).valid).toBe(true);
    expect(validateValue("abc", [globalRule]).valid).toBe(true);
    expect(validateValue("abc", [globalRule]).valid).toBe(true);
    expect(globalRegex.lastIndex).toBe(2);

    const stickyRegex = /abc/y;
    const stickyRule = stringRule({ pattern: stickyRegex });
    expect(validateValue("abcdef", [stickyRule]).valid).toBe(true);
    expect(validateValue("abcdef", [stickyRule]).valid).toBe(true);
    expect(validateValue("xabc", [stickyRule]).valid).toBe(false);
    expect(stickyRegex.lastIndex).toBe(0);
  });

  it("standardizes required() and optional empty-value semantics across rules", () => {
    // required() passes 0, false, {}, and non-empty arrays
    expect(validateValue(0, [required()]).valid).toBe(true);
    expect(validateValue(false, [required()]).valid).toBe(true);
    expect(validateValue({}, [required()]).valid).toBe(true);
    expect(validateValue([0], [required()]).valid).toBe(true);

    // required() fails null, undefined, "", whitespace, and []
    for (const empty of [null, undefined, "", "   \t\n", []]) {
      expect(validateValue(empty, [required()]).errors[0]?.code).toBe("REQUIRED");
    }

    // Optional rules skip null, undefined, and "" (except minLength on "")
    for (const opt of [null, undefined, ""]) {
      expect(validateValue(opt, [email()]).valid).toBe(true);
      expect(validateValue(opt, [numberRule({ min: 1 })]).valid).toBe(true);
      expect(validateValue(opt, [oneOf(["a", "b"])]).valid).toBe(true);
      expect(validateValue(opt, [maxLength(5), pattern(/^[a-z]+$/)]).valid).toBe(
        true
      );
    }

    // Arrays and wrong types are never skipped by optional rules
    expect(validateValue([], [email()]).errors[0]?.code).toBe("EMAIL");
    expect(validateValue([], [numberRule()]).errors[0]?.code).toBe("NUMBER_TYPE");
    expect(validateValue([], [stringRule()]).errors[0]?.code).toBe("STRING_TYPE");
    expect(validateValue([], [oneOf(["a", "b"])]).errors[0]?.code).toBe("ONE_OF");

    // Whitespace-only strings stay distinct from "" when whitespace is meaningful
    expect(validateValue("   ", [email()]).errors[0]?.code).toBe("EMAIL");
    expect(validateValue("   ", [oneOf(["a", "b"])]).errors[0]?.code).toBe("ONE_OF");
    expect(validateValue("   ", [pattern(/^[a-z]+$/)]).errors[0]?.code).toBe(
      "PATTERN"
    );
  });

  it("validates email dot rules, length limits, whitespace, and non-strings", () => {
    expect(isValidEmail("first.last+tag@sub.example.com")).toBe(true);
    expect(isValidEmail("  dev@dtechwebworks.com  ")).toBe(true);

    // Leading, trailing, consecutive dots in local part
    expect(isValidEmail(".user@example.com")).toBe(false);
    expect(isValidEmail("user.@example.com")).toBe(false);
    expect(isValidEmail("user..name@example.com")).toBe(false);
    expect(isValidEmail("..@example.com")).toBe(false);

    // Local part max 64 chars, total max 254 chars
    expect(isValidEmail(`${"a".repeat(64)}@example.com`)).toBe(true);
    expect(isValidEmail(`${"a".repeat(65)}@example.com`)).toBe(false);

    const maxValidDomain = `${"d".repeat(60)}.${"e".repeat(60)}.${"f".repeat(60)}.${"g".repeat(6)}.com`;
    const localFor254 = "a".repeat(254 - 1 - maxValidDomain.length);
    expect(isValidEmail(`${localFor254}@${maxValidDomain}`)).toBe(true);
    expect(isValidEmail(`${localFor254}x@${maxValidDomain}`)).toBe(false);

    // Non-string inputs and blank strings
    for (const invalid of [null, undefined, 123, [], {}, "", "   "]) {
      expect(isValidEmail(invalid)).toBe(false);
    }
  });

  it("validates numeric bounds, rejects invalid options/ranges, and preserves 0 and negative bounds", () => {
    expect(() => min(Number.NaN)).toThrow(RangeError);
    expect(() => max(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => min(Number.NEGATIVE_INFINITY)).toThrow(RangeError);
    expect(() => min("1" as unknown as number)).toThrow(TypeError);
    expect(() => max(null as unknown as number)).toThrow(TypeError);
    expect(() => numberRule({ min: 10, max: 5 })).toThrow(RangeError);
    expect(() => stringRule({ minLength: 5, maxLength: 2 })).toThrow(RangeError);
    expect(() => numberRule(null as unknown as Record<string, never>)).toThrow(
      TypeError
    );
    expect(() => stringRule(null as unknown as Record<string, never>)).toThrow(
      TypeError
    );

    const negRange = numberRule({ min: -10, max: 0, integer: true });
    expect(validateValue(-10, [negRange]).valid).toBe(true);
    expect(validateValue(0, [negRange]).valid).toBe(true);
    expect(validateValue(-11, [negRange]).errors[0]?.code).toBe("MIN_VALUE");
    expect(validateValue(1, [negRange]).errors[0]?.code).toBe("MAX_VALUE");
  });

  it("validates rule builders, snapshots oneOf(), and handles malformed custom rules safely", () => {
    expect(() => pattern("abc" as unknown as RegExp)).toThrow(TypeError);
    expect(() => stringRule({ pattern: 123 as unknown as RegExp })).toThrow(
      TypeError
    );
    expect(() => oneOf("abc" as unknown as string[])).toThrow(TypeError);
    expect(() => custom(null as unknown as () => boolean)).toThrow(TypeError);
    expect(() => custom(() => true, "msg", "")).toThrow(TypeError);
    expect(() =>
      validateValue("x", null as unknown as Array<ReturnType<typeof required>>)
    ).toThrow(TypeError);
    expect(() =>
      validateValue("x", [null as unknown as ReturnType<typeof required>])
    ).toThrow(TypeError);

    // Caller mutating allowed array after oneOf() creation does not change rule
    const allowed = ["user", "editor"];
    const roleRule = oneOf(allowed);
    allowed.push("admin");
    expect(validateValue("admin", [roleRule]).errors[0]?.code).toBe("ONE_OF");
    expect(validateValue("editor", [roleRule]).valid).toBe(true);

    // Malformed rule return values and explicit empty field name
    const weirdRules = [
      () => undefined as unknown as null,
      () => "String failure" as unknown as null,
      () => ({} as unknown as null),
      () => ({ message: 123 } as unknown as null),
      custom(() => false)
    ];
    const malformedRes = validateValue("x", weirdRules, { field: "" });
    expect(malformedRes.valid).toBe(false);
    expect(malformedRes.errors).toEqual([
      { code: "CUSTOM", message: "String failure", field: "" },
      { code: "CUSTOM", message: "Validation failed", field: "" },
      { code: "CUSTOM", message: "Validation failed", field: "" },
      { code: "CUSTOM", message: "Validation failed", field: "" }
    ]);
  });

  it("reports complete structured errors, firstErrors, custom messages, and safe fields without throwing on invalid user input", () => {
    const schema = {
      username: [required("Username required"), minLength(3, "Too short")],
      age: [
        numberRule({ integer: true, message: "Age must be whole" }),
        min(18, "Must be 18+"),
        max(120, "Too old")
      ],
      password: [
        minLength(8, "At least 8 chars"),
        pattern(/[0-9]/, "Needs a digit")
      ],
      role: [oneOf(["user", "editor"], "Invalid role")]
    };

    const result = validateSchema(
      {
        username: "ok_name",
        age: 15.5,
        password: "abc",
        role: "superuser"
      },
      schema
    );

    expect(result.valid).toBe(false);
    expect(result.errors.username).toBeUndefined();
    expect(result.firstErrors.username).toBeUndefined();

    expect(result.errors.age).toEqual([
      { code: "INTEGER", message: "Age must be whole", field: "age" },
      { code: "MIN_VALUE", message: "Must be 18+", field: "age" }
    ]);
    expect(result.firstErrors.age).toBe("Age must be whole");

    expect(result.errors.password).toEqual([
      { code: "MIN_LENGTH", message: "At least 8 chars", field: "password" },
      { code: "PATTERN", message: "Needs a digit", field: "password" }
    ]);
    expect(result.firstErrors.password).toBe("At least 8 chars");

    expect(result.errors.role).toEqual([
      { code: "ONE_OF", message: "Invalid role", field: "role" }
    ]);
    expect(result.firstErrors.role).toBe("Invalid role");

    // Passing valid data flips valid=true and keeps errors/firstErrors empty
    const okResult = validateSchema(
      {
        username: "alice",
        age: 25,
        password: "secret123",
        role: "user"
      },
      schema
    );
    expect(okResult).toEqual({
      valid: true,
      errors: {},
      firstErrors: {}
    });

    // Unusual invalid user inputs (Symbol, null-prototype objects) never throw during validation
    const symRule = oneOf([Symbol("alpha"), Object.create(null) as unknown]);
    const weirdValueRes = validateValue(Symbol("beta"), [
      email(),
      stringRule(),
      numberRule(),
      symRule
    ]);
    expect(weirdValueRes.valid).toBe(false);
    expect(weirdValueRes.errors.map((e) => e.code)).toEqual([
      "EMAIL",
      "STRING_TYPE",
      "NUMBER_TYPE",
      "ONE_OF"
    ]);
    expect(weirdValueRes.firstError).toBe("Please enter a valid email address");
    expect(weirdValueRes.messages).toHaveLength(4);

    // Malformed whitespace-only custom outputs still produce fallback code/message
    const blankRawRes = validateValue(
      "x",
      [() => ({ code: "  ", message: "   " }) as unknown as null],
      { field: "token" }
    );
    expect(blankRawRes.errors).toEqual([
      { code: "CUSTOM", message: "Validation failed", field: "token" }
    ]);
  });
});
