/**
 * Array manipulation helpers.
 */

export function unique<T>(items: readonly T[]): T[] {
  if (!Array.isArray(items)) {
    throw new TypeError("items must be an array");
  }
  return Array.from(new Set(items));
}

export function uniqueBy<T, K>(
  items: readonly T[],
  keyFn: (item: T) => K
): T[] {
  if (!Array.isArray(items)) {
    throw new TypeError("items must be an array");
  }
  if (typeof keyFn !== "function") {
    throw new TypeError("keyFn must be a function");
  }
  const seen = new Set<K>();
  const result: T[] = [];
  for (const item of items) {
    const key = keyFn(item);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}

const MAX_RANGE_LENGTH = 1_000_000;

export function chunk<T>(items: readonly T[], size: number): T[][] {
  if (!Array.isArray(items)) {
    throw new TypeError("items must be an array");
  }
  if (!Number.isInteger(size) || size <= 0) {
    throw new RangeError("Chunk size must be a positive integer");
  }
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size));
  }
  return result;
}

export function groupBy<T, K extends string | number | symbol>(
  items: readonly T[],
  keyFn: (item: T) => K
): Record<K, T[]> {
  if (!Array.isArray(items)) {
    throw new TypeError("items must be an array");
  }
  if (typeof keyFn !== "function") {
    throw new TypeError("keyFn must be a function");
  }
  const result = {} as Record<K, T[]>;
  for (const item of items) {
    const key = keyFn(item);
    if (!Object.prototype.hasOwnProperty.call(result, key)) {
      Object.defineProperty(result, key, {
        value: [] as T[],
        enumerable: true,
        writable: true,
        configurable: true
      });
    }
    const bucket = Object.getOwnPropertyDescriptor(result, key)?.value as T[];
    bucket.push(item);
  }
  return result;
}

export function compact<T>(
  items: readonly (T | null | undefined | false | "" | 0)[]
): T[] {
  if (!Array.isArray(items)) {
    throw new TypeError("items must be an array");
  }
  return items.filter(Boolean) as T[];
}

export function flatten<T>(items: readonly (T | readonly T[])[]): T[] {
  if (!Array.isArray(items)) {
    throw new TypeError("items must be an array");
  }
  const result: T[] = [];
  for (const item of items) {
    if (Array.isArray(item)) {
      result.push(...(item as readonly T[]));
    } else {
      result.push(item as T);
    }
  }
  return result;
}

export function partition<T>(
  items: readonly T[],
  predicate: (item: T, index: number) => boolean
): [T[], T[]] {
  if (!Array.isArray(items)) {
    throw new TypeError("items must be an array");
  }
  if (typeof predicate !== "function") {
    throw new TypeError("predicate must be a function");
  }
  const matched: T[] = [];
  const unmatched: T[] = [];
  items.forEach((item, index) => {
    if (predicate(item, index)) {
      matched.push(item);
    } else {
      unmatched.push(item);
    }
  });
  return [matched, unmatched];
}

export function range(start: number, end: number, step = 1): number[] {
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    !Number.isFinite(step)
  ) {
    throw new RangeError("range arguments must be finite numbers");
  }
  if (step === 0) {
    throw new RangeError("Step must not be zero");
  }
  if (start === end || (end > start && step < 0) || (end < start && step > 0)) {
    return [];
  }

  const count = Math.ceil((end - start) / step);
  if (count > MAX_RANGE_LENGTH) {
    throw new RangeError(
      `Range exceeds maximum safe length of ${MAX_RANGE_LENGTH}`
    );
  }

  const result: number[] = [];
  for (let index = 0; index < count; index++) {
    const value = start + index * step;
    if (step > 0 ? value < end : value > end) {
      result.push(value);
    }
  }
  return result;
}
