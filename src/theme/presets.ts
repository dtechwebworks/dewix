import type {
  ThemeBorders,
  ThemeDefinition,
  ThemeShadows,
  ThemeSpacing,
  ThemeTypography
} from "./types.js";

function createSharedTypography(): ThemeTypography {
  return {
    fontFamily: {
      sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    },
    fontSize: {
      xs: 12,
      sm: 14,
      md: 16,
      lg: 18,
      xl: 20,
      "2xl": 24
    },
    fontWeight: {
      regular: 400,
      medium: 500,
      semibold: 600,
      bold: 700
    },
    lineHeight: {
      tight: 1.25,
      normal: 1.5,
      relaxed: 1.75
    }
  };
}

function createSharedSpacing(): ThemeSpacing {
  return {
    none: 0,
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    "2xl": 48
  };
}

function createSharedBorders(): ThemeBorders {
  return {
    radius: {
      none: 0,
      sm: 4,
      md: 8,
      lg: 12,
      full: 9999
    },
    width: {
      none: 0,
      thin: 1,
      medium: 2,
      thick: 4
    }
  };
}

function createLightShadows(): ThemeShadows {
  return {
    none: {
      offsetX: 0,
      offsetY: 0,
      blurRadius: 0,
      spreadRadius: 0,
      color: "#000000",
      opacity: 0,
      elevation: 0
    },
    sm: {
      offsetX: 0,
      offsetY: 1,
      blurRadius: 2,
      spreadRadius: 0,
      color: "#0f172a",
      opacity: 0.08,
      elevation: 1
    },
    md: {
      offsetX: 0,
      offsetY: 4,
      blurRadius: 8,
      spreadRadius: -1,
      color: "#0f172a",
      opacity: 0.12,
      elevation: 4
    },
    lg: {
      offsetX: 0,
      offsetY: 10,
      blurRadius: 20,
      spreadRadius: -3,
      color: "#0f172a",
      opacity: 0.16,
      elevation: 8
    }
  };
}

function createDarkShadows(): ThemeShadows {
  const base = createLightShadows();
  return {
    none: { ...base.none },
    sm: { ...base.sm, color: "#000000", opacity: 0.25 },
    md: { ...base.md, color: "#000000", opacity: 0.35 },
    lg: { ...base.lg, color: "#000000", opacity: 0.45 }
  };
}

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== "object") {
    return value;
  }
  for (const prop of Object.values(value as Record<string, unknown>)) {
    deepFreeze(prop);
  }
  return Object.freeze(value);
}

export const lightTheme: ThemeDefinition = deepFreeze({
  name: "light",
  mode: "light",
  tokens: {
    colors: {
      primary: "#2563eb",
      primaryForeground: "#ffffff",
      secondary: "#475569",
      secondaryForeground: "#ffffff",
      background: "#ffffff",
      surface: "#f8fafc",
      surfaceAlt: "#f1f5f9",
      text: "#0f172a",
      textMuted: "#64748b",
      border: "#e2e8f0",
      error: "#dc2626",
      warning: "#d97706",
      success: "#16a34a",
      info: "#0284c7"
    },
    typography: createSharedTypography(),
    spacing: createSharedSpacing(),
    borders: createSharedBorders(),
    shadows: createLightShadows()
  }
});

export const darkTheme: ThemeDefinition = deepFreeze({
  name: "dark",
  mode: "dark",
  tokens: {
    colors: {
      primary: "#3b82f6",
      primaryForeground: "#ffffff",
      secondary: "#94a3b8",
      secondaryForeground: "#0f172a",
      background: "#0f172a",
      surface: "#1e293b",
      surfaceAlt: "#334155",
      text: "#f8fafc",
      textMuted: "#94a3b8",
      border: "#334155",
      error: "#ef4444",
      warning: "#f59e0b",
      success: "#22c55e",
      info: "#38bdf8"
    },
    typography: createSharedTypography(),
    spacing: createSharedSpacing(),
    borders: createSharedBorders(),
    shadows: createDarkShadows()
  }
});
