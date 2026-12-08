import type { DeepPartial } from "../utils/index.js";

export type ThemeMode = "light" | "dark";

export interface ThemeColors {
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  border: string;
  error: string;
  warning: string;
  success: string;
  info: string;
  [key: string]: string;
}

export interface ThemeTypography {
  fontFamily: {
    sans: string;
    mono: string;
    [key: string]: string;
  };
  fontSize: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    "2xl": number;
    [key: string]: number;
  };
  fontWeight: {
    regular: number;
    medium: number;
    semibold: number;
    bold: number;
    [key: string]: number;
  };
  lineHeight: {
    tight: number;
    normal: number;
    relaxed: number;
    [key: string]: number;
  };
}

export interface ThemeSpacing {
  none: number;
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  "2xl": number;
  [key: string]: number;
}

export interface ThemeBorders {
  radius: {
    none: number;
    sm: number;
    md: number;
    lg: number;
    full: number;
    [key: string]: number;
  };
  width: {
    none: number;
    thin: number;
    medium: number;
    thick: number;
    [key: string]: number;
  };
}

export interface ShadowToken {
  offsetX: number;
  offsetY: number;
  blurRadius: number;
  spreadRadius: number;
  color: string;
  opacity: number;
  elevation: number;
}

export interface ThemeShadows {
  none: ShadowToken;
  sm: ShadowToken;
  md: ShadowToken;
  lg: ShadowToken;
  [key: string]: ShadowToken;
}

export interface ThemeTokens {
  colors: ThemeColors;
  typography: ThemeTypography;
  spacing: ThemeSpacing;
  borders: ThemeBorders;
  shadows: ThemeShadows;
}

export interface ThemeDefinition {
  name: string;
  mode: ThemeMode;
  tokens: ThemeTokens;
}

export interface ThemeInput {
  name: string;
  mode?: ThemeMode;
  tokens?: DeepPartial<ThemeTokens>;
}

export interface ThemeOverrides {
  name?: string;
  mode?: ThemeMode;
  tokens?: DeepPartial<ThemeTokens>;
}

export type ThemeListener = (
  nextTheme: ThemeDefinition,
  prevTheme: ThemeDefinition
) => void;

export interface ThemeManagerOptions {
  initialTheme?: string;
  themes?: ThemeDefinition[];
}

export interface ThemeManager {
  get: () => ThemeDefinition;
  getName: () => string;
  set: (nameOrTheme: string | ThemeDefinition) => ThemeDefinition;
  toggle: () => ThemeDefinition;
  register: (theme: ThemeDefinition) => void;
  unregister: (name: string) => boolean;
  has: (name: string) => boolean;
  list: () => string[];
  getTheme: (name: string) => ThemeDefinition | undefined;
  getThemeValue: <T = unknown>(path: string) => T | undefined;
  setThemeValue: (path: string, value: unknown) => ThemeDefinition;
  updateTheme: (patch: DeepPartial<ThemeTokens>) => ThemeDefinition;
  /** @deprecated Use `getThemeValue()` instead. */
  getToken: <T = unknown>(path: string) => T | undefined;
  /** @deprecated Use `setThemeValue()` instead. */
  setToken: (path: string, value: unknown) => ThemeDefinition;
  /** @deprecated Use `updateTheme()` instead. */
  updateTokens: (patch: DeepPartial<ThemeTokens>) => ThemeDefinition;
  subscribe: (listener: ThemeListener) => () => void;
}
