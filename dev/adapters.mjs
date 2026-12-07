// Adapter check: opens the Studio's Compatibility page on a running Home Assistant and fails if
// any part of Home Assistant's frontend this library relies on is missing (src/ha/adapters/).
//
//   node dev/adapters.mjs        exit 1 if any adapter does not hold
//
// It needs what dev/screens.mjs needs: a Home Assistant with Tangram Studio and a fresh build, the
// login in dev/config/.dev-login, and a Chromium for playwright-core (`CHROMIUM=/path/to/chrome`).
import { chromium } from "playwright-core";
import { login } from "./login.mjs";

const BASE = process.env.HA_URL ?? "http://127.0.0.1:8123";
const tokens = await login();
const browser = await chromium.launch({
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});
try {
  const context = await browser.newContext();
  await context.addInitScript((tokens) => {
    localStorage.hassTokens = JSON.stringify(tokens);
  }, tokens);
  const page = await context.newPage();
  await page.goto(`${BASE}/tangram-studio/_compatibility`);
  const version = await page.evaluate(async () => {
    for (let waited = 0; waited < 60000; waited += 500) {
      const version = document.querySelector("home-assistant")?.hass?.config?.version;
      if (version) return version;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return "?";
  });
  const checked = await page.evaluate(async () => {
    const find = () => {
      const found = [];
      const walk = (root) =>
        root.querySelectorAll("*").forEach((element) => {
          if (element.localName === "tgs-compat-page") found.push(element);
          if (element.shadowRoot) walk(element.shadowRoot);
        });
      walk(document);
      return found[0];
    };
    for (let waited = 0; waited < 120000; waited += 500) {
      const results = find()?.checked;
      if (results) return results.map(({ adapter, result }) => [adapter.name, result]);
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return undefined;
  });
  console.log(`Home Assistant ${version}`);
  if (!checked) {
    console.log("The Compatibility page did not finish checking");
    process.exitCode = 1;
  } else {
    for (const [name, result] of checked) {
      const ok = result === "ok" || result === "unchecked";
      if (!ok) process.exitCode = 1;
      console.log(`  ${ok ? "ok  " : "OFF "} ${name}: ${result}`);
    }
  }
} finally {
  await browser.close();
}
