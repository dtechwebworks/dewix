import { isObject, isPlainObject } from "./type-guards.js";

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Deeply clones primitives, arrays, plain objects, Dates, RegExps, Maps, and Sets.
 * Preserves circular references via a WeakMap cache.
 */
export function deepClone<T>(value: T, seen = new WeakMap<object, unknown>()): T {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (seen.has(value as object)) {
    return seen.get(value as object) as T;
  }

  if (value instanceof Date) {
    return new Date(value.getTime()) as T;
  }

  if (value instanceof RegExp) {
    const cloned = new RegExp(value.source, value.flags);
    cloned.lastIndex = value.lastIndex;
    return cloned as T;
  }

  if (value instanceof Map) {
    const cloned = new Map<unknown, unknown>();
    seen.set(value, cloned);
    for (const [k, v] of value.entries()) {
      cloned.set(deepClone(k, seen), deepClone(v, seen));
    }
    return cloned as T;
  }

  if (value instanceof Set) {
    const cloned = new Set<unknown>();
    seen.set(value, cloned);
    for (const item of value.values()) {
      cloned.add(deepClone(item, seen));
    }
    return cloned as T;
  }

  if (Array.isArray(value)) {
    const cloned: unknown[] = [];
    seen.set(value, cloned);
    for (let i = 0; i < value.length; i++) {
      cloned[i] = deepClone(value[i], seen);
    }
    return cloned as T;
  }

  if (isPlainObject(value)) {
    const cloned: Record<string, unknown> = {};
    seen.set(value, cloned);
    for (const key of Object.keys(value)) {
      if (UNSAFE_KEYS.has(key)) {
        continue;
      }
      cloned[key] = deepClone(value[key], seen);
    }
    return cloned as T;
  }

  // Fallback for class instances or non-plain objects: return reference
  return value;
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends (...args: never[]) => unknown
    ? T[K]
    : T[K] extends readonly unknown[]
      ? T[K]
      : T[K] extends object
        ? DeepPartial<T[K]>
        : T[K];
};

function mergePlainObject(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
  pairCache: WeakMap<object, WeakMap<object, Record<string, unknown>>>
): Record<string, unknown> {
  let bySource = pairCache.get(target);
  if (!bySource) {
    bySource = new WeakMap<object, Record<string, unknown>>();
    pairCache.set(target, bySource);
  }
  const cached = bySource.get(source);
  if (cached !== undefined) {
    return cached;
  }

  const merged: Record<string, unknown> = {};
  bySource.set(source, merged);

  for (const key of Object.keys(target)) {
    if (UNSAFE_KEYS.has(key)) {
      continue;
    }
    const sourceHasPlainOverride =
      Object.prototype.hasOwnProperty.call(source, key) &&
      isPlainObject(target[key]) &&
      isPlainObject(source[key]);
    if (!sourceHasPlainOverride) {
      merged[key] = deepClone(target[key]);
    }
  }

  for (const key of Object.keys(source)) {
    if (UNSAFE_KEYS.has(key)) {
      continue;
    }
    const sourceVal = source[key];
    if (sourceVal === undefined) {
      continue;
    }
    const targetVal = Object.prototype.hasOwnProperty.call(target, key)
      ? target[key]
      : undefined;
    if (isPlainObject(targetVal) && isPlainObject(sourceVal)) {
      merged[key] = mergePlainObject(targetVal, sourceVal, pairCache);
    } else {
      merged[key] = deepClone(sourceVal);
    }
  }

  return merged;
}

/**
 * Immutably deep-merges one or more partial source objects into a base object.
 * Plain objects are merged recursively; arrays and primitives are replaced.
 */
export function deepMerge<T extends Record<string, unknown>>(
  target: T,
  ...sources: Array<DeepPartial<T> | Record<string, unknown> | undefined>
): T {
  if (!isPlainObject(target as unknown)) {
    throw new TypeError("deepMerge target must be a plain object");
  }

  let result = deepClone(target) as Record<string, unknown>;

  for (const source of sources) {
    if (source === undefined) {
      continue;
    }
    if (!isPlainObject(source as unknown)) {
      throw new TypeError("deepMerge sources must be plain objects");
    }
    result = mergePlainObject(
      result,
      source,
      new WeakMap<object, WeakMap<object, Record<string, unknown>>>()
    );
  }

  return result as T;
}

/**
 * Creates a shallow object containing only the specified keys.
 */
export function pick<T extends Record<string, unknown>, K extends keyof T>(
  obj: T,
  keys: readonly K[]
): Pick<T, K> {
  if (!isObject(obj as unknown)) {
    throw new TypeError("pick target must be a non-null object");
  }
  if (!Array.isArray(keys as unknown)) {
    throw new TypeError("pick keys must be an array");
  }
  const result = {} as Pick<T, K>;
  for (const key of keys) {
    if (UNSAFE_KEYS.has(key as unknown as string)) {
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      result[key] = obj[key];
    }
  }
  return result;
}

/**
 * Creates a shallow object excluding the specified keys.
 */
export function omit<T extends Record<string, unknown>, K extends keyof T>(
  obj: T,
  keys: readonly K[]
): Omit<T, K> {
  if (!isObject(obj as unknown)) {
    throw new TypeError("omit target must be a non-null object");
  }
  if (!Array.isArray(keys as unknown)) {
    throw new TypeError("omit keys must be an array");
  }
  const excluded = new Set<keyof T>(keys);
  const result = {} as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (UNSAFE_KEYS.has(key)) {
      continue;
    }
    if (!excluded.has(key as K)) {
      result[key] = obj[key];
    }
  }
  return result as Omit<T, K>;
}

/**
 * Safely retrieves a nested value by dot-separated path or key segments.
 */
export function getPath<T = unknown>(
  obj: Record<string, unknown>,
  path: string | readonly string[],
  fallback?: T
): T | undefined {
  const segments = typeof path === "string" ? path.split(".") : path;
  let current: unknown = obj;

  for (const segment of segments) {
    if (UNSAFE_KEYS.has(segment)) {
      return fallback;
    }
    if (current === null || typeof current !== "object") {
      return fallback;
    }
    if (!Object.prototype.hasOwnProperty.call(current, segment)) {
      return fallback;
    }
    current = (current as Record<string, unknown>)[segment];
  }

  return (current === undefined ? fallback : current) as T | undefined;
}

/**
 * Maps each value of an object using a transform function while preserving keys.
 */
export function mapValues<T, R>(
  obj: Record<string, T>,
  mapper: (value: T, key: string) => R
): Record<string, R> {
  if (!isObject(obj as unknown)) {
    throw new TypeError("mapValues target must be a non-null object");
  }
  if (typeof mapper !== "function") {
    throw new TypeError("mapValues mapper must be a function");
  }
  const result: Record<string, R> = {};
  for (const key of Object.keys(obj)) {
    if (UNSAFE_KEYS.has(key)) {
      continue;
    }
    result[key] = mapper(obj[key] as T, key);
  }
  return result;
}
