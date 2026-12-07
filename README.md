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

```typescript
import { createStore } from "dewixjs";

const store = createStore(
  { user: null as string | null, loggedIn: false, count: 0 },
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

store.setState({ user: "alice", loggedIn: true });
store.setState((prev) => ({ count: prev.count + 1 }));
store.replaceState({ user: "bob", loggedIn: true, count: 10 });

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
const dark = createTheme("dark");
const light = createTheme("light");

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

manager.set("dark");
manager.toggle(); // switches between light and dark modes
manager.register(dark);
manager.set("brand");

console.log(manager.getName(), manager.getToken<string>("colors.primary"));
console.log(formatShadowCss(darkTheme.tokens.shadows.sm));
```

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

### API Client (`dewixjs/api`)

```typescript
import { createApiClient, isApiError } from "dewixjs/api";

const api = createApiClient({
  baseUrl: "https://api.example.com",
  timeoutMs: 5000,
  headers: { Authorization: "Bearer token" }
});

api.setBaseUrl("https://api.example.com/v2");
api.setTimeoutMs(8000);
api.setHeader("x-client", "dewixjs");

try {
  const res = await api.get<{ ok: boolean }>("/health", {
    query: { verbose: true }
  });
  console.log(res.data);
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

## Scripts

- `npm run build` — Build ESM, CommonJS, and TypeScript declaration files into `dist/`.
- `npm test` — Run the Vitest test suite.
- `npm run typecheck` — Run strict TypeScript typechecking (`tsc --noEmit`).
- `npm run typecheck:examples` — Typecheck the example files against the built package.
- `npm run clean` — Remove `dist/`.

## License

MIT © [Dtech Webworks](./LICENSE)
