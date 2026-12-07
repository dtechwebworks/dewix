import { describe, expect, it, vi } from "vitest";
import {
  camelCase,
  capitalize,
  chunk,
  compact,
  debounce,
  deepClone,
  deepMerge,
  flatten,
  getPath,
  groupBy,
  isArray,
  isBlank,
  isBoolean,
  isDate,
  isDefined,
  isEmpty,
  isFiniteNumber,
  isFunction,
  isNil,
  isNumber,
  isObject,
  isPlainObject,
  isPromise,
  isString,
  kebabCase,
  mapValues,
  omit,
  partition,
  pick,
  range,
  slugify,
  snakeCase,
  throttle,
  truncate,
  unique,
  uniqueBy
} from "../src/utils/index.js";

describe("utils/type-guards", () => {
  it("checks primitive and structural types accurately", () => {
    expect(isDefined(0)).toBe(true);
    expect(isDefined(undefined)).toBe(false);
    expect(isNil(null)).toBe(true);
    expect(isNil(undefined)).toBe(true);
    expect(isNil("")).toBe(false);
    expect(isString("dewix")).toBe(true);
    expect(isNumber(42)).toBe(true);
    expect(isNumber(Number.NaN)).toBe(false);
    expect(isFiniteNumber(Infinity)).toBe(false);
    expect(isFiniteNumber(10)).toBe(true);
    expect(isBoolean(false)).toBe(true);
    expect(isFunction(() => undefined)).toBe(true);
    expect(isArray([1, 2])).toBe(true);
    expect(isDate(new Date())).toBe(true);
    expect(isDate(new Date("invalid"))).toBe(false);
    expect(isObject({ a: 1 })).toBe(true);
    expect(isObject([1])).toBe(false);
    expect(isObject(null)).toBe(false);
    expect(isPlainObject({ a: 1 })).toBe(true);
    expect(isPlainObject(Object.create(null))).toBe(true);
    expect(isPlainObject(new Date())).toBe(false);
    expect(isPromise(Promise.resolve(1))).toBe(true);
    expect(isPromise({ then: () => undefined })).toBe(true);
    expect(isEmpty("")).toBe(true);
    expect(isEmpty([])).toBe(true);
    expect(isEmpty({})).toBe(true);
    expect(isEmpty(new Map())).toBe(true);
    expect(isEmpty(new Set())).toBe(true);
    expect(isEmpty({ a: 1 })).toBe(false);
  });
});

