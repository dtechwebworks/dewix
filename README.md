# DEWIX Core (`dewixjs`)

A reliable, framework-independent JavaScript and TypeScript foundation library developed by **Dtech Webworks**.

`dewixjs` provides the core primitives designed to power multi-platform packages across web, Node.js, React (`react-dewix`), and React Native (`react-native-dewix`) without requiring React, React Native, or browser-only globals.

## Features

- **Configuration System**: Type-safe default and custom configuration with deep merging, updates, reset, validation hooks, and change subscriptions.
- **State Management**: Lightweight immutable-friendly stores with `getState`, `setState`, `replaceState`, `subscribe`, `select`, `reset`, and `destroy`.
- **Event System**: Strongly typed publish/subscribe emitter supporting `on`, `once`, `off`, `emit`, `listenerCount`, `eventNames`, and `clear`.
- **Theme System**: Framework-independent design tokens (`colors`, `typography`, `spacing`, `borders`, `shadows`), built-in `lightTheme` and `darkTheme`, preset/custom `createTheme`, and `createThemeManager`.
- **Utilities**: `debounce`, `throttle`, `deepClone`, `deepMerge`, object helpers (`pick`, `omit`, `getPath`, `mapValues`), string helpers, array helpers, and runtime type guards.
- **Validation**: Composable rules (`required`, `email`, `string`, `number`, `minLength`, `maxLength`, `min`, `max`, `pattern`, `oneOf`, `custom`) plus `validateValue` and `validateSchema`.
- **Internationalization (i18n)**: Locale and fallback locale management, nested dictionaries, parameter interpolation (`{{name}}` / `{name}`), `addMessages`, `setMessages`, and locale change subscriptions.
- **API Helpers**: Fetch-compatible HTTP client (`createApiClient`, `httpRequest`, `buildUrl`) with case-insensitive headers, query serialization, timeouts, `+json` content-type detection, and structured `ApiError` handling.

## Installation

```bash
npm install dewixjs
```

## Quick Start

```typescript
import { createDewix, createTheme } from "dewixjs";

const oceanTheme = createTheme("ocean", {
  mode: "dark",
  tokens: {
    colors: { primary: "#0ea5e9" }
  }
});

const app = createDewix({
  appName: "My App",
  theme: "light",
  locale: "en",
  themes: [oceanTheme],
  messages: {
    en: { welcome: "Welcome, {{name}}!" },
    es: { welcome: "¡Bienvenido, {{name}}!" }
  }
});

// State store
const counter = app.createStore({ count: 0 });
counter.subscribe((state) => {
  console.log("Count:", state.count);
});
counter.setState({ count: 1 });

// Events & theme
app.events.on("themeChange", (theme) => {
  console.log("Active theme:", theme.name, theme.tokens.colors.primary);
});
app.theme.set("dark");
app.theme.set("ocean");

// Internationalization
console.log(app.i18n.t("welcome", { name: "Dtech Webworks" }));

// Cleanup when finished
app.destroy();
```

You can also initialize `createDewix` directly with `"dark"` or a `ThemeDefinition` object:

```typescript
import { createDewix, createTheme } from "dewixjs";

const darkApp = createDewix({ theme: "dark" });
const customApp = createDewix({
  theme: createTheme("brand", {
    mode: "dark",
    tokens: { colors: { primary: "#7c3aed" } }
  })
});
```

## Subpath Exports

In addition to importing everything from `"dewixjs"`, individual modules are available via subpath exports (supporting ESM, CommonJS, and TypeScript declarations):

- `dewixjs`
- `dewixjs/utils`
- `dewixjs/theme`
- `dewixjs/validation`
- `dewixjs/i18n`
- `dewixjs/api`

## Module Usage

### Configuration (`app.config` & standalone)

```typescript
import {
  configureDewix,
  createConfigManager,
  getGlobalConfig,
  resetGlobalConfig
} from "dewixjs";

const config = createConfigManager({
  appName: "Portal",
  debug: true,
  api: { baseUrl: "https://api.example.com", timeoutMs: 5000 }
});

const unsubscribe = config.subscribe((next, prev) => {
  console.log("Config changed:", prev.theme, "->", next.theme);
});

config.set("theme", "dark");
config.update({ locale: "fr", api: { timeoutMs: 8000 } });
console.log(config.get("appName"), config.getAll());

config.reset();
unsubscribe();

// Global configuration helpers
configureDewix({ appName: "Global App" });
console.log(getGlobalConfig().appName);
resetGlobalConfig();
```

### State Management (`createStore`)

`createStore` keeps state references stable across reads (`getState()`) for `useSyncExternalStore` compatibility in React and React Native—always treat the returned state as immutable and update via `setState` or `replaceState`. For plain-object stores, `setState` performs a **shallow** top-level merge by default, so nested objects should be spread explicitly, or pass `replace = true` / call `replaceState()` to replace the entire state.

