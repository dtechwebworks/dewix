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

  it("handles unsafe keys in groupBy without prototype mutation or item loss", () => {
    const items = [
      { id: 1, tag: "__proto__" },
      { id: 2, tag: "__proto__" },
      { id: 3, tag: "constructor" },
      { id: 4, tag: "toString" },
      { id: 5, tag: "normal" }
    ];

    const grouped = groupBy(items, (item) => item.tag);

    expect(Object.getPrototypeOf(grouped)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).id).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(grouped, "__proto__")?.value).toEqual([
      { id: 1, tag: "__proto__" },
      { id: 2, tag: "__proto__" }
    ]);
    expect(grouped.constructor).toEqual([{ id: 3, tag: "constructor" }]);
    expect(grouped.toString).toEqual([{ id: 4, tag: "toString" }]);
    expect(grouped.normal).toEqual([{ id: 5, tag: "normal" }]);
  });

  it("deepMerge validates inputs, handles cycles and DAGs, and blocks unsafe keys", () => {
    expect(() => deepMerge(null as unknown as Record<string, unknown>, {})).toThrow(
      TypeError
    );
    expect(() => deepMerge([] as unknown as Record<string, unknown>, {})).toThrow(
      TypeError
    );
    expect(() => deepMerge({}, null as unknown as Record<string, unknown>)).toThrow(
      TypeError
    );
    expect(() =>
      deepMerge({}, new Date() as unknown as Record<string, unknown>)
    ).toThrow(TypeError);

    const multi = deepMerge(
      { a: 1, nested: { x: 1, list: [1, 2] } } as Record<string, unknown>,
      undefined,
      { nested: { y: 2, list: [3] } },
      { b: 4, nested: { z: 3 } }
    );
    expect(multi).toEqual({
      a: 1,
      b: 4,
      nested: { x: 1, y: 2, z: 3, list: [3] }
    });

    const targetCycle: Record<string, unknown> = { a: 1 };
    targetCycle.self = targetCycle;
    const sourceCycle: Record<string, unknown> = { b: 2 };
    sourceCycle.self = sourceCycle;

    const mergedCycles = deepMerge(targetCycle, sourceCycle);
    expect(mergedCycles.a).toBe(1);
    expect(mergedCycles.b).toBe(2);
    expect(mergedCycles.self).toBe(mergedCycles);

    const onlySourceCycle: Record<string, unknown> = { count: 10 };
    onlySourceCycle.self = onlySourceCycle;
    const mergedFromAcyclic = deepMerge({ self: { self: { base: true } } }, onlySourceCycle);
    const firstNested = mergedFromAcyclic.self as Record<string, unknown>;
    const secondNested = firstNested.self as Record<string, unknown>;
    expect(firstNested.count).toBe(10);
    expect(secondNested.base).toBe(true);
    expect((secondNested.self as Record<string, unknown>).count).toBe(10);

    const shared = { base: true };
    const dagTarget = { left: shared, right: shared };
    const mergedDag = deepMerge(dagTarget, { left: { flag: 1 }, right: { flag: 2 } });
    expect(mergedDag.left).toEqual({ base: true, flag: 1 });
    expect(mergedDag.right).toEqual({ base: true, flag: 2 });

    const unsafeSource = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":{"bad":1},"prototype":{"bad":2},"safe":true}'
    ) as Record<string, unknown>;
    const mergedSafe = deepMerge({ a: 1 }, unsafeSource);
    expect(mergedSafe).toEqual({ a: 1, safe: true });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("pick, omit, and mapValues handle unsafe keys, null-prototype objects, and invalid inputs", () => {
    const nullProto = Object.create(null) as Record<string, number>;
    nullProto.a = 1;
    nullProto.b = 2;

    expect(pick(nullProto, ["a"])).toEqual({ a: 1 });
    expect(omit(nullProto, ["a"])).toEqual({ b: 2 });
    expect(mapValues(nullProto, (v) => v * 10)).toEqual({ a: 10, b: 20 });

    const withUnsafe = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":"bad","prototype":"bad","ok":42}'
    ) as Record<string, unknown>;

    expect(pick(withUnsafe, ["__proto__", "constructor", "prototype", "ok"])).toEqual({
      ok: 42
    });
    expect(omit(withUnsafe, [])).toEqual({ ok: 42 });
    expect(mapValues(withUnsafe, (v) => String(v))).toEqual({ ok: "42" });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    expect(() => pick(null as unknown as Record<string, unknown>, [])).toThrow(TypeError);
    expect(() => pick({ a: 1 }, null as unknown as Array<"a">)).toThrow(TypeError);
    expect(() => omit(undefined as unknown as Record<string, unknown>, [])).toThrow(TypeError);
    expect(() => omit({ a: 1 }, "a" as unknown as Array<"a">)).toThrow(TypeError);
    expect(() => mapValues(null as unknown as Record<string, unknown>, (v) => v)).toThrow(
      TypeError
    );
    expect(() => mapValues({}, null as unknown as (v: unknown) => unknown)).toThrow(
      TypeError
    );
  });

  it("handles acronyms, punctuation, truncate boundaries, Unicode slugs, and string validation", () => {
    expect(camelCase("XMLParser")).toBe("xmlParser");
    expect(kebabCase("XMLParser")).toBe("xml-parser");
    expect(snakeCase("XMLParser")).toBe("xml_parser");

    expect(camelCase("getHTTPResponse")).toBe("getHttpResponse");
    expect(kebabCase("getHTTPResponse")).toBe("get-http-response");
    expect(snakeCase("getHTTPResponse")).toBe("get_http_response");

    expect(camelCase("foo.bar/baz")).toBe("fooBarBaz");
    expect(kebabCase("foo.bar/baz")).toBe("foo-bar-baz");
    expect(snakeCase("foo.bar/baz")).toBe("foo_bar_baz");

    expect(truncate("abcdef", 0)).toBe("");
    expect(truncate("abcdef", 2)).toBe("..");
    expect(truncate("abcdef", 3)).toBe("...");
    expect(truncate("abcdef", 4, "!")).toBe("abc!");
    expect(truncate("abc", 3)).toBe("abc");

    expect(slugify("Café Crème")).toBe("cafe-creme");

    expect(() => capitalize(null as unknown as string)).toThrow(TypeError);
    expect(() => camelCase(123 as unknown as string)).toThrow(TypeError);
    expect(() => kebabCase(undefined as unknown as string)).toThrow(TypeError);
    expect(() => snakeCase({} as unknown as string)).toThrow(TypeError);
    expect(() => truncate(null as unknown as string, 5)).toThrow(TypeError);
    expect(() => truncate("hello", 3, null as unknown as string)).toThrow(TypeError);
    expect(() => slugify(null as unknown as string)).toThrow(TypeError);
    expect(() => isBlank(null as unknown as string)).toThrow(TypeError);
  });

  it("validates array utility inputs", () => {
    expect(() => unique(null as unknown as unknown[])).toThrow(TypeError);
    expect(() => uniqueBy(null as unknown as unknown[], (x) => x)).toThrow(TypeError);
    expect(() => uniqueBy([], null as unknown as (x: unknown) => unknown)).toThrow(TypeError);
    expect(() => groupBy(null as unknown as unknown[], (x) => String(x))).toThrow(TypeError);
    expect(() => groupBy([], null as unknown as (x: unknown) => string)).toThrow(TypeError);
    expect(() => compact(undefined as unknown as unknown[])).toThrow(TypeError);
    expect(() => flatten("abc" as unknown as unknown[])).toThrow(TypeError);
    expect(() => partition(null as unknown as unknown[], () => true)).toThrow(TypeError);
    expect(() => partition([], null as unknown as (x: unknown) => boolean)).toThrow(
      TypeError
    );
  });

  it("deepClone preserves RegExp.lastIndex", () => {
    const regex = /abc/g;
    regex.lastIndex = 4;
    const cloned = deepClone(regex);
    expect(cloned).not.toBe(regex);
    expect(cloned.source).toBe("abc");
    expect(cloned.flags).toBe("g");
    expect(cloned.lastIndex).toBe(4);
  });

  it("debounce and throttle preserve this-binding context", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(0);

      const debouncedTarget = {
        total: 0,
        add: debounce(function (this: { total: number }, amount: number) {
          this.total += amount;
        }, 50)
      };

      debouncedTarget.add(5);
      vi.advanceTimersByTime(50);
      expect(debouncedTarget.total).toBe(5);

      debouncedTarget.add(3);
      debouncedTarget.add.flush();
      expect(debouncedTarget.total).toBe(8);

      const throttledTarget = {
        calls: [] as number[],
        record: throttle(
          function (this: { calls: number[] }, value: number) {
            this.calls.push(value);
          },
          100,
          { leading: true, trailing: true }
        )
      };

      throttledTarget.record(1);
      throttledTarget.record(2);
      expect(throttledTarget.calls).toEqual([1]);
      vi.advanceTimersByTime(100);
      expect(throttledTarget.calls).toEqual([1, 2]);
    } finally {
      vi.useRealTimers();
    }
  });
});
