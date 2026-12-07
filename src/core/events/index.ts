export type EventMap = object;

export type EventListener<TPayload = unknown> = (payload: TPayload) => void;

type EmitArgs<TEvents extends EventMap, K extends keyof TEvents> = [
  TEvents[K]
] extends [void]
  ? [payload?: TEvents[K]]
  : undefined extends TEvents[K]
    ? [payload?: TEvents[K]]
    : [payload: TEvents[K]];

export interface EventEmitter<
  TEvents extends EventMap = Record<string, unknown>
> {
  on: <K extends keyof TEvents>(
    event: K,
    listener: EventListener<TEvents[K]>
  ) => () => void;
  once: <K extends keyof TEvents>(
    event: K,
    listener: EventListener<TEvents[K]>
  ) => () => void;
  off: <K extends keyof TEvents>(
    event: K,
    listener?: EventListener<TEvents[K]>
  ) => void;
  emit: <K extends keyof TEvents>(
    event: K,
    ...args: EmitArgs<TEvents, K>
  ) => boolean;
  listenerCount: <K extends keyof TEvents>(event: K) => number;
  eventNames: () => Array<keyof TEvents>;
  clear: () => void;
}

/**
 * Creates a strictly typed, framework-independent publish/subscribe event emitter.
 */
export function createEventEmitter<
  TEvents extends EventMap = Record<string, unknown>
>(): EventEmitter<TEvents> {
  const registry = new Map<keyof TEvents, Set<EventListener<never>>>();
  const wrappedToOriginal = new WeakMap<
    EventListener<never>,
    EventListener<never>
  >();

  const getOrCreateSet = <K extends keyof TEvents>(
    event: K
  ): Set<EventListener<TEvents[K]>> => {
    let set = registry.get(event);
    if (!set) {
      set = new Set();
      registry.set(event, set);
    }
    return set as unknown as Set<EventListener<TEvents[K]>>;
  };

  const off = <K extends keyof TEvents>(
    event: K,
    listener?: EventListener<TEvents[K]>
  ): void => {
    if (listener !== undefined && typeof listener !== "function") {
      throw new TypeError("Event listener must be a function");
    }
    const listeners = registry.get(event);
    if (!listeners) {
      return;
    }
    if (listener === undefined) {
      registry.delete(event);
      return;
    }
    const typedListeners = listeners as unknown as Set<EventListener<TEvents[K]>>;
    typedListeners.delete(listener);
    for (const entry of Array.from(listeners)) {
      if (
        wrappedToOriginal.get(entry) ===
        (listener as unknown as EventListener<never>)
      ) {
        listeners.delete(entry);
      }
    }
    if (listeners.size === 0) {
      registry.delete(event);
    }
  };

  const on = <K extends keyof TEvents>(
    event: K,
    listener: EventListener<TEvents[K]>
  ): (() => void) => {
    if (typeof listener !== "function") {
      throw new TypeError("Event listener must be a function");
    }
    const listeners = getOrCreateSet(event);
    listeners.add(listener);
    return () => {
      off(event, listener);
    };
  };

  const once = <K extends keyof TEvents>(
    event: K,
    listener: EventListener<TEvents[K]>
  ): (() => void) => {
    if (typeof listener !== "function") {
      throw new TypeError("Event listener must be a function");
    }
    const wrapped: EventListener<TEvents[K]> = (payload) => {
      off(event, wrapped);
      listener(payload);
    };
    wrappedToOriginal.set(
      wrapped as unknown as EventListener<never>,
      listener as unknown as EventListener<never>
    );
    return on(event, wrapped);
  };

  return {
    on,
    once,
    off,

    emit<K extends keyof TEvents>(
      event: K,
      ...args: EmitArgs<TEvents, K>
    ): boolean {
      const listeners = registry.get(event);
      if (!listeners || listeners.size === 0) {
        return false;
      }
      const payload = args[0] as TEvents[K];
      const snapshot = Array.from(listeners);
      for (const listener of snapshot) {
        if (listeners.has(listener)) {
          (listener as EventListener<TEvents[K]>)(payload);
        }
      }
      return true;
    },

    listenerCount<K extends keyof TEvents>(event: K): number {
      return registry.get(event)?.size ?? 0;
    },

    eventNames(): Array<keyof TEvents> {
      return Array.from(registry.keys());
    },

    clear(): void {
      registry.clear();
    }
  };
}