```typescript
import { createStore } from "dewixjs";

const store = createStore(
  {
    user: null as string | null,
    loggedIn: false,
    count: 0,
    preferences: { compact: false, notifications: true }
  },
  { name: "auth" }
);

const unsubAll = store.subscribe((state) => {
  console.log("State:", state);
});

const unsubSlice = store.select(
  (s) => s.loggedIn,
  (loggedIn, prevLoggedIn) => {
    console.log("Auth changed:", prevLoggedIn, "->", loggedIn);
  }
);

// Shallow merge on top-level fields
store.setState({ user: "alice", loggedIn: true });
store.setState((prev) => ({ count: prev.count + 1 }));

// Update nested objects explicitly
store.setState((prev) => ({
  preferences: { ...prev.preferences, compact: true }
}));

// Replace the entire state (replace=true or replaceState)
store.setState(
  {
    user: "bob",
    loggedIn: true,
    count: 10,
    preferences: { compact: false, notifications: false }
  },
  true
);
store.replaceState({
  user: "carol",
  loggedIn: false,
  count: 0,
  preferences: { compact: false, notifications: true }
});

// Reset to initial state and clear all subscribers when done
store.reset();
unsubSlice();
unsubAll();
store.destroy();
```

### Event System (`createEventEmitter`)

```typescript
import { createEventEmitter } from "dewixjs";

interface AppEvents {
  ready: void;
  notify: { message: string };
}

const events = createEventEmitter<AppEvents>();

const offNotify = events.on("notify", ({ message }) => {
  console.log("Notification:", message);
});

events.once("ready", () => {
  console.log("Ready!");
});

events.emit("ready");
events.emit("notify", { message: "Hello DEWIX!" });

console.log(events.eventNames(), events.listenerCount("notify"));
offNotify();
events.off("notify");
events.clear();
```

### Theme System (`dewixjs/theme`)

```typescript
import {
  createTheme,
  createThemeManager,
  darkTheme,
  formatShadowCss,
  lightTheme
} from "dewixjs/theme";

// Resolve built-in presets
const darkPreset = createTheme("dark");
const lightPreset = createTheme("light");
console.log(darkPreset.name, lightPreset.name);

// Extend a preset or create a custom theme
const midnight = createTheme("dark", {
  name: "midnight",
  tokens: {
    colors: { primary: "#818cf8" }
  }
});

const brand = createTheme(
  {
    name: "brand",
    mode: "light",
    tokens: {
      colors: { primary: "#7c3aed" },
      spacing: { md: 20 }
    }
  },
  lightTheme
);

const manager = createThemeManager({
  initialTheme: "light",
  themes: [midnight, brand]
});

// Subscribe to theme changes
const unsubscribe = manager.subscribe((nextTheme, prevTheme) => {
  console.log("Theme changed:", prevTheme.name, "->", nextTheme.name);
});

manager.set("dark");
manager.toggle(); // switches between light and dark modes
manager.set("brand");

// Update individual or nested theme values immutably and notify subscribers
manager.setThemeValue("colors.primary", "#6d28d9");
manager.updateTheme({
  colors: { accent: "#10b981" },
  spacing: { md: 20 }
});

// Inspect active and registered themes
console.log(manager.get().mode, manager.getName(), manager.list());
console.log(manager.has("midnight"), manager.getTheme("midnight")?.mode);
console.log(manager.getThemeValue<string>("colors.primary"));
console.log(formatShadowCss(darkTheme.tokens.shadows.sm));

// Remove an inactive theme and clean up listener
manager.unregister("midnight");
unsubscribe();
```

> **Note:** `getToken()`, `setToken()`, and `updateTokens()` remain available as `@deprecated` aliases that delegate to `getThemeValue()`, `setThemeValue()`, and `updateTheme()`.

### Internationalization (`dewixjs/i18n`)

```typescript
import { createI18n } from "dewixjs/i18n";

const i18n = createI18n({
  locale: "en",
  fallbackLocale: "en",
  messages: {
    en: {
      nav: { home: "Home" },
      greeting: "Hello, {{name}}!"
    }
  }
});

// Deep-merge additional translations into an existing locale
i18n.addMessages("en", { nav: { about: "About" } });

// Replace an entire locale dictionary
i18n.setMessages("es", {
  nav: { home: "Inicio" },
  greeting: "¡Hola, {{name}}!"
});

i18n.setLocale("es");
console.log(i18n.t("greeting", { name: "Dtech Webworks" }));
console.log(i18n.t("nav.about")); // falls back to "en" -> "About"
console.log(i18n.t("greeting", { name: "Team" }, { locale: "en" }));
console.log(i18n.t("missing.key", undefined, { defaultValue: "Fallback text" }));

// Inspect dictionaries and update fallback locale
console.log(i18n.getLocales(), i18n.hasKey("nav.home", "es"));
i18n.setFallbackLocale("es");

// Subscribe to locale changes
const unsubscribe = i18n.subscribe((nextLocale, prevLocale) => {
  console.log("Locale changed:", prevLocale, "->", nextLocale);
});
i18n.setLocale("en");
unsubscribe();
```

