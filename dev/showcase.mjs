// Pictures of the dev dashboard's Showcase view, light and dark, for the README
// (docs/images/showcase-light.png and showcase-dark.png), taken in the dev Home Assistant:
//   node dev/showcase.mjs
// Run it after the standard tangrams or the theme change how they look. Like dev/screens.mjs it
// needs the dev instance running with a fresh build, the login in dev/config/.dev-login, and a
// Chromium for playwright-core (`CHROMIUM=/path/to/chrome` if it is not where playwright-core looks).
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { BASE, login } from "./login.mjs";

const OUT = join(dirname(dirname(fileURLToPath(import.meta.url))), "docs/images");

await mkdir(OUT, { recursive: true });
const tokens = await login();
const browser = await chromium.launch({
  args: ["--disable-lcd-text"],
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});
try {
  for (const scheme of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 1100 },
      deviceScaleFactor: 2,
      colorScheme: scheme,
    });
    await context.addInitScript((t) => {
      localStorage.hassTokens = JSON.stringify(t);
      localStorage.dockedSidebar = '"always_hidden"';
    }, tokens);
    const page = await context.newPage();
    await page.goto(`${BASE}/tangram-dev/showcase`);
    // The weather card's forecast and the media player's artwork arrive after the cards draw.
    // Until the cards' code has loaded, Home Assistant draws an error in their place; wait for
    // them to be drawn with none left, then for pictures and the weather to settle.
    await page.waitForFunction(
      () => {
        const all = [];
        const walk = (root) => {
          for (const el of root.querySelectorAll("*")) {
            all.push(el.localName);
            if (el.shadowRoot) walk(el.shadowRoot);
          }
        };
        walk(document);
        return (
          customElements.get("tangram-card") &&
          all.includes("tgs-frame") &&
          !all.includes("hui-error-card") &&
          !all.includes("hui-warning")
        );
      },
      null,
      { timeout: 60000, polling: 500 },
    );
    await page.waitForTimeout(3000);
    // The view's sections, without Home Assistant's toolbar.
    const box = await page.evaluate(() => {
      const all = [];
      const walk = (root) => {
        for (const el of root.querySelectorAll("*")) {
          all.push(el);
          if (el.shadowRoot) walk(el.shadowRoot);
        }
      };
      walk(document);
      const view = all.find((el) => el.localName === "hui-sections-view").getBoundingClientRect();
      const bottom = Math.max(
        ...all
          .filter((el) => el.localName === "hui-section")
          .map((el) => el.getBoundingClientRect().bottom),
      );
      return { x: view.x, y: view.y, width: view.width, height: bottom - view.y + 24 };
    });
    const file = join(OUT, `showcase-${scheme}.png`);
    await page.screenshot({ path: file, clip: box });
    console.log(`taken: ${file}`);
    await context.close();
  }
} finally {
  await browser.close();
}
