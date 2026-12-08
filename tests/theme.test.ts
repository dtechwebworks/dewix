import { describe, expect, it, vi } from "vitest";
import {
  createTheme,
  createThemeManager,
  darkTheme,
  formatShadowCss,
  lightTheme
} from "../src/theme/index.js";

describe("theme", () => {
  it("provides built-in light and dark themes with complete design tokens", () => {
    expect(lightTheme.mode).toBe("light");
    expect(darkTheme.mode).toBe("dark");
    expect(lightTheme.tokens.colors.background).toBe("#ffffff");
    expect(darkTheme.tokens.colors.background).toBe("#0f172a");
    expect(lightTheme.tokens.spacing.md).toBe(16);
    expect(lightTheme.tokens.borders.radius.md).toBe(8);
    expect(lightTheme.tokens.typography.fontSize.md).toBe(16);
    expect(lightTheme.tokens.shadows.md.elevation).toBe(4);
    expect(formatShadowCss(lightTheme.tokens.shadows.none)).toBe("none");
    expect(formatShadowCss(lightTheme.tokens.shadows.sm)).toContain("1px");
  });

  it("creates light, dark, and custom themes from preset names or config objects", () => {
    const dark = createTheme("dark");
    expect(dark.name).toBe("dark");
    expect(dark.mode).toBe("dark");
    expect(dark.tokens).toEqual(darkTheme.tokens);
    dark.tokens.colors.primary = "#000000";
    expect(darkTheme.tokens.colors.primary).toBe("#3b82f6");

    const light = createTheme("light");
    expect(light.name).toBe("light");
    expect(light.mode).toBe("light");
    expect(light.tokens).toEqual(lightTheme.tokens);

    const midnight = createTheme("dark", {
      name: "midnight",
      tokens: { colors: { primary: "#818cf8" } }
    });
    expect(midnight.name).toBe("midnight");
    expect(midnight.mode).toBe("dark");
    expect(midnight.tokens.colors.primary).toBe("#818cf8");
    expect(midnight.tokens.colors.background).toBe(darkTheme.tokens.colors.background);

    const namedCustom = createTheme("sunset", {
      mode: "dark",
      tokens: { colors: { primary: "#f97316" } }
    });
    expect(namedCustom.name).toBe("sunset");
    expect(namedCustom.mode).toBe("dark");
    expect(namedCustom.tokens.colors.primary).toBe("#f97316");

    const clonedBase = createTheme("slate", darkTheme);
    expect(clonedBase.name).toBe("slate");
    expect(clonedBase.mode).toBe("dark");
    expect(clonedBase.tokens).toEqual(darkTheme.tokens);

    const fromBaseArg = createTheme({ name: "aqua" }, darkTheme);
    expect(fromBaseArg.name).toBe("aqua");
    expect(fromBaseArg.mode).toBe("dark");
    expect(fromBaseArg.tokens.colors.background).toBe(darkTheme.tokens.colors.background);

    expect(() => createTheme("" as "light")).toThrow(/non-empty string/);
    expect(() => createTheme("unknown" as "light")).toThrow(/Unknown built-in theme/);
    expect(() => createTheme({} as { name: string })).toThrow(/non-empty string name/);
  });

  it("supports switching, toggling, custom themes, and token lookup", () => {
    const manager = createThemeManager();
    expect(manager.getName()).toBe("light");

    const listener = vi.fn();
    const unsub = manager.subscribe(listener);

    manager.set("dark");
    expect(manager.getName()).toBe("dark");
    expect(manager.getToken<string>("colors.background")).toBe("#0f172a");
    expect(listener).toHaveBeenCalledTimes(1);

    const { toggle } = manager;
    toggle();
    expect(manager.getName()).toBe("light");
    expect(listener).toHaveBeenCalledTimes(2);

    const brandTheme = createTheme({
      name: "brand",
      mode: "light",
      tokens: {
        colors: { primary: "#7c3aed" },
        spacing: { md: 20 }
      }
    });
    manager.register(brandTheme);
    expect(manager.list()).toContain("brand");

    manager.set("brand");
    expect(manager.getToken<string>("colors.primary")).toBe("#7c3aed");
    expect(manager.getToken<number>("spacing.md")).toBe(20);
    expect(manager.getToken<number>("spacing.sm")).toBe(8);
    expect(manager.getToken<number>("typography.fontSize.lg")).toBe(18);
    expect(manager.getToken<number>("borders.radius.md")).toBe(8);
    expect(manager.getToken<number>("shadows.md.elevation")).toBe(4);

    const inlineTheme = createTheme("inline-dark", {
      mode: "dark",
      tokens: { colors: { primary: "#14b8a6" } }
    });
    manager.set(inlineTheme);
    expect(manager.getName()).toBe("inline-dark");
    expect(manager.has("inline-dark")).toBe(true);
    expect(manager.unregister("brand")).toBe(true);

    unsub();
  });

  it("throws meaningful errors on unknown or active theme removal", () => {
    const manager = createThemeManager();
    expect(() => manager.set("missing")).toThrow(/not registered/);
    expect(() => manager.unregister("light")).toThrow(/currently active/);
    expect(() =>
      manager.subscribe("not-a-fn" as unknown as () => void)
    ).toThrow(TypeError);
  });

  it("formats shadow CSS with opacity RGBA conversion and returns none for zero/negative opacity", () => {
    expect(formatShadowCss(lightTheme.tokens.shadows.sm)).toBe(
      "0px 1px 2px 0px rgba(15, 23, 42, 0.08)"
    );
    expect(
      formatShadowCss({
        offsetX: 1,
        offsetY: 2,
        blurRadius: 6,
        spreadRadius: 0,
        color: "#abc",
        opacity: 0.5,
        elevation: 2
      })
    ).toBe("1px 2px 6px 0px rgba(170, 187, 204, 0.5)");
    expect(
      formatShadowCss({
        offsetX: 0,
        offsetY: 4,
        blurRadius: 10,
        spreadRadius: 0,
        color: "#000000",
        opacity: 0,
        elevation: 2
      })
    ).toBe("none");
    expect(
      formatShadowCss({
        offsetX: 0,
        offsetY: 4,
        blurRadius: 10,
        spreadRadius: 0,
        color: "#000000",
        opacity: -0.2,
        elevation: 2
      })
    ).toBe("none");
  });

  it("supports setToken and updateTokens with registry sync, immutability, and subscriber notifications", () => {
    const manager = createThemeManager({ initialTheme: "light" });
    const listener = vi.fn();
    const unsub = manager.subscribe(listener);

    // 1. Update individual color token via dot notation
    const afterSet = manager.setToken("colors.primary", "#ff0055");
    expect(afterSet.tokens.colors.primary).toBe("#ff0055");
    expect(afterSet.tokens.colors.background).toBe(
      lightTheme.tokens.colors.background
    );
    expect(manager.getToken<string>("colors.primary")).toBe("#ff0055");
    expect(lightTheme.tokens.colors.primary).toBe("#2563eb");

    // Subscriber receives (nextTheme, prevTheme)
    expect(listener).toHaveBeenCalledTimes(1);
    const [firstNext, firstPrev] = listener.mock.calls[0] as [
      typeof afterSet,
      typeof afterSet
    ];
    expect(firstPrev.tokens.colors.primary).toBe("#2563eb");
    expect(firstNext.tokens.colors.primary).toBe("#ff0055");

    // Mutating returned theme or subscriber payloads does not mutate internal state
    afterSet.tokens.colors.primary = "#000000";
    firstNext.tokens.colors.secondary = "#000000";
    expect(manager.getToken<string>("colors.primary")).toBe("#ff0055");
    expect(manager.getToken<string>("colors.secondary")).toBe(
      lightTheme.tokens.colors.secondary
    );

    // 2. Update multiple nested tokens via updateTokens without clobbering siblings
    const patch = {
      colors: { accent: "#10b981" },
      spacing: { md: 24 },
      typography: { fontSize: { lg: 20 } },
      shadows: { sm: { opacity: 0.2 } }
    };
    const afterPatch = manager.updateTokens(patch);
    patch.colors.accent = "#mutated";
    expect(afterPatch.tokens.colors.accent).toBe("#10b981");
    expect(afterPatch.tokens.colors.primary).toBe("#ff0055");
    expect(afterPatch.tokens.spacing.md).toBe(24);
    expect(afterPatch.tokens.spacing.sm).toBe(lightTheme.tokens.spacing.sm);
    expect(afterPatch.tokens.typography.fontSize.lg).toBe(20);
    expect(afterPatch.tokens.typography.fontSize.md).toBe(
      lightTheme.tokens.typography.fontSize.md
    );
    expect(afterPatch.tokens.shadows.sm.opacity).toBe(0.2);
    expect(afterPatch.tokens.shadows.sm.blurRadius).toBe(
      lightTheme.tokens.shadows.sm.blurRadius
    );
    expect(listener).toHaveBeenCalledTimes(2);

    // 3. Registry synchronization persists across theme switches
    const registeredLight = manager.getTheme("light");
    expect(registeredLight?.tokens.colors.primary).toBe("#ff0055");
    expect(registeredLight?.tokens.colors.accent).toBe("#10b981");

    manager.set("dark");
    expect(manager.getName()).toBe("dark");
    manager.set("light");
    expect(manager.getToken<string>("colors.primary")).toBe("#ff0055");
    expect(manager.getToken<number>("spacing.md")).toBe(24);

    unsub();
  });

  it("rejects invalid paths, malformed structures, invalid values, and unsafe keys in setToken and updateTokens", () => {
    const manager = createThemeManager({ initialTheme: "light" });
    const listener = vi.fn();
    manager.subscribe(listener);

    // Invalid paths
    expect(() => manager.setToken("", "#fff")).toThrow(/non-empty string/);
    expect(() => manager.setToken("colors..primary", "#fff")).toThrow(
      /Invalid token path/
    );
    expect(() => manager.setToken("colors.", "#fff")).toThrow(
      /Invalid token path/
    );
    expect(() => manager.setToken("unknownGroup.foo", "#fff")).toThrow(
      /Unknown theme token group/
    );
    expect(() => manager.setToken("colors.primary.nested", "#fff")).toThrow(
      /Cannot traverse/
    );

    // Unsafe keys in paths and patches
    expect(() => manager.setToken("__proto__.polluted", "x")).toThrow(
      /Unsafe token key/
    );
    expect(() => manager.setToken("colors.__proto__", "x")).toThrow(
      /Unsafe token key/
    );
    expect(() => manager.setToken("colors.constructor", "x")).toThrow(
      /Unsafe token key/
    );
    expect(() => manager.setToken("colors.prototype", "x")).toThrow(
      /Unsafe token key/
    );

    const unsafePatch = JSON.parse(
      '{"colors":{"__proto__":{"polluted":true}}}'
    ) as Record<string, unknown>;
    expect(() => manager.updateTokens(unsafePatch)).toThrow(/Unsafe token key/);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    // Invalid values and malformed structures
    expect(() => manager.setToken("colors.primary", undefined)).toThrow(
      TypeError
    );
    expect(() => manager.setToken("colors.primary", 123)).toThrow(TypeError);
    expect(() => manager.setToken("colors", "red")).toThrow(TypeError);
    expect(() => manager.setToken("spacing.md", "16px")).toThrow(TypeError);
    expect(() => manager.setToken("spacing.md", Number.NaN)).toThrow(TypeError);
    expect(() => manager.setToken("shadows.sm.opacity", "high")).toThrow(
      TypeError
    );

    expect(() =>
      manager.updateTokens(null as unknown as Record<string, unknown>)
    ).toThrow(TypeError);
    expect(() =>
      manager.updateTokens({ unknownGroup: {} } as Record<string, unknown>)
    ).toThrow(/Unknown theme token group/);
    expect(() =>
      manager.updateTokens({ colors: null as unknown as Record<string, string> })
    ).toThrow(TypeError);
    expect(() =>
      manager.updateTokens({
        typography: { fontSize: { md: "16px" as unknown as number } }
      })
    ).toThrow(TypeError);

    // State remained clean and no failed call notified subscribers
    expect(manager.getToken<string>("colors.primary")).toBe(
      lightTheme.tokens.colors.primary
    );
    expect(listener).not.toHaveBeenCalled();
  });

  it("validates createTheme, createThemeManager, register, and set consistently without mutating on failure", () => {
    // 1. createTheme validates name, overrides.name, mode, tokens, baseTheme, and unsafe keys
    expect(() => createTheme("  " as "light")).toThrow(/non-empty string/);
    expect(() => createTheme("__proto__" as "light")).toThrow(
      /Unsafe theme name/
    );
    expect(() => createTheme("constructor", { mode: "dark" })).toThrow(
      /Unsafe theme name/
    );
    expect(() => createTheme("dark", { name: "   " })).toThrow(
      /non-empty string/
    );
    expect(() => createTheme("dark", { name: "prototype" })).toThrow(
      /Unsafe theme name/
    );
    expect(() =>
      createTheme("dark", { mode: "neon" as "dark" })
    ).toThrow(/Invalid theme mode/);
    expect(() =>
      createTheme("dark", { tokens: "invalid" as unknown as Record<string, unknown> })
    ).toThrow(TypeError);
    expect(() =>
      createTheme("dark", {
        tokens: { colors: { primary: 123 as unknown as string } }
      })
    ).toThrow(TypeError);
    expect(() =>
      createTheme("dark", {
        tokens: JSON.parse('{"colors":{"__proto__":{"polluted":true}}}')
      })
    ).toThrow(/Unsafe token key/);
    expect(() =>
      createTheme({ name: "ocean" }, { name: "bad" } as unknown as typeof darkTheme)
    ).toThrow();
    expect(() =>
      createTheme("slate", {
        name: "bad",
        mode: "dark",
        tokens: {
          colors: { primary: 42 },
          typography: lightTheme.tokens.typography,
          spacing: lightTheme.tokens.spacing,
          borders: lightTheme.tokens.borders,
          shadows: lightTheme.tokens.shadows
        }
      } as unknown as typeof darkTheme)
    ).toThrow(TypeError);

    // 2. Normalizes names and preserves custom keys/scales and negative shadow offsets/spreadRadius
    const customMinimal = {
      name: "  custom-minimal  ",
      mode: "dark" as const,
      tokens: {
        colors: { brandOnly: "#22d3ee" },
        typography: {
          fontFamily: { display: "Inter, sans-serif" },
          fontSize: { body: 15 },
          fontWeight: { regular: 400 },
          lineHeight: { normal: 1.5 }
        },
        spacing: { unit: 6, giant: 96 },
        borders: { radius: { pill: 999 }, width: { hairline: 0.5 } },
        shadows: {
          floating: {
            offsetX: -4,
            offsetY: -2,
            blurRadius: 12,
            spreadRadius: -3,
            color: "#000000",
            opacity: 0.3,
            elevation: 6
          }
        }
      }
    };

    const manager = createThemeManager({
      themes: [customMinimal as unknown as typeof darkTheme],
      initialTheme: "  custom-minimal  "
    });
    expect(manager.getName()).toBe("custom-minimal");
    expect(manager.getToken<string>("colors.brandOnly")).toBe("#22d3ee");
    expect(manager.getToken<number>("spacing.giant")).toBe(96);
    expect(manager.getToken<number>("shadows.floating.offsetX")).toBe(-4);
    expect(manager.getToken<number>("shadows.floating.spreadRadius")).toBe(-3);

    // 3. createThemeManager rejects malformed options.themes / initialTheme
    expect(() =>
      createThemeManager({
        themes: "not-an-array" as unknown as Array<typeof darkTheme>
      })
    ).toThrow(TypeError);
    expect(() =>
      createThemeManager({
        themes: [{ name: "broken" } as unknown as typeof darkTheme]
      })
    ).toThrow(/Invalid theme mode/);
    expect(() => createThemeManager({ initialTheme: "   " })).toThrow(
      /non-empty string/
    );
    expect(() => createThemeManager({ initialTheme: "__proto__" })).toThrow(
      /Unsafe theme name/
    );

    // 4. register() and set(themeObject) validate fully and never mutate on error
    const listener = vi.fn();
    manager.subscribe(listener);

    expect(() =>
      manager.register({ name: "bad", mode: "light" } as unknown as typeof darkTheme)
    ).toThrow(TypeError);
    expect(() =>
      manager.register({
        name: "bad-shadow",
        mode: "light",
        tokens: {
          ...lightTheme.tokens,
          shadows: {
            ...lightTheme.tokens.shadows,
            sm: {
              ...lightTheme.tokens.shadows.sm,
              opacity: "invalid" as unknown as number
            }
          }
        }
      })
    ).toThrow(TypeError);
    expect(manager.has("bad")).toBe(false);
    expect(manager.has("bad-shadow")).toBe(false);

    expect(() =>
      manager.set({
        name: "partial",
        mode: "light",
        tokens: { colors: { primary: "#000" } }
      } as unknown as typeof darkTheme)
    ).toThrow(TypeError);
    expect(() =>
      manager.set({
        name: "unsafe-obj",
        mode: "dark",
        tokens: JSON.parse(
          JSON.stringify(darkTheme.tokens).replace(
            '"primary":"#3b82f6"',
            '"primary":"#3b82f6","__proto__":{"polluted":true}'
          )
        )
      })
    ).toThrow(/Unsafe token key/);
    expect(manager.has("partial")).toBe(false);
    expect(manager.has("unsafe-obj")).toBe(false);
    expect(manager.getName()).toBe("custom-minimal");
    expect(listener).not.toHaveBeenCalled();

    // Registering with whitespace trims name cleanly
    const spaced = { ...createTheme("dark"), name: "  trimmed-dark  " };
    manager.register(spaced);
    expect(manager.has("trimmed-dark")).toBe(true);
    manager.set("  trimmed-dark  ");
    expect(manager.getName()).toBe("trimmed-dark");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("deep-clones getToken results and freezes built-in presets independently", () => {
    // Built-in presets are deeply frozen and do not share nested objects
    expect(Object.isFrozen(lightTheme)).toBe(true);
    expect(Object.isFrozen(lightTheme.tokens.colors)).toBe(true);
    expect(Object.isFrozen(darkTheme.tokens.shadows.sm)).toBe(true);
    expect(lightTheme.tokens.typography).not.toBe(darkTheme.tokens.typography);
    expect(lightTheme.tokens.spacing).not.toBe(darkTheme.tokens.spacing);
    expect(lightTheme.tokens.borders).not.toBe(darkTheme.tokens.borders);

    expect(() => {
      (lightTheme.tokens.colors as Record<string, string>).primary = "#000000";
    }).toThrow(TypeError);
    expect(() => {
      (darkTheme.tokens.spacing as Record<string, number>).md = 999;
    }).toThrow(TypeError);

    // createTheme and createThemeManager work cleanly with frozen presets and return mutable clones
    const clonedLight = createTheme("light");
    expect(Object.isFrozen(clonedLight)).toBe(false);
    clonedLight.tokens.colors.primary = "#111111";
    expect(lightTheme.tokens.colors.primary).toBe("#2563eb");

    const manager = createThemeManager({ initialTheme: "light" });
    const listener = vi.fn();
    manager.subscribe(listener);

    // Modifying objects returned by getToken cannot mutate active theme or registry
    const colorsCopy = manager.getToken<Record<string, string>>("colors");
    expect(colorsCopy).toBeDefined();
    colorsCopy!.primary = "#000000";
    expect(manager.getToken<string>("colors.primary")).toBe("#2563eb");
    expect(manager.getTheme("light")?.tokens.colors.primary).toBe("#2563eb");

    const shadowCopy = manager.getToken<{ opacity: number }>("shadows.sm");
    shadowCopy!.opacity = 0.99;
    expect(manager.getToken<number>("shadows.sm.opacity")).toBe(0.08);

    // Missing or invalid paths still return undefined
    expect(manager.getToken("colors.missing")).toBeUndefined();
    expect(manager.getToken("colors.__proto__")).toBeUndefined();
    expect(listener).not.toHaveBeenCalled();
  });

  it("normalizes unregister names, skips duplicate set notifications, and syncs active register calls", () => {
    const brand = createTheme("brand", {
      mode: "light",
      tokens: { colors: { primary: "#7c3aed" } }
    });
    const manager = createThemeManager({
      initialTheme: "light",
      themes: [brand]
    });

    const listener = vi.fn();
    manager.subscribe(listener);

    // unregister trims whitespace and protects active theme
    expect(() => manager.unregister("  light  ")).toThrow(/currently active/);
    expect(() => manager.unregister("  ")).toThrow(/non-empty string/);
    expect(() => manager.unregister("__proto__")).toThrow(/Unsafe theme name/);
    expect(manager.unregister("  brand  ")).toBe(true);
    expect(manager.has("brand")).toBe(false);

    // set() skips notifications when setting the identical active theme
    manager.set("light");
    manager.set("  light  ");
    manager.set(createTheme("light"));
    expect(listener).not.toHaveBeenCalled();

    // set() notifies when active theme name matches but contents differ
    const modifiedLight = createTheme("light", {
      tokens: { colors: { primary: "#1d4ed8" } }
    });
    manager.set(modifiedLight);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(manager.getToken<string>("colors.primary")).toBe("#1d4ed8");

    // register() with identical active theme contents skips notification
    manager.register(createTheme("light", { tokens: { colors: { primary: "#1d4ed8" } } }));
    expect(listener).toHaveBeenCalledTimes(1);

    // register() with changed active theme contents updates activeTheme, registry, and notifies
    const updatedActive = createTheme("light", {
      tokens: { colors: { primary: "#0f766e" } }
    });
    manager.register(updatedActive);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(manager.getToken<string>("colors.primary")).toBe("#0f766e");
    expect(manager.getTheme("light")?.tokens.colors.primary).toBe("#0f766e");
    const [nextTheme, prevTheme] = listener.mock.calls[1] as [
      typeof updatedActive,
      typeof updatedActive
    ];
    expect(prevTheme.tokens.colors.primary).toBe("#1d4ed8");
    expect(nextTheme.tokens.colors.primary).toBe("#0f766e");
  });

  it("supports canonical getThemeValue, setThemeValue, and updateTheme and keeps deprecated aliases equivalent", () => {
    const manager = createThemeManager({ initialTheme: "light" });
    const listener = vi.fn();
    const unsub = manager.subscribe(listener);

    // 1. getThemeValue returns cloned typed values and undefined for missing paths
    const primary = manager.getThemeValue<string>("colors.primary");
    expect(primary).toBe(lightTheme.tokens.colors.primary);
    expect(manager.getToken<string>("colors.primary")).toBe(primary);
    expect(manager.getThemeValue("colors.doesNotExist")).toBeUndefined();

    const colorsSnapshot = manager.getThemeValue<{ primary: string }>("colors");
    expect(colorsSnapshot?.primary).toBe(lightTheme.tokens.colors.primary);
    if (colorsSnapshot) {
      colorsSnapshot.primary = "#000000";
    }
    expect(manager.getThemeValue<string>("colors.primary")).toBe(
      lightTheme.tokens.colors.primary
    );

    // 2. setThemeValue updates value, notifies subscribers, syncs registry, and matches setToken
    const afterSet = manager.setThemeValue("colors.primary", "#2563eb");
    expect(afterSet.tokens.colors.primary).toBe("#2563eb");
    expect(manager.getThemeValue<string>("colors.primary")).toBe("#2563eb");
    expect(manager.getToken<string>("colors.primary")).toBe("#2563eb");
    expect(manager.getTheme("light")?.tokens.colors.primary).toBe("#2563eb");
    expect(listener).toHaveBeenCalledTimes(1);

    // Deprecated setToken delegates to the same behavior
    manager.setToken("colors.accent", "#f59e0b");
    expect(manager.getThemeValue<string>("colors.accent")).toBe("#f59e0b");
    expect(listener).toHaveBeenCalledTimes(2);

    // 3. updateTheme deep-merges patch, notifies subscribers, and matches updateTokens
    const afterUpdate = manager.updateTheme({
      colors: { secondary: "#64748b" },
      spacing: { lg: 32 },
      shadows: { sm: { opacity: 0.25 } }
    });
    expect(afterUpdate.tokens.colors.secondary).toBe("#64748b");
    expect(afterUpdate.tokens.colors.primary).toBe("#2563eb");
    expect(afterUpdate.tokens.spacing.lg).toBe(32);
    expect(afterUpdate.tokens.shadows.sm.opacity).toBe(0.25);
    expect(afterUpdate.tokens.shadows.sm.blurRadius).toBe(
      lightTheme.tokens.shadows.sm.blurRadius
    );
    expect(manager.getThemeValue<number>("spacing.lg")).toBe(32);
    expect(listener).toHaveBeenCalledTimes(3);

    // Deprecated updateTokens delegates to the same behavior
    manager.updateTokens({ spacing: { xl: 48 } });
    expect(manager.getThemeValue<number>("spacing.xl")).toBe(48);
    expect(listener).toHaveBeenCalledTimes(4);

    // 4. Validation on canonical methods matches deprecated aliases
    expect(() => manager.setThemeValue("", "#fff")).toThrow(/non-empty string/);
    expect(() => manager.setThemeValue("colors.__proto__", "x")).toThrow(
      /Unsafe token key/
    );
    expect(() => manager.setThemeValue("spacing.md", "16px")).toThrow(TypeError);
    expect(() =>
      manager.updateTheme({ unknownGroup: {} } as Record<string, unknown>)
    ).toThrow(/Unknown theme token group/);
    expect(listener).toHaveBeenCalledTimes(4);

    unsub();
  });
});
