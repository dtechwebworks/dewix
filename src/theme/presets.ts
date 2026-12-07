import type {
  ThemeBorders,
  ThemeDefinition,
  ThemeShadows,
  ThemeSpacing,
  ThemeTypography
} from "./types.js";

const sharedTypography: ThemeTypography = {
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

const sharedSpacing: ThemeSpacing = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  "2xl": 48
};

const sharedBorders: ThemeBorders = {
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

const lightShadows: ThemeShadows = {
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

const darkShadows: ThemeShadows = {
  none: { ...lightShadows.none },
  sm: { ...lightShadows.sm, color: "#000000", opacity: 0.25 },
  md: { ...lightShadows.md, color: "#000000", opacity: 0.35 },
  lg: { ...lightShadows.lg, color: "#000000", opacity: 0.45 }
};

export const lightTheme: ThemeDefinition = {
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
    typography: sharedTypography,
    spacing: sharedSpacing,
    borders: sharedBorders,
    shadows: lightShadows
  }
};

export const darkTheme: ThemeDefinition = {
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
    typography: sharedTypography,
    spacing: sharedSpacing,
    borders: sharedBorders,
    shadows: darkShadows
  }
};