### Validation (`dewixjs/validation`)

```typescript
import { validateSchema, validateValue, validators } from "dewixjs/validation";

const emailCheck = validateValue("dev@dtechwebworks.com", [
  validators.required(),
  validators.email()
]);
console.log(emailCheck.valid);

const result = validateSchema(
  { email: "dev@dtechwebworks.com", age: 21, role: "editor" },
  {
    email: [validators.required(), validators.email()],
    age: [validators.required(), validators.number({ min: 18, integer: true })],
    role: [validators.oneOf(["user", "editor", "admin"])]
  }
);

if (!result.valid) {
  console.log(result.firstErrors);
}
```

Behavior notes:
- `required()` rejects `null`, `undefined`, `""`, whitespace-only strings, and empty arrays (`[]`), while allowing `0`, `false`, and `{}`.
- Optional validators (`email`, `numberRule`, `oneOf`) skip `null`, `undefined`, and `""` (but reject `[]`, wrong types, and whitespace-only strings unless explicitly allowed). `stringRule` skips `null` and `undefined`, skips `""` (and whitespace-only strings when `trim: true`) if `minLength` is omitted, and preserves `trim` only for length/pattern evaluation without mutating inputs.
- Built-in error codes: `REQUIRED`, `EMAIL`, `STRING_TYPE`, `MIN_LENGTH`, `MAX_LENGTH`, `PATTERN`, `NUMBER_TYPE`, `INTEGER`, `MIN_VALUE`, `MAX_VALUE`, `ONE_OF`, `CUSTOM`.
- Rule builders and runners throw `TypeError` / `RangeError` upfront on invalid configuration (such as non-plain `data`/`schema`, `NaN`/`Infinity` bounds, contradictory `min > max` or `minLength > maxLength`, non-`RegExp` patterns, or non-array `oneOf` inputs).

### API Client (`dewixjs/api`)

`createApiClient` and `httpRequest` work in both Node.js and browser environments using standard `fetch` (or an injected `fetch` implementation). Sensitive default client headers (such as `Authorization`, `Cookie`, and API keys) are automatically stripped when calling an absolute URL on a different origin than `baseUrl`.

```typescript
import { createApiClient, httpRequest, isApiError } from "dewixjs/api";

const api = createApiClient({
  baseUrl: "https://api.example.com",
  timeoutMs: 5000,
  headers: { Authorization: "Bearer token" }
});

api.setBaseUrl("https://api.example.com/v2");
api.setTimeoutMs(8000);
api.setHeader("x-client", "dewixjs");

const controller = new AbortController();

try {
  const res = await api.get<{ ok: boolean }>("/health", {
    query: { verbose: true },
    signal: controller.signal
  });
  console.log(res.data);

  const rawText = await httpRequest<string>("https://api.example.com/status", {
    responseType: "text",
    timeoutMs: 0 // disable timeout for this request
  });
  console.log(rawText.data);
} catch (error) {
  if (isApiError(error)) {
    console.error(error.code, error.status, error.message);
  }
}

api.removeHeader("x-client");
```

### Utilities (`dewixjs/utils`)

```typescript
import {
  camelCase,
  chunk,
  debounce,
  deepClone,
  deepMerge,
  pick,
  range,
  throttle
} from "dewixjs/utils";

const merged = deepMerge({ a: 1, nested: { x: 1 } }, { nested: { y: 2 } });
const cloned = deepClone(merged);
const subset = pick(cloned, ["a"]);

console.log(camelCase("dewix-core-lib"), chunk([1, 2, 3, 4], 2), range(0, 6, 2));
console.log(subset);

const save = debounce((value: string) => console.log("Saved:", value), 200);
const onScroll = throttle(() => console.log("Tick"), 100);
save("draft");
save.flush();
onScroll();
onScroll.cancel();
```

Notes:
- `deepMerge()` merges nested plain objects, replaces arrays/primitives, handles circular references, and skips unsafe prototype keys.
- `flatten()` performs a single-level (shallow) array flatten.
- `isObject()` matches any non-null, non-array object; `isPlainObject()` matches only plain objects (`Object.prototype` or `null` prototype).
- `isEmpty()` checks nullish values, empty strings, arrays, `Map`/`Set`, and plain objects; `isBlank()` checks empty or whitespace-only strings.

## Scripts

- `npm run build` — Build ESM, CommonJS, and TypeScript declaration files into `dist/`.
- `npm test` — Run the Vitest test suite.
- `npm run typecheck` — Run strict TypeScript typechecking (`tsc --noEmit`).
- `npm run typecheck:examples` — Typecheck the example files against the built package.
- `npm run clean` — Remove `dist/`.

## License

MIT © [Dtech Webworks](./LICENSE)
