import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_CONFIG,
  configureDewix,
  createConfigManager,
  getGlobalConfig,
  resetGlobalConfig
} from "../src/core/config/index.js";
import { createStore } from "../src/core/store/index.js";
import { createEventEmitter } from "../src/core/events/index.js";

describe("core/config", () => {
  it("merges custom config with defaults and notifies subscribers", () => {
    const config = createConfigManager({
      appName: "Custom App",
      api: { baseUrl: "https://api.example.com" }
    });

    expect(config.get("appName")).toBe("Custom App");
    expect(config.get("theme")).toBe("light");
    expect(config.get("api")).toEqual({
      baseUrl: "https://api.example.com",
      timeoutMs: DEFAULT_CONFIG.api.timeoutMs,
      headers: {}
    });

    const listener = vi.fn();
    const unsubscribe = config.subscribe(listener);

    config.set("debug", true);
    expect(config.get("debug")).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    config.update({ locale: "fr" });
    expect(config.get("locale")).toBe("fr");
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    config.reset();
    expect(config.getAll()).toEqual(DEFAULT_CONFIG);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("supports global configuration helpers", () => {
    resetGlobalConfig();
    configureDewix({ appName: "Global DEWIX", debug: true });
    expect(getGlobalConfig().appName).toBe("Global DEWIX");
    expect(getGlobalConfig().debug).toBe(true);
    resetGlobalConfig();
    expect(getGlobalConfig()).toEqual(DEFAULT_CONFIG);
  });

  it("guards unsafe keys, validates listeners, handles sibling unsubscribe, and skips no-op reset", () => {
    const config = createConfigManager();
    expect(() =>
      config.set("__proto__" as keyof typeof DEFAULT_CONFIG, "bad")
    ).toThrow(/Invalid configuration key/);
    expect(() =>
      config.set("constructor" as keyof typeof DEFAULT_CONFIG, "bad")
    ).toThrow(/Invalid configuration key/);
    expect(() =>
      config.set("prototype" as keyof typeof DEFAULT_CONFIG, "bad")
    ).toThrow(/Invalid configuration key/);

    const maliciousPatch = JSON.parse(
      '{"__proto__":{"polluted":true},"appName":"Safe"}'
    ) as Record<string, unknown>;
    config.update(maliciousPatch);
    expect(config.get("appName")).toBe("Safe");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    expect(() =>
      config.subscribe("bad" as unknown as () => void)
    ).toThrow(TypeError);

    let unsubSecond: () => void = () => undefined;
    const secondListener = vi.fn();
    const firstListener = vi.fn(() => {
      unsubSecond();
    });
    config.subscribe(firstListener);
    unsubSecond = config.subscribe(secondListener);

    config.set("debug", true);
    expect(firstListener).toHaveBeenCalledTimes(1);
    expect(secondListener).not.toHaveBeenCalled();

    // First reset changes state back to defaults -> notifies
    config.reset();
    expect(firstListener).toHaveBeenCalledTimes(2);

    // Second reset produces an equal state -> skips notification
    config.reset();
    expect(firstListener).toHaveBeenCalledTimes(2);
  });
});

describe("core/store", () => {
  it("updates state immutably and supports subscribe, select, and reset", () => {
    const store = createStore({ count: 0, user: "guest" }, { name: "counter" });
    const initialRef = store.getState();

    const listener = vi.fn();
    const sliceListener = vi.fn();
    const unsub = store.subscribe(listener);
    const unsubSlice = store.select((s) => s.count, sliceListener);

    store.setState({ count: 1 });
    expect(store.getState()).toEqual({ count: 1, user: "guest" });
    expect(store.getState()).not.toBe(initialRef);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(sliceListener).toHaveBeenCalledWith(1, 0);

    // Updating unrelated field should not trigger count slice listener
    store.setState((prev) => ({ user: `${prev.user}-1` }));
    expect(store.getState()).toEqual({ count: 1, user: "guest-1" });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(sliceListener).toHaveBeenCalledTimes(1);

    unsub();
    unsubSlice();
    store.reset();
    expect(store.getState()).toEqual({ count: 0, user: "guest" });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("supports primitive stores and replaceState", () => {
    const flagStore = createStore(false);
    flagStore.setState(true);
    expect(flagStore.getState()).toBe(true);
    flagStore.replaceState(false);
    expect(flagStore.getState()).toBe(false);
  });

  it("handles destructured methods and unsubscribing sibling listeners during updates", () => {
    const store = createStore({ count: 0, label: "a" });
    const { select, setState, destroy } = store;

    const sliceFn = vi.fn();
    const unsubSlice = select((s) => s.count, sliceFn);

    let unsubSecond: () => void = () => undefined;
    const secondFn = vi.fn();
    const firstFn = vi.fn(() => {
      unsubSecond();
    });

    store.subscribe(firstFn);
    unsubSecond = store.subscribe(secondFn);

    setState({ count: 1 });
    expect(sliceFn).toHaveBeenCalledWith(1, 0);
    expect(firstFn).toHaveBeenCalledTimes(1);
    expect(secondFn).not.toHaveBeenCalled();

    unsubSlice();
    destroy();
    setState({ count: 2 });
    expect(firstFn).toHaveBeenCalledTimes(1);
  });

  it("handles reset() for objects, arrays, and primitives without redundant notifications, plus custom equalityFn and input validation", () => {
    const objStore = createStore({ nested: { count: 0 } });
    const objListener = vi.fn();
    objStore.subscribe(objListener);

    // Already equal to initial state -> reset should not notify
    objStore.reset();
    expect(objListener).not.toHaveBeenCalled();

    objStore.setState({ nested: { count: 5 } });
    expect(objListener).toHaveBeenCalledTimes(1);
    objStore.reset();
    expect(objStore.getState()).toEqual({ nested: { count: 0 } });
    expect(objListener).toHaveBeenCalledTimes(2);
    objStore.reset();
    expect(objListener).toHaveBeenCalledTimes(2);

    const arrStore = createStore([1, 2]);
    const arrListener = vi.fn();
    arrStore.subscribe(arrListener);
    arrStore.reset();
    expect(arrListener).not.toHaveBeenCalled();
    arrStore.setState([1, 2, 3]);
    expect(arrStore.getState()).toEqual([1, 2, 3]);
    arrStore.reset();
    expect(arrStore.getState()).toEqual([1, 2]);
    expect(arrListener).toHaveBeenCalledTimes(2);

    const numStore = createStore(10);
    const numListener = vi.fn();
    numStore.subscribe(numListener);
    numStore.reset();
    expect(numListener).not.toHaveBeenCalled();
    numStore.setState(20);
    numStore.reset();
    expect(numStore.getState()).toBe(10);
    expect(numListener).toHaveBeenCalledTimes(2);

    const eqStore = createStore(
      { id: 1, meta: "a" },
      { equalityFn: (a, b) => a.id === b.id }
    );
    const eqListener = vi.fn();
    eqStore.subscribe(eqListener);
    eqStore.setState({ meta: "b" });
    expect(eqListener).not.toHaveBeenCalled();
    eqStore.setState({ id: 2 });
    expect(eqListener).toHaveBeenCalledTimes(1);

    const sliceStore = createStore({ tags: ["a", "b"] });
    const sliceListener = vi.fn();
    sliceStore.select(
      (s) => s.tags,
      sliceListener,
      (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
    );
    sliceStore.setState({ tags: ["a", "b"] });
    expect(sliceListener).not.toHaveBeenCalled();
    sliceStore.setState({ tags: ["a", "c"] });
    expect(sliceListener).toHaveBeenCalledTimes(1);

    expect(() =>
      objStore.subscribe("bad" as unknown as () => void)
    ).toThrow(TypeError);
    expect(() =>
      objStore.select(
        "bad" as unknown as (s: { nested: { count: number } }) => number,
        () => undefined
      )
    ).toThrow(TypeError);
    expect(() =>
      objStore.select(
        (s) => s.nested.count,
        "bad" as unknown as () => void
      )
    ).toThrow(TypeError);
    expect(() =>
      createStore({ a: 1 }, { equalityFn: "bad" as unknown as () => boolean })
    ).toThrow(TypeError);
  });

  it("delivers consistent snapshots on re-entrant setState, validates options/updaters, and supports replace=true", () => {
    // 1. Invalid createStore options
    expect(() =>
      createStore({ count: 0 }, null as unknown as Record<string, unknown>)
    ).toThrow(TypeError);
    expect(() =>
      createStore({ count: 0 }, [] as unknown as Record<string, unknown>)
    ).toThrow(TypeError);
    expect(() =>
      createStore({ count: 0 }, "bad" as unknown as Record<string, unknown>)
    ).toThrow(TypeError);
    expect(() =>
      createStore({ count: 0 }, { name: 123 as unknown as string })
    ).toThrow(TypeError);

    // 2. Re-entrant setState inside a subscriber keeps outer (nextState, prevState) snapshots intact
    const store = createStore({ count: 0, label: "init" });
    const sub1Calls: Array<[number, number]> = [];
    const sub2Calls: Array<[number, number]> = [];

    store.subscribe((next, prev) => {
      sub1Calls.push([next.count, prev.count]);
      if (next.count === 1) {
        store.setState({ count: 2 });
      }
    });
    store.subscribe((next, prev) => {
      sub2Calls.push([next.count, prev.count]);
    });

    store.setState({ count: 1 });
    expect(store.getState()).toEqual({ count: 2, label: "init" });
    expect(sub1Calls).toEqual([
      [1, 0],
      [2, 1]
    ]);
    // sub2 receives the inner commit (2, 1) and the unmodified outer snapshot (1, 0)
    expect(sub2Calls).toEqual([
      [2, 1],
      [1, 0]
    ]);

    // 3. Invalid updater results on object stores with replace=false throw TypeError without mutating or notifying
    const callsBeforeInvalid = sub2Calls.length;
    for (const invalid of [undefined, null, 42, "oops", [1, 2]]) {
      expect(() =>
        store.setState(invalid as unknown as { count: number })
      ).toThrow(TypeError);
    }
    expect(() =>
      store.setState((() => undefined) as unknown as () => { count: number })
    ).toThrow(TypeError);
    expect(store.getState()).toEqual({ count: 2, label: "init" });
    expect(sub2Calls.length).toBe(callsBeforeInvalid);

    // 4. replace=true and replaceState replace object state completely
    store.setState({ count: 10 } as { count: number; label: string }, true);
    expect(store.getState()).toEqual({ count: 10 });
    expect("label" in store.getState()).toBe(false);

    const nullableObjStore = createStore<{ count: number } | null>({
      count: 1
    });
    nullableObjStore.setState(null, true);
    expect(nullableObjStore.getState()).toBeNull();
    nullableObjStore.setState({ count: 5 });
    expect(nullableObjStore.getState()).toEqual({ count: 5 });
    nullableObjStore.replaceState(null);
    expect(nullableObjStore.getState()).toBeNull();
  });
});

describe("core/events", () => {
  it("registers, emits, unsubscribes, and handles once listeners", () => {
    interface Events {
      ready: void;
      themeChange: string;
      count: number;
    }

    const emitter = createEventEmitter<Events>();
    const onTheme = vi.fn();
    const onceReady = vi.fn();

    const unsubTheme = emitter.on("themeChange", onTheme);
    emitter.once("ready", onceReady);

    expect(emitter.listenerCount("themeChange")).toBe(1);
    expect(emitter.emit("ready")).toBe(true);
    expect(emitter.emit("ready")).toBe(false);
    expect(onceReady).toHaveBeenCalledTimes(1);

    emitter.emit("themeChange", "dark");
    expect(onTheme).toHaveBeenCalledWith("dark");

    unsubTheme();
    expect(emitter.emit("themeChange", "light")).toBe(false);
    expect(emitter.eventNames()).toEqual([]);
  });

  it("supports cancelling a once listener before emission", () => {
    const emitter = createEventEmitter<{ ping: number }>();
    const fn = vi.fn();
    const cancel = emitter.once("ping", fn);
    cancel();
    expect(emitter.emit("ping", 1)).toBe(false);
    expect(fn).not.toHaveBeenCalled();
  });

  it("supports destructuring, off with original once listener, and sibling removal during emit", () => {
    const { on, once, off, emit, clear, listenerCount } =
      createEventEmitter<{ msg: string }>();

    const onceHandler = vi.fn();
    once("msg", onceHandler);
    off("msg", onceHandler);
    expect(emit("msg", "skipped")).toBe(false);
    expect(onceHandler).not.toHaveBeenCalled();

    const second = vi.fn();
    const first = vi.fn(() => {
      off("msg", second);
    });
    const unsubFirst = on("msg", first);
    on("msg", second);

    expect(emit("msg", "hello")).toBe(true);
    expect(first).toHaveBeenCalledWith("hello");
    expect(second).not.toHaveBeenCalled();

    unsubFirst();
    expect(listenerCount("msg")).toBe(0);

    on("msg", second);
    clear();
    expect(listenerCount("msg")).toBe(0);
  });

  it("validates listeners, clears single events with off(event), and reports multiple eventNames", () => {
    const emitter = createEventEmitter<{ a: number; b: string; c: void }>();
    expect(() =>
      emitter.on("a", "bad" as unknown as () => void)
    ).toThrow(TypeError);
    expect(() =>
      emitter.once("a", "bad" as unknown as () => void)
    ).toThrow(TypeError);
    expect(() =>
      emitter.off("a", "bad" as unknown as () => void)
    ).toThrow(TypeError);

    const a1 = vi.fn();
    const a2 = vi.fn();
    const b1 = vi.fn();

    emitter.on("a", a1);
    emitter.on("a", a2);
    emitter.on("b", b1);

    expect(emitter.eventNames()).toEqual(["a", "b"]);
    expect(emitter.listenerCount("a")).toBe(2);

    // off(event) removes all listeners for "a" without touching "b"
    emitter.off("a");
    expect(emitter.listenerCount("a")).toBe(0);
    expect(emitter.emit("a", 1)).toBe(false);
    expect(emitter.eventNames()).toEqual(["b"]);
    expect(emitter.emit("b", "ok")).toBe(true);
    expect(b1).toHaveBeenCalledWith("ok");

    // Self-removal during dispatch
    const selfRemoving = vi.fn(() => {
      emitter.off("c", selfRemoving);
    });
    const afterSelf = vi.fn();
    emitter.on("c", selfRemoving);
    emitter.on("c", afterSelf);
    expect(emitter.emit("c")).toBe(true);
    expect(selfRemoving).toHaveBeenCalledTimes(1);
    expect(afterSelf).toHaveBeenCalledTimes(1);
    expect(emitter.listenerCount("c")).toBe(1);
  });
});
