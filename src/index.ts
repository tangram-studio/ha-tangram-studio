import { pageReady } from "./ha/adapters/app-root";

// Loaded on every Home Assistant page. What defines elements is in a module of its own, so that none
// is defined before the page is ready for it. Whoever imports this one waits for all of it.
await pageReady();
await import("./main");
