/**
 * Function timing helpers: debounce and throttle.
 */

export interface DebouncedFunction<TArgs extends unknown[]> {
  (...args: TArgs): void;
  cancel: () => void;
  flush: () => void;
  pending: () => boolean;
}

export interface ThrottledFunction<TArgs extends unknown[]> {
  (...args: TArgs): void;
  cancel: () => void;
}

export interface ThrottleOptions {
  leading?: boolean;
  trailing?: boolean;
}

/**
 * Delays invoking `fn` until `waitMs` milliseconds have elapsed since the last call.
 */
export function debounce<TArgs extends unknown[]>(
  fn: (...args: TArgs) => void,
  waitMs: number
): DebouncedFunction<TArgs> {
  if (typeof fn !== "function") {
    throw new TypeError("fn must be a function");
  }
  if (waitMs < 0 || !Number.isFinite(waitMs)) {
    throw new RangeError("waitMs must be a non-negative finite number");
  }

  let timerId: ReturnType<typeof setTimeout> | undefined;
  let lastArgs: TArgs | undefined;
  let lastThis: unknown;

  const invoke = () => {
    const args = lastArgs;
    const context = lastThis;
    timerId = undefined;
    lastArgs = undefined;
    lastThis = undefined;
    if (args !== undefined) {
      fn.apply(context, args);
    }
  };

  const debounced = function (this: unknown, ...args: TArgs) {
    lastArgs = args;
    lastThis = this;
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
    timerId = setTimeout(invoke, waitMs);
  } as DebouncedFunction<TArgs>;

  debounced.cancel = () => {
    if (timerId !== undefined) {
      clearTimeout(timerId);
      timerId = undefined;
    }
    lastArgs = undefined;
    lastThis = undefined;
  };

  debounced.flush = () => {
    if (timerId !== undefined) {
      clearTimeout(timerId);
      invoke();
    }
  };

  debounced.pending = () => timerId !== undefined;

  return debounced;
}

/**
 * Ensures `fn` is invoked at most once per `intervalMs` milliseconds.
 */
export function throttle<TArgs extends unknown[]>(
  fn: (...args: TArgs) => void,
  intervalMs: number,
  options: ThrottleOptions = {}
): ThrottledFunction<TArgs> {
  if (typeof fn !== "function") {
    throw new TypeError("fn must be a function");
  }
  if (intervalMs < 0 || !Number.isFinite(intervalMs)) {
    throw new RangeError("intervalMs must be a non-negative finite number");
  }

  const leading = options.leading ?? true;
  const trailing = options.trailing ?? true;

  let lastCallTime: number | undefined;
  let timerId: ReturnType<typeof setTimeout> | undefined;
  let pendingArgs: TArgs | undefined;
  let pendingThis: unknown;

  const throttled = function (this: unknown, ...args: TArgs) {
    const now = Date.now();

    if (lastCallTime === undefined && !leading) {
      lastCallTime = now;
    }

    const remaining =
      lastCallTime === undefined ? 0 : intervalMs - (now - lastCallTime);

    if (remaining <= 0 || remaining > intervalMs) {
      if (timerId !== undefined) {
        clearTimeout(timerId);
        timerId = undefined;
      }
      lastCallTime = now;
      pendingArgs = undefined;
      pendingThis = undefined;
      fn.apply(this, args);
    } else if (trailing) {
      pendingArgs = args;
      pendingThis = this;
      if (timerId === undefined) {
        timerId = setTimeout(() => {
          lastCallTime = leading ? Date.now() : undefined;
          timerId = undefined;
          const argsToCall = pendingArgs;
          const contextToCall = pendingThis;
          pendingArgs = undefined;
          pendingThis = undefined;
          if (argsToCall !== undefined) {
            fn.apply(contextToCall, argsToCall);
          }
        }, remaining);
      }
    }
  } as ThrottledFunction<TArgs>;

  throttled.cancel = () => {
    if (timerId !== undefined) {
      clearTimeout(timerId);
      timerId = undefined;
    }
    lastCallTime = undefined;
    pendingArgs = undefined;
    pendingThis = undefined;
  };

  return throttled;
}
