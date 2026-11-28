// Screenshot check: every variant of every dev tangram, compared with the pictures in dev/screens/.
//
//   node dev/screens.mjs            compare, and list what changed (exit 1 if anything did)
//   node dev/screens.mjs --update   take new pictures (after a change that is meant to look different)
//   node dev/screens.mjs std_light  only these tangrams
//
// It needs the dev Home Assistant running with a fresh build (`npm run build`), the login in
// dev/config/.dev-login (username and password lines), and a Chromium for playwright-core
// (`CHROMIUM=/path/to/chrome` if it is not where playwright-core looks). A changed picture is
// written beside the baseline as NAME.new.png, with the differing pixels in NAME.diff.png.
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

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

async function login() {
  const text = await readFile(join(DEV, "config/.dev-login"), "utf8");
  const fields = Object.fromEntries(
    text
      .trim()
      .split("\n")
      .map((line) => {
        const at = line.search(/[=:]/);
        return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
      }),
  );
  const client_id = `${BASE}/`;
  const post = (path, body) =>
    fetch(BASE + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then((r) => r.json());
  const flow = await post("/auth/login_flow", {
    client_id,
    handler: ["homeassistant", null],
    redirect_uri: client_id,
  });
  const done = await post(`/auth/login_flow/${flow.flow_id}`, {
    client_id,
    username: fields.username,
    password: fields.password,
  });
  if (done.type !== "create_entry") throw new Error(`Login failed: ${done.type}`);
  const tokens = await fetch(`${BASE}/auth/token`, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "authorization_code", code: done.result, client_id }),
  }).then((r) => r.json());
  return {
    ...tokens,
    hassUrl: BASE,
    clientId: client_id,
    expires: Date.now() + tokens.expires_in * 1000,
  };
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

const names = (await tangrams(join(DEV, "config/tangram"))).filter(
  (name) => !only.length || only.includes(name),
);
const tokens = await login();
// Text is anti-aliased in grey only: Chromium otherwise switches to coloured (LCD) edges depending
// on how it layers the page, which changes the pictures without anything having changed.
const browser = await chromium.launch({
  args: ["--disable-lcd-text"],
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});
const context = await browser.newContext({
  viewport: { width: 1700, height: 3000 },
  reducedMotion: "reduce",
  colorScheme: "light",
});
await context.addInitScript((tokens) => {
  localStorage.hassTokens = JSON.stringify(tokens);
}, tokens);
const page = await context.newPage();
// A fixed clock, so that a made-up state that changed "now" reads the same time on every run.
await page.clock.setFixedTime(new Date("2026-06-01T10:00:00Z"));
// Remove the blinking caret and hover states so that only the components themselves are compared.
const STILL = "*{caret-color:transparent!important}";

const changed = [];
let taken = 0;
try {
  for (const name of names) {
    await page.goto(`${BASE}/tangram-studio/${name}`);
    await page.locator("tgs-editor-page tgs-studio-preview").first().waitFor({ timeout: 30000 });
    // Every variant side by side; a tangram without variants is pictured as it is previewed.
    const all = page.locator('tgs-editor-page button[title="Show every variant at once"]');
    const some = (await all.count()) > 0;
    if (some) await all.click();
    await page.addStyleTag({ content: STILL });
    await page.mouse.move(0, 0);
    await page.waitForTimeout(2000);
    const shots = [];
    if (some) {
      const figures = page.locator("tgs-editor-page .side figure");
      for (let at = 0; at < (await figures.count()); at++) {
        const figure = figures.nth(at);
        const variant = (await figure.locator("figcaption button").textContent()).trim();
        shots.push([variant, figure.locator(".frame")]);
      }
    } else {
      shots.push(["preview", page.locator("tgs-editor-page tgs-studio-preview").first()]);
    }
    for (const [variant, target] of shots) {
      const file = join(SCREENS, name, `${variant.replace(/[^\w-]+/g, "_")}.png`);
      const shot = await target.screenshot({ animations: "disabled" });
      taken++;
      const stem = file.slice(0, -4);
      await rm(`${stem}.new.png`, { force: true });
      await rm(`${stem}.diff.png`, { force: true });
      const before = await readFile(file).catch(() => undefined);
      if (update || !before) {
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, shot);
        if (!before && !update) changed.push(`${relative(DEV, file)}: new, no baseline before`);
        continue;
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
  }
} finally {
  await browser.close();
}
console.log(`${taken} pictures of ${names.length} tangrams${update ? " taken" : " compared"}`);
for (const line of changed) console.log(`changed: ${line}`);
process.exitCode = changed.length && !update ? 1 : 0;
