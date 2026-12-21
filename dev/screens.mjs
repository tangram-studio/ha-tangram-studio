// Screenshot check: every variant of every dev tangram, in light and dark (the page's, in NAME/dark/,
// and the Studio's own toggle on a light page, in NAME/studio-dark/), and each made-up state of the
// states panel, compared with the pictures in dev/screens/.
//
//   node dev/screens.mjs            compare, and list what changed (exit 1 if anything did)
//   node dev/screens.mjs --update   take new pictures (after a change that is meant to look different)
//   node dev/screens.mjs std_light  only these tangrams
//
// It needs the dev Home Assistant running with a fresh build (`npm run build`), the login in
// dev/config/.dev-login (username and password lines), and a Chromium for playwright-core
// (`CHROMIUM=/path/to/chrome` if it is not where playwright-core looks). A changed picture is
// written beside the baseline as NAME.new.png, with the differing pixels in NAME.diff.png. It draws
// with the fonts in dev/fonts.conf, which need Ubuntu's fonts-dejavu-core. CI runs it against the
// latest Home Assistant. Pages work in parallel, one per CPU (SCREENS_WORKERS to change it), and a
// picture is taken once two in a row are the same, with every icon drawn.
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { fillKitchen } from "./kitchen.mjs";
import { login, withoutGlobalTheme } from "./login.mjs";

const DEV = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.HA_URL ?? "http://127.0.0.1:8123";
const SCREENS = join(DEV, "screens");
/** A pixel counts as changed when a channel moves by more than this (anti-aliasing stays below). */
const TOLERANCE = 40;
/** A picture counts as changed when more than this share of its pixels did. */
const SHARE = 0.002;

const args = process.argv.slice(2);
const update = args.includes("--update");
const only = args.filter((arg) => !arg.startsWith("--"));

async function tangrams(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) out.push(...(await tangrams(join(dir, entry.name))));
    else if (entry.name.endsWith(".yaml")) out.push(entry.name.slice(0, -5));
  }
  return out.sort();
}

