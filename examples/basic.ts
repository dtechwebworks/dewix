import {
  createDewix,
  createTheme,
  validateSchema,
  validators
} from "dewixjs";

const oceanTheme = createTheme("ocean", {
  mode: "dark",
  tokens: {
    colors: {
      primary: "#0ea5e9"
    }
  }
});

const app = createDewix({
  appName: "DEWIX Example",
  theme: "light",
  locale: "en",
  themes: [oceanTheme],
  messages: {
    en: {
      welcome: "Welcome to {{app}}"
    }
  }
});

// 1. State management
const counterStore = app.createStore({ count: 0 });
counterStore.subscribe((state) => {
  console.log("State updated:", state);
});
counterStore.setState({ count: 1 });

// 2. Events + Theme
app.events.on("themeChange", (theme) => {
  console.log("Theme changed to:", theme.name, theme.tokens.colors.background);
});
app.theme.set("dark");
app.theme.set("ocean");

// 3. Internationalization
console.log(app.i18n.t("welcome", { app: app.config.get("appName") }));

// 4. Validation
const validationResult = validateSchema(
  { email: "team@dtechwebworks.com", age: 25 },
  {
    email: [validators.required(), validators.email()],
    age: [validators.required(), validators.number({ min: 18 })]
  }
);
console.log("Validation valid:", validationResult.valid);

app.destroy();
