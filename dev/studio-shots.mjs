// Pictures of the Studio for the documentation site's Studio page (site/public/studio/), taken in
// the dev Home Assistant:
//   node dev/studio-shots.mjs
// Run it after the Studio changes how it looks. It opens things and saves nothing: no Save, no
// "Keep as a variant", and its browser keeps no draft. Like dev/screens.mjs it needs the dev
// instance running with a fresh build, the login in dev/config/.dev-login, and a Chromium for
// playwright-core (`CHROMIUM=/path/to/chrome` if it is not where playwright-core looks).
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { BASE, login } from "./login.mjs";

const OUT = join(dirname(dirname(fileURLToPath(import.meta.url))), "site/public/studio");
/** The tangram the editor pictures show: a file one, since a standard one is read-only. */
const TANGRAM = "light";

await mkdir(OUT, { recursive: true });
const tokens = await login();
const browser = await chromium.launch({
  args: ["--disable-lcd-text"],
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});
const taken = [];
let restore;
try {
  const open = async (width, height) => {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 2,
      colorScheme: "light",
      reducedMotion: "reduce",
    });
    await context.addInitScript((t) => (localStorage.hassTokens = JSON.stringify(t)), tokens);
    return context.newPage();
  };
  /** The Studio's panel, without Home Assistant's sidebar (which shows the instance's own pages). */
  const panel = (page) => page.locator("ha-panel-custom").first();
  const shoot = async (target, name, clip) => {
    await target.screenshot({ path: join(OUT, `${name}.png`), animations: "disabled", ...clip });
    taken.push(name);
  };
  /** The top of an element, `height` CSS pixels of it. */
  const top = async (target, name, height) => {
    const box = await target.boundingBox();
    await target.page().screenshot({
      path: join(OUT, `${name}.png`),
      animations: "disabled",
      clip: { ...box, height: Math.min(height, box.height) },
    });
    taken.push(name);
  };
  const editor = async (page) => {
    await page.goto(`${BASE}/tangram-studio/${TANGRAM}`);
    await page.locator("tgs-editor-page tgs-studio-preview").first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
  };

  const page = await open(1440, 900);

  // The list of tangrams, and starting a new one.
  await page.goto(`${BASE}/tangram-studio`);
  await page.getByRole("button", { name: "New tangram" }).waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  // The pictures show no global theme, whatever the instance was last given; it is put back after.
  const globalTheme = (theme) =>
    page.evaluate((theme) => {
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
      if (theme === undefined || theme === before) return before;
      return app.hass.connection
        .sendMessagePromise({ type: "tangram_studio/global_theme", theme })
        .then(() => before);
    }, theme);
  const before = await globalTheme(undefined);
  if (before) {
    await globalTheme(null);
    restore = () => globalTheme(before);
    await page.reload();
    await page.getByRole("button", { name: "New tangram" }).waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
  }
  await shoot(panel(page), "list");
  await page.getByRole("button", { name: "New tangram" }).click();
  await page.waitForTimeout(800);
  await shoot(panel(page), "new");
  await page.keyboard.press("Escape");

  // The themes, one of them open.
  await page.goto(`${BASE}/tangram-studio/_themes`);
  await page.locator("tgs-themes-page button.name", { hasText: "Blue" }).click({ timeout: 30000 });
  await page.waitForTimeout(1500);
  await shoot(panel(page), "themes");

  // The editor: its three panes, then each closer.
  await editor(page);
  await shoot(panel(page), "editor");
  await shoot(page.locator('tgs-editor-page nav[aria-label="Structure"]'), "structure");
  await page.locator("tgs-editor-page").getByRole("tab", { name: "Actions", exact: true }).click();
  await page.waitForTimeout(500);
  await top(page.locator('tgs-editor-page aside[aria-label="Options"]'), "inspector", 580);

  // Made-up states: the light unavailable, in the preview only.
  await editor(page);
  await page.locator("tgs-states-panel ha-select").first().click();
  await page.waitForTimeout(400);
  await page.getByText("Unavailable", { exact: true }).last().click();
  await page.waitForTimeout(800);
  await top(page.locator("tgs-editor-page .stage"), "states", 740);

  // Every variant at once.
  await editor(page);
  await page.locator('tgs-editor-page ha-button[title="Show every variant at once"]').click();
  await page.waitForTimeout(1500);
  await top(page.locator("tgs-editor-page .stage"), "variants", 640);

  // Arranging: the palette and a part selected in the preview.
  await editor(page);
  await page.locator("tgs-editor-page").getByRole("button", { name: "Arrange" }).click();
  await page.waitForTimeout(800);
  await top(page.locator("tgs-editor-page .stage"), "arrange", 400);

  // Export.
  await editor(page);
  await page.locator("tgs-editor-page").getByRole("button", { name: "Export" }).click();
  await page.waitForTimeout(800);
  await shoot(page.getByRole("dialog").first(), "export");

  // A phone: one pane at a time, the bar at the bottom.
  const phone = await open(390, 844);
  await editor(phone);
  await shoot(phone, "phone");
} finally {
  await restore?.();
  await browser.close();
}
console.log(`${OUT}: ${taken.join(", ")}`);
