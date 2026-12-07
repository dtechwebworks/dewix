
import {
  createDewix,
  createStore,
  createEventEmitter,
  createTheme
} from "dewixjs";

// 1. Test application configuration
const app = createDewix({
  theme: "light",
  locale: "en"
});

console.log("App:", app);

// 2. Test state management
const store = createStore({ count: 0 });

store.setState({ count: 1 });

console.log("Store:", store.getState());

// 3. Test events
const events = createEventEmitter();

events.on("hello", (message) => {
  console.log("Event:", message);
});

events.emit("hello", "Hello DEWIX!");

// 4. Test theme
const theme = createTheme("dark");

console.log("Theme:", theme);