/** The share of pixels that differ, and a picture of where, worked out in the browser. */
function compare(page, before, after) {
  return page.evaluate(
    async ([before, after, tolerance]) => {
      const load = async (b64) => {
        const bitmap = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${b64}`)).blob(),
        );
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext("2d");
        context.drawImage(bitmap, 0, 0);
        return context.getImageData(0, 0, bitmap.width, bitmap.height);
      };
      const [a, b] = await Promise.all([load(before), load(after)]);
      if (a.width !== b.width || a.height !== b.height)
        return { share: 1, size: `${a.width}x${a.height} → ${b.width}x${b.height}` };
      const diff = new ImageData(a.width, a.height);
      let changed = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        let moved = false;
        for (let c = 0; c < 4; c++)
          if (Math.abs(a.data[i + c] - b.data[i + c]) > tolerance) moved = true;
        diff.data.set(moved ? [255, 0, 0, 255] : [a.data[i], a.data[i + 1], a.data[i + 2], 40], i);
        if (moved) changed++;
      }
      const canvas = new OffscreenCanvas(a.width, a.height);
      canvas.getContext("2d").putImageData(diff, 0, 0);
      const blob = await canvas.convertToBlob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return { share: changed / (a.width * a.height), diff: btoa(binary) };
    },
    [before.toString("base64"), after.toString("base64"), TOLERANCE],
  );
}

const names = [
  ...(await tangrams(join(DEV, "../custom_components/tangram_studio/shipped/tangrams"))),
  ...(await tangrams(join(DEV, "config/tangram"))),
].filter((name) => !only.length || only.includes(name));
const tokens = await login();
// Text is anti-aliased in grey only: Chromium otherwise switches to coloured (LCD) edges depending
// on how it layers the page, which changes the pictures without anything having changed.
// The fonts are DejaVu's only (dev/fonts.conf), as in CI, so a picture is the same on any machine.
const browser = await chromium.launch({
  args: ["--disable-lcd-text"],
  env: { ...process.env, FONTCONFIG_FILE: join(DEV, "fonts.conf") },
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});
// Remove the blinking caret and hover states so that only the components themselves are compared.
const STILL = "*{caret-color:transparent!important}";
/** The states panel's presets, by the words its list shows, and the file each is kept in. */
const PRESETS = [
  ["Unavailable", "unavailable"],
  ["Unknown", "unknown"],
  ["Missing", "missing"],
  ["Long name", "long_name"],
  ["Long value", "long_value"],
];

const changed = [];
let taken = 0;

/** Compares a picture with its baseline, or keeps it as the baseline. */
async function check(page, file, shot) {
  taken++;
  const stem = file.slice(0, -4);
  await rm(`${stem}.new.png`, { force: true });
  await rm(`${stem}.diff.png`, { force: true });
  const before = await readFile(file).catch(() => undefined);
  if (update || !before) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, shot);
    if (!before && !update) changed.push(`${relative(DEV, file)}: new, no baseline before`);
    return;
  }
  const result = await compare(page, before, shot);
  if (result.share > SHARE) {
    changed.push(
      `${relative(DEV, file)}: ${result.size ?? `${(result.share * 100).toFixed(2)}% of pixels`}`,
    );
    await writeFile(`${stem}.new.png`, shot);
    if (result.diff) await writeFile(`${stem}.diff.png`, Buffer.from(result.diff, "base64"));
  }
}

const fileName = (text) => `${text.replace(/[^\w-]+/g, "_")}.png`;

/**
 * A picture of `target` once it has settled: taken again until two in a row are the same, as
 * Playwright's own picture checks do, so that nothing waits longer than the page needs.
 */
async function settled(target) {
  // Icons load in the background: wait for each to draw its path before comparing pictures.
  await target.evaluate(
    (root) =>
      new Promise((resolve) => {
        const pending = () => {
          const icons = [];
          const walk = (node) => {
            for (const el of node.querySelectorAll("*")) {
              if (el.localName === "ha-icon") icons.push(el);
              if (el.shadowRoot) walk(el.shadowRoot);
            }
          };
          walk(root.shadowRoot ?? root);
          if (root.shadowRoot) walk(root);
          return icons.some((icon) => {
            const svg = icon.shadowRoot?.querySelector("ha-svg-icon");
            return !svg || !(svg.path || svg.secondaryPath);
          });
        };
        const end = Date.now() + 5000;
        const poll = () => (!pending() || Date.now() > end ? resolve() : setTimeout(poll, 50));
        poll();
      }),
  );
  let last = await target.screenshot({ animations: "disabled" });
  for (const wait of [50, 100, 150, 250, 400, 600, 1000, 1500]) {
    await target.page().waitForTimeout(wait);
    const next = await target.screenshot({ animations: "disabled" });
    if (next.equals(last)) return next;
    last = next;
  }
  unsettled.push(target.toString());
  return last;
}
const unsettled = [];

/** A page signed in to the dev Home Assistant, in one colour scheme, at a fixed time. */
async function newPage(scheme) {
  const context = await browser.newContext({
    viewport: { width: 1700, height: 3000 },
    reducedMotion: "reduce",
    colorScheme: scheme,
  });
  await context.addInitScript((tokens) => {
    localStorage.hassTokens = JSON.stringify(tokens);
  }, tokens);
  await context.addInitScript(withoutGlobalTheme);
  const page = await context.newPage();
  // A fixed clock, so that a made-up state that changed "now" reads the same time on every run.
  await page.clock.setFixedTime(new Date("2026-06-01T10:00:00Z"));
  await page.goto(`${BASE}/tangram-studio`);
  await page.addStyleTag({ content: STILL });
  return page;
}

/**
 * Opens a tangram in the Studio without reloading Home Assistant, as its own links do. Through the
 * list, so that the editor is a new one, with nothing kept from the tangram before.
 */
async function open(page, name) {
  const go = (path) =>
    page.evaluate((path) => {
      history.pushState(null, "", path);
      window.dispatchEvent(new CustomEvent("location-changed"));
    }, path);
  await go("/tangram-studio");
  await page.locator("tgs-editor-page").waitFor({ state: "detached" });
  await go(`/tangram-studio/${name}`);
  await page.waitForFunction((name) => {
    const find = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.localName === "tgs-editor-page") return el;
        const inner = el.shadowRoot && find(el.shadowRoot);
        if (inner) return inner;
      }
    };
    const editor = find(document);
    return editor?.tangram === name && editor.shadowRoot?.querySelector("tgs-studio-preview");
  }, name);
  await page.mouse.move(0, 0);
}

/**
 * One tangram in one colour scheme: each variant (`NAME/VARIANT.png`, in dark
 * `NAME/dark/VARIANT.png`); in light also each variant with the Studio's own Dark toggle
 * (`NAME/studio-dark/VARIANT.png`), and each preset of the states panel on the first entity of
 * the first variant, or of the preview where there are none (`NAME/state/PRESET.png`).
 */
async function one(page, scheme, name) {
  await open(page, name);
  const folder = scheme === "dark" ? join(SCREENS, name, "dark") : join(SCREENS, name);
  // Every variant side by side; a tangram without variants is pictured as it is previewed.
  const all = page.locator('tgs-editor-page ha-button[title="Show every variant at once"]');
  const some = (await all.count()) > 0;
  if (some) await all.click();
  const shots = [];
  if (some) {
    const figures = page.locator("tgs-editor-page .side figure");
    await figures.first().waitFor();
    for (let at = 0; at < (await figures.count()); at++) {
      const figure = figures.nth(at);
      const variant = (await figure.locator("figcaption ha-button").textContent()).trim();
      shots.push([variant, figure.locator(".frame")]);
    }
  } else {
    shots.push(["preview", page.locator("tgs-editor-page tgs-studio-preview").first()]);
  }
  for (const [variant, target] of shots)
    await check(page, join(folder, fileName(variant)), await settled(target));
  if (scheme === "dark") return;
  // Dark through the Studio's own toggle, on a light page: the preview lays Home Assistant's dark
  // palette over the page's, a different path from a page that is dark itself.
  const editor = page.locator("tgs-editor-page");
  await editor.getByRole("button", { name: "Dark", exact: true }).click();
  for (const [variant, target] of shots) {
    const frame = some ? target : page.locator("tgs-editor-page .frame").first();
    const shot = await settled(target);
    const background = await frame.evaluate((el) => getComputedStyle(el).backgroundColor);
    if (background !== "rgb(17, 17, 17)")
      changed.push(`${name} ${variant}: Studio dark draws ${background}, not the dark page's`);
    await check(page, join(SCREENS, name, "studio-dark", fileName(variant)), shot);
  }
  await editor.getByRole("button", { name: "Light", exact: true }).click();
  // The presets, one at a time, over the first variant.
  if (some) {
    await all.click();
    // Its toggle may be in a menu at this width: the editor's own way to show one.
    await editor.evaluate((editor, name) => editor.showVariant(name), shots[0][0]);
  }
  const preview = page.locator("tgs-editor-page tgs-studio-preview").first();
  const select = page.locator("tgs-states-panel ha-select").first();
  if (!(await select.count())) return;
  for (const [label, preset] of PRESETS) {
    await select.click();
    const option = select.getByText(label, { exact: true }).last();
    await option.waitFor();
    await option.click();
    await page.mouse.move(0, 0);
    await check(page, join(SCREENS, name, "state", `${preset}.png`), await settled(preview));
  }
}

/** Pages working through the tangrams together, each in both colour schemes. */
const WORKERS = Number(process.env.SCREENS_WORKERS ?? availableParallelism());
async function worker(queue) {
  const pages = {};
  try {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [scheme, name] = job;
      pages[scheme] ??= await newPage(scheme);
      await one(pages[scheme], scheme, name);
    }
  } finally {
    for (const page of Object.values(pages)) await page.context().close();
  }
}

try {
  // The kitchen first, on its own page: the pictures of an area rely on it.
  const first = await newPage("light");
  await fillKitchen(first);
  await first.context().close();
  const queue = ["light", "dark"].flatMap((scheme) => names.map((name) => [scheme, name]));
  await Promise.all(Array.from({ length: WORKERS }, () => worker(queue)));
} finally {
  await browser.close();
}
console.log(`${taken} pictures of ${names.length} tangrams${update ? " taken" : " compared"}`);
for (const line of changed.sort()) console.log(`changed: ${line}`);
for (const target of unsettled) console.log(`never settled: ${target}`);
process.exitCode = changed.length && !update ? 1 : 0;
