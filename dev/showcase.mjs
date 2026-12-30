// Pictures of the dev dashboard's Showcase view, light and dark, for the README
// (docs/images/showcase-light.png and showcase-dark.png), taken in the dev Home Assistant:
//   node dev/showcase.mjs
// They show no global theme, whatever the instance was last given; it is put back after.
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
let restore;
/** Sets the instance's global theme, in a page of the Studio, and gives the one it had. */
const globalTheme = async (theme) => {
  const page = await browser.newPage();
  await page.addInitScript((t) => (localStorage.hassTokens = JSON.stringify(t)), tokens);
  await page.goto(`${BASE}/tangram-studio`);
  await page.getByRole("button", { name: "New tangram" }).waitFor({ timeout: 30000 });
  const before = await page.evaluate(async (theme) => {
    const find = (root) => {
      for (const node of root.querySelectorAll("*")) {
        if (node.localName === "tangram-studio-app") return node;
        const inner = node.shadowRoot && find(node.shadowRoot);
        if (inner) return inner;
      }
      return undefined;
    };
    const app = find(document);
    const before = app.snapshot?.theme ?? null;
    await app.hass.connection.sendMessagePromise({ type: "tangram_studio/global_theme", theme });
    return before;
  }, theme);
  await page.close();
  return before;
};
try {
  const before = await globalTheme(null);
  if (before) restore = () => globalTheme(before);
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
  await restore?.();
  await browser.close();
}
