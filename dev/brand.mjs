// Renders brand/icon.svg as the brand images Home Assistant shows for the integration (2026.3 and
// later), in custom_components/tangram_studio/brand/: icon.png at 256x256 and icon@2x.png at
// 512x512, transparent, as the brands repository asks. The Marketplace's brands check needs
// icon.png. Run after changing the SVG:
//
//   node dev/brand.mjs
//
// Needs a Chromium for playwright-core (`CHROMIUM=/path/to/chrome`), as dev/screens.mjs.
import fs from "node:fs";
import { chromium } from "playwright-core";

const svg = fs.readFileSync(new URL("../brand/icon.svg", import.meta.url), "utf8");
const out = new URL("../custom_components/tangram_studio/brand/", import.meta.url);
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
for (const [name, size] of [
  ["icon.png", 256],
  ["icon@2x.png", 512],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  );
  await page.screenshot({ path: new URL(name, out).pathname, omitBackground: true });
  await page.close();
}
await browser.close();
console.log(`${out.pathname}: icon.png, icon@2x.png`);