describe("utils/object", () => {
  it("deeply clones nested structures including circular refs, Map, Set, Date, RegExp", () => {
    const original: Record<string, unknown> = {
      name: "dewix",
      nested: { items: [1, 2, 3] },
      date: new Date("2026-01-01T00:00:00.000Z"),
      pattern: /dewix/gi,
      map: new Map([["a", { b: 1 }]]),
      set: new Set([1, 2])
    };
    original.self = original;

    const cloned = deepClone(original);
    expect(cloned).not.toBe(original);
    expect(cloned.self).toBe(cloned);
    expect((cloned.nested as { items: number[] }).items).not.toBe(
      (original.nested as { items: number[] }).items
    );
    expect((cloned.date as Date).getTime()).toBe(
      (original.date as Date).getTime()
    );
    expect((cloned.pattern as RegExp).source).toBe("dewix");
    expect((cloned.map as Map<string, { b: number }>).get("a")).toEqual({ b: 1 });
    expect((cloned.map as Map<string, { b: number }>).get("a")).not.toBe(
      (original.map as Map<string, { b: number }>).get("a")
    );
    expect((cloned.set as Set<number>).has(2)).toBe(true);
  });

  it("deeply merges without mutating inputs or allowing prototype pollution", () => {
    const base = {
      theme: "light",
      nested: { a: 1, b: 2 },
      tags: ["core"]
    };
    const override = JSON.parse(
      '{"nested":{"b":20,"c":30},"tags":["v2"],"__proto__":{"polluted":true}}'
    ) as Record<string, unknown>;

    const merged = deepMerge(base, override);
    expect(merged).toEqual({
      theme: "light",
      nested: { a: 1, b: 20, c: 30 },
      tags: ["v2"]
    });
    expect(base.nested.b).toBe(2);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("supports pick, omit, getPath, and mapValues", () => {
    const data = { a: 1, b: 2, nested: { label: "hello" } };
    expect(pick(data, ["a", "nested"])).toEqual({
      a: 1,
      nested: { label: "hello" }
    });
    expect(omit(data, ["b"])).toEqual({ a: 1, nested: { label: "hello" } });
    expect(getPath(data, "nested.label")).toBe("hello");
    expect(getPath(data, "nested.missing", "fallback")).toBe("fallback");
    expect(mapValues({ x: 2, y: 3 }, (v) => v * 2)).toEqual({ x: 4, y: 6 });
  });
});

describe("utils/string", () => {
  it("formats and inspects strings", () => {
    expect(capitalize("dewix")).toBe("Dewix");
    expect(camelCase("hello_world-test")).toBe("helloWorldTest");
    expect(kebabCase("helloWorldTest")).toBe("hello-world-test");
    expect(snakeCase("helloWorldTest")).toBe("hello_world_test");
    expect(truncate("Hello world", 8)).toBe("Hello...");
    expect(truncate("Hello", 10)).toBe("Hello");
    expect(slugify("DEWIX Core Library!")).toBe("dewix-core-library");
    expect(isBlank("   \n\t ")).toBe(true);
    expect(isBlank("ok")).toBe(false);
    expect(() => truncate("Hello", -1)).toThrow(RangeError);
    expect(() => truncate("Hello", Number.NaN)).toThrow(RangeError);
    expect(() => truncate("Hello", 2.5)).toThrow(RangeError);
  });
});

describe("utils/array", () => {
  it("transforms arrays cleanly and validates chunk and range bounds", () => {
    expect(unique([1, 2, 2, 3, 1])).toEqual([1, 2, 3]);
    expect(uniqueBy([{ id: 1 }, { id: 1 }, { id: 2 }], (x) => x.id)).toEqual([
      { id: 1 },
      { id: 2 }
    ]);
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(() => chunk([1, 2], 0)).toThrow(RangeError);
    expect(() => chunk([1, 2], -2)).toThrow(RangeError);
    expect(() => chunk([1, 2], 1.5)).toThrow(RangeError);
    expect(groupBy(["ant", "ape", "bat"], (s) => s[0] ?? "")).toEqual({
      a: ["ant", "ape"],
      b: ["bat"]
    });
    expect(compact([0, 1, false, 2, "", 3, null, undefined])).toEqual([1, 2, 3]);
    expect(flatten([[1, 2], 3, [4]])).toEqual([1, 2, 3, 4]);
    expect(partition([1, 2, 3, 4], (n) => n % 2 === 0)).toEqual([
      [2, 4],
      [1, 3]
    ]);
    expect(range(0, 5, 2)).toEqual([0, 2, 4]);
    expect(range(5, 0, -2)).toEqual([5, 3, 1]);
    expect(range(0, 5, -1)).toEqual([]);
    expect(range(5, 5, 1)).toEqual([]);
    expect(() => range(0, 5, 0)).toThrow(RangeError);
    expect(() => range(0, Number.POSITIVE_INFINITY, 1)).toThrow(RangeError);
    expect(() => range(Number.NaN, 5, 1)).toThrow(RangeError);
    expect(() => range(0, 5, Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => range(0, 10_000_000, 1)).toThrow(RangeError);
    expect(() => range(1e16, 1e16 + 10, 1)).not.toThrow();
  });
});

describe("utils/function", () => {
  it("debounces calls and supports flush and cancel", () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn();
      const debounced = debounce(fn, 100);

      debounced("a");
      debounced("b");
      expect(debounced.pending()).toBe(true);
      expect(fn).not.toHaveBeenCalled();

      vi.advanceTimersByTime(100);
      expect(fn).toHaveBeenCalledTimes(1);
      expect(fn).toHaveBeenCalledWith("b");
      expect(debounced.pending()).toBe(false);

      debounced("c");
      debounced.flush();
      expect(fn).toHaveBeenCalledTimes(2);
      expect(fn).toHaveBeenLastCalledWith("c");

      debounced("d");
      debounced.cancel();
      vi.advanceTimersByTime(200);
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("throttles calls with leading and trailing execution", () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn();
      const throttled = throttle(fn, 100);

      throttled(1);
      throttled(2);
      throttled(3);
      expect(fn).toHaveBeenCalledTimes(1);
      expect(fn).toHaveBeenLastCalledWith(1);

      vi.advanceTimersByTime(100);
      expect(fn).toHaveBeenCalledTimes(2);
      expect(fn).toHaveBeenLastCalledWith(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("supports throttle options, cancel, epoch-0 leading calls, and validates inputs", () => {
    expect(() => debounce(() => undefined, -10)).toThrow(RangeError);
    expect(() => throttle(() => undefined, -10)).toThrow(RangeError);
    expect(() => debounce(null as unknown as () => void, 10)).toThrow(TypeError);
    expect(() => throttle(null as unknown as () => void, 10)).toThrow(TypeError);

    vi.useFakeTimers();
    try {
      vi.setSystemTime(0);

      const leadingFn = vi.fn();
      const leadingOnly = throttle(leadingFn, 100, {
        leading: true,
        trailing: false
      });
      leadingOnly("a");
      leadingOnly("b");
      expect(leadingFn).toHaveBeenCalledTimes(1);
      expect(leadingFn).toHaveBeenLastCalledWith("a");
      vi.advanceTimersByTime(100);
      expect(leadingFn).toHaveBeenCalledTimes(1);

      const trailingFn = vi.fn();
      const trailingOnly = throttle(trailingFn, 100, {
        leading: false,
        trailing: true
      });
      trailingOnly("x");
      trailingOnly("y");
      expect(trailingFn).not.toHaveBeenCalled();
      vi.advanceTimersByTime(100);
      expect(trailingFn).toHaveBeenCalledTimes(1);
      expect(trailingFn).toHaveBeenLastCalledWith("y");

      trailingOnly("z");
      trailingOnly.cancel();
      vi.advanceTimersByTime(200);
      expect(trailingFn).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
