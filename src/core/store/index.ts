import { deepClone, isPlainObject } from "../../utils/index.js";

export type StoreListener<TState> = (
  state: TState,
  prevState: TState
) => void;

export type StateUpdater<TState> =
  | Partial<TState>
  | ((prevState: TState) => TState | Partial<TState>);

export interface StoreOptions<TState> {
  name?: string;
  equalityFn?: (a: TState, b: TState) => boolean;
}

export interface Store<TState> {
  readonly name?: string;
  getState: () => TState;
  setState: (updater: StateUpdater<TState>, replace?: boolean) => TState;
  replaceState: (nextState: TState) => TState;
  subscribe: (listener: StoreListener<TState>) => () => void;
  select: <TSelected>(
    selector: (state: TState) => TSelected,
    listener: (selected: TSelected, prevSelected: TSelected) => void,
    equalityFn?: (a: TSelected, b: TSelected) => boolean
  ) => () => void;
  reset: () => TState;
  destroy: () => void;
}

function areStoreValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    return false;
  }
  if (a instanceof Date || b instanceof Date) {
    return (
      a instanceof Date &&
      b instanceof Date &&
      Object.is(a.getTime(), b.getTime())
    );
  }
  if (a instanceof RegExp || b instanceof RegExp) {
    return (
      a instanceof RegExp &&
      b instanceof RegExp &&
      a.source === b.source &&
      a.flags === b.flags
    );
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((item, index) => areStoreValuesEqual(item, b[index]));
  }
  if (!isPlainObject(a) || !isPlainObject(b)) {
    return false;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }
  return keysA.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      areStoreValuesEqual(a[key], b[key])
  );
}

/**
 * Creates a lightweight, immutable-friendly, framework-independent state store.
 */
export function createStore<TState>(
  initialState: TState,
  options: StoreOptions<TState> = {}
): Store<TState> {
  if (!isPlainObject(options)) {
    throw new TypeError("Store options must be a plain object");
  }
  const customEqualityFn = (options as StoreOptions<TState>).equalityFn;
  const storeName = (options as StoreOptions<TState>).name;
  if (
    customEqualityFn !== undefined &&
    typeof customEqualityFn !== "function"
  ) {
    throw new TypeError("Store equalityFn must be a function");
  }
  if (storeName !== undefined && typeof storeName !== "string") {
    throw new TypeError("Store name must be a string");
  }
  const initialSnapshot = deepClone(initialState);
  let state: TState = deepClone(initialState);
  const listeners = new Set<StoreListener<TState>>();
  const isEqual = customEqualityFn ?? Object.is;

  const commit = (nextState: TState): TState => {
    const prevSnapshot = state;
    const nextSnapshot = nextState;
    if (isEqual(nextSnapshot, prevSnapshot)) {
      return state;
    }
    state = nextSnapshot;
    for (const listener of Array.from(listeners)) {
      if (listeners.has(listener)) {
        listener(nextSnapshot, prevSnapshot);
      }
    }
    return state;
  };

  const subscribe = (listener: StoreListener<TState>): (() => void) => {
    if (typeof listener !== "function") {
      throw new TypeError("Store listener must be a function");
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    name: storeName,

    getState(): TState {
      return state;
    },

    setState(updater: StateUpdater<TState>, replace = false): TState {
      const resolved =
        typeof updater === "function"
          ? (updater as (prev: TState) => TState | Partial<TState>)(state)
          : updater;

      if (!replace && isPlainObject(state)) {
        if (!isPlainObject(resolved)) {
          throw new TypeError(
            "Partial state update for an object store must be a plain object unless replace=true"
          );
        }
        const nextState = {
          ...(state as Record<string, unknown>),
          ...(resolved as Record<string, unknown>)
        } as TState;
        return commit(nextState);
      }

      return commit(resolved as TState);
    },

    replaceState(nextState: TState): TState {
      return commit(nextState);
    },

    subscribe,

    select<TSelected>(
      selector: (currentState: TState) => TSelected,
      listener: (selected: TSelected, prevSelected: TSelected) => void,
      equalityFn: (a: TSelected, b: TSelected) => boolean = Object.is
    ): () => void {
      if (typeof selector !== "function") {
        throw new TypeError("Store selector must be a function");
      }
      if (typeof listener !== "function") {
        throw new TypeError("Store slice listener must be a function");
      }
      if (typeof equalityFn !== "function") {
        throw new TypeError("Store equalityFn must be a function");
      }
      let currentSlice = selector(state);
      return subscribe((nextState) => {
        const nextSlice = selector(nextState);
        if (!equalityFn(nextSlice, currentSlice)) {
          const prevSlice = currentSlice;
          currentSlice = nextSlice;
          listener(nextSlice, prevSlice);
        }
      });
    },

    reset(): TState {
      const next = deepClone(initialSnapshot);
      if (
        customEqualityFn
          ? customEqualityFn(next, state)
          : areStoreValuesEqual(next, state)
      ) {
        return state;
      }
      return commit(next);
    },

    destroy(): void {
      listeners.clear();
    }
  };
}
