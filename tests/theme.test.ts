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
});
