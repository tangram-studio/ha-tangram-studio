#!/usr/bin/env node
// Text contrast: every line of text of every standard tangram's variants, in each shipped theme, in
// light and dark, against what is painted behind it. Each must reach 4.5:1 (WCAG AA), and 7:1 (AAA)
// with high_contrast, which is checked over every look. Pill in dark mode, whose colours are strong
// on purpose, must reach 3:1. An icon must not vanish into what is behind it, and the ring round what
// the keyboard is on must be seen, with every theme's borders. Not a card that is unavailable or disabled, which is meant to fade.
//
//   node dev/contrast.mjs            check, and list what is too faint (exit 1 if anything is)
//   node dev/contrast.mjs pill       only what has this theme in it
//   node dev/contrast.mjs std_alarm  only these tangrams; with a theme too, only them in it
//
// The tangrams and themes are read from the repository, not from the instance. It needs what
// dev/screens.mjs needs: the dev Home Assistant running with a fresh build, the login in
// dev/config/.dev-login, and a Chromium for playwright-core (`CHROMIUM=/path/to/chrome`).
import { readdir, readFile } from "node:fs/promises";
import { totalmem } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { parse } from "yaml";
import { BASE, login, withoutGlobalTheme } from "./login.mjs";
import { PREVIEW, once } from "./unchanged.mjs";

const LEAST = 4.5;
/** An icon beside its text: seen at all, as white on white is not. Yellow on a paler yellow is as light
 * as it, and seen by its colour: gone is what is as light and nearly the same colour, of 255. */
const ICON = { ratio: 1.15, apart: 48 };
/** The keyboard's ring: Home Assistant's blue on a light's fill is 2.7:1; high contrast's is 3:1. */
const RING = 2;
/** Pill in dark mode: strong colours were chosen over the text on them. */
const STRONG = { "pill, dark": 3 };
/** White in a sub-button tinted with Pill's own blue: 3:1, as on Home Assistant's blue. */
const ON_BLUE = { "pill, light": 3 };
const SHIPPED = fileURLToPath(
  new URL("../custom_components/tangram_studio/shipped", import.meta.url),
);
const named = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const only = named.filter((arg) => !arg.startsWith("std_"));
const cardsOnly = named.filter((arg) => arg.startsWith("std_"));
// Themes named are looked at whatever passed before.
const passed = named.length ? undefined : await once("contrast", { draws: [PREVIEW] });

const read = async (folder) =>
  Promise.all(
    (await readdir(join(SHIPPED, folder)))
      .filter((file) => file.endsWith(".yaml"))
      .map(async (file) =>
        parse(await readFile(join(SHIPPED, folder, file), "utf8"), { merge: true }),
      ),
  );
const tangrams = await read("tangrams");
// What the standard ones do not have: a tinted sub-button with text, of an entity with no colour of
// its own, on a plain card and on one filled with that colour too.
tangrams.push({
  tangram: "tinted_sub_buttons",
  level: "card",
  params: { tint: { type: "boolean", default: false } },
  render: {
    type: "button",
    entity: "switch.contrast",
    name: "Switch",
    tint: { $param: "tint" },
    sub_buttons: [
      {
        type: "sub_button",
        entity: "switch.contrast",
        name: "Sub-button",
        title: "name",
        tint: true,
      },
    ],
  },
  variants: Object.fromEntries(
    [false, true].map((tint) => [
      tint ? "Tinted" : "Plain",
      { params: { tint }, states: { "switch.contrast": { state: "on" } } },
    ]),
  ),
});
/** The looks, and each add-on over each look: an add-on decides its text. */
const shipped = await read("themes");
// The site's own, to be added.
shipped.push(
  parse(await readFile(new URL("../site/themes/high_contrast.yaml", import.meta.url), "utf8")),
);
const looks = shipped.filter(({ add_on }) => !add_on);
/** The add-ons that can change how text reads: not one of corners or shadows only. */
const addOns = shipped.filter(
  ({ add_on, values = {}, modes = {} }) =>
    add_on &&
    [values, ...Object.values(modes)].some((set) =>
      Object.keys(set).some((name) => !/-(radius|shadow)$/.test(name)),
    ),
);
if (!addOns.length) throw new Error("no add-on found: high_contrast is one");
const over = (look, addOn) => ({
  theme: `${look.theme} + ${addOn.theme}`,
  least: addOn.theme === "high_contrast" ? 7 : LEAST,
  // A see-through look: over the worst a page's picture can be.
  picture: Boolean(look.values?.["backdrop-filter"]),
  values: { ...look.values, ...addOn.values },
  modes: Object.fromEntries(
    ["light", "dark"].map((mode) => [
      mode,
      // As in the page: what the add-on sets for both modes is over the look's for one.
      { ...look.modes?.[mode], ...addOn.values, ...addOn.modes?.[mode] },
    ]),
  ),
});
const themes = [
  ...looks,
  ...addOns.flatMap((addOn) => looks.map((look) => over(look, addOn))),
].filter(({ theme }) => !only.length || only.some((name) => theme.split(" + ").includes(name)));
if (!themes.length) throw new Error(`no theme named ${only.join(", ")}`);

/** In the page: every variant of every tangram, one under another, 400 px wide in columns. */
async function wall({ tangrams, shown }) {
  const deep = (root) =>
    [...root.querySelectorAll("*")].flatMap((e) => [
      e,
      ...(e.shadowRoot ? deep(e.shadowRoot) : []),
    ]);
  const { hass } = document.querySelector("home-assistant");
  const box = document.createElement("div");
  box.id = "contrast-wall";
  box.style.cssText =
    "position:absolute;top:0;left:0;z-index:9999;width:1600px;columns:4;column-gap:8px;" +
    "padding:8px;background:var(--primary-background-color)";
  // Under its plain name too, as the registry has it (src/tangram/extend.ts).
  const known = Object.fromEntries(
    tangrams.flatMap((definition) => [
      [definition.tangram.replace(/^std_/, ""), { file: "", definition }],
      [definition.tangram, { file: "", definition }],
    ]),
  );
  for (const { tangram, variants } of tangrams) {
    if (shown && !shown.includes(tangram)) continue;
    for (const [name, variant] of Object.entries(variants ?? {})) {
      const card = document.createElement("tgs-studio-preview");
      const { params, slots, states } = variant ?? {};
      Object.assign(card, {
        hass,
        tangrams: known,
        quiet: true,
        demo: true,
        mocks: states ?? {},
        instance: { tangram, params, slots },
      });
      card.dataset.name = `${tangram}, ${name}`;
      card.style.cssText = "display:block;break-inside:avoid;margin-bottom:8px";
      box.append(card);
    }
  }
  document.body.append(box);
  await new Promise((resolve) => setTimeout(resolve, 4000));
  return deep(box).filter((e) => e.localName === "tgs-frame").length;
}

/** In the page: where each line of text is, and its colour as drawn. */
function texts(onPicture) {
  const found = [];
  const canvas = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  const rgba = (color) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const walk = (root, card, seen) => {
    for (const node of root.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && node.data.trim() && root.nodeType === 1) {
        const range = document.createRange();
        range.selectNodeContents(node);
        const { x, y, width, height } = range.getBoundingClientRect();
        // Only what is seen of it, where a line too long is cut.
        const within = seen.clip ?? { left: 0, right: Infinity, top: 0, bottom: Infinity };
        const left = Math.max(x, within.left);
        const right = Math.min(x + width, within.right);
        const style = getComputedStyle(root);
        if (right - left < 2 || height < 2 || style.visibility === "hidden") continue;
        const color = rgba(style.color);
        found.push({
          card,
          text: node.data.trim().slice(0, 40),
          box: [left, y, right - left, height].map(Math.round),
          color: [...color.slice(0, 3), color[3]],
        });
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const style = getComputedStyle(node);
      // Faded on purpose: unavailable, disabled, or not shown.
      if (style.display === "none" || Number(style.opacity) < 1) continue;
      if (["HA-ICON", "HA-STATE-ICON"].includes(node.nodeName)) {
        const { x, y, width, height } = node.getBoundingClientRect();
        if (width > 2 && height > 2 && style.visibility !== "hidden")
          found.push({
            card,
            icon: true,
            text: `icon ${node.icon ?? node.stateObj?.entity_id ?? ""}`,
            box: [x, y, width, height].map(Math.round),
            color: rgba(style.color),
          });
        continue;
      }
      if (["STYLE", "SVG"].includes(node.nodeName.toUpperCase())) continue;
      if (node.nodeName === "SLOT") continue;
      let clip = seen.clip;
      if (style.overflowX !== "visible" && style.display !== "contents") {
        const r = node.getBoundingClientRect();
        clip = {
          left: Math.max(r.left, clip?.left ?? 0),
          right: Math.min(r.right, clip?.right ?? Infinity),
        };
      }
      // On a picture, a heading, or a title made of a button, has no card to be read on: it stands
      // on the page itself.
      const bare =
        node.localName === "tgs-heading" ||
        (node.localName === "ha-card" &&
          rgba(style.backgroundColor)[3] === 0 &&
          style.backgroundImage === "none" &&
          style.backdropFilter === "none");
      if (onPicture && bare) continue;
      const name = node.dataset?.name ?? card;
      if (node.shadowRoot) walk(node.shadowRoot, name, { clip });
      walk(node, name, { clip });
    }
  };
  walk(document.getElementById("contrast-wall"), "", {});
  return found;
}

/** In the page: the icons away for the picture of what is behind them, whatever sets their colour. */
function iconsShown(shown) {
  const walk = (root) => {
    for (const one of root.querySelectorAll("*")) {
      if (/^ha-(state-)?icon$/.test(one.localName)) one.style.visibility = shown ? "" : "hidden";
      else if (one.shadowRoot) walk(one.shadowRoot);
    }
  };
  walk(document.getElementById("contrast-wall"));
}

/** In the page: each text's contrast with the picture taken without it. */
async function contrasts({ shot, found }) {
  const image = await createImageBitmap(await (await fetch(shot)).blob());
  const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d", {
    willReadFrequently: true,
  });
  canvas.drawImage(image, 0, 0);
  const luminance = (rgb) => {
    const [r, g, b] = rgb.map((c) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  return found.map(({ box, color, ...rest }) => {
    const { data } = canvas.getImageData(...box);
    const ratios = [];
    const apart = [];
    for (let i = 0; i < data.length; i += 16) {
      const under = [data[i], data[i + 1], data[i + 2]];
      const over = under.map((c, j) => color[j] * color[3] + c * (1 - color[3]));
      apart.push(Math.max(...over.map((c, j) => Math.abs(c - under[j]))));
      const [a, b] = [luminance(over), luminance(under)];
      ratios.push((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
    }
    // The worst of what is behind it, but for a stray edge. An icon fills little of its box, which
    // may reach over the edge of its circle: half of what is there.
    ratios.sort((a, b) => a - b);
    apart.sort((a, b) => a - b);
    const at = rest.icon ? 0.5 : 0.02;
    return {
      ...rest,
      ratio: ratios[Math.floor(ratios.length * at)] ?? 21,
      apart: apart[Math.floor(apart.length / 2)] ?? 255,
    };
  });
}

const tokens = await login();
const browser = await chromium.launch({
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});

/** How much of the ring round a focused part differs by so much from the card without it, 0 to 1. */
async function ringSeen(page, tangram, part, by) {
  const clip = await page.evaluate(
    ([tangram, part]) => {
      const find = (root) => {
        for (const one of root.querySelectorAll("*")) {
          if (one.matches(part)) return one;
          const inside = one.shadowRoot && find(one.shadowRoot);
          if (inside) return inside;
        }
        return undefined;
      };
      const card = [...document.getElementById("contrast-wall").children].find(({ dataset }) =>
        dataset.name.startsWith(tangram),
      );
      const it = find(card.shadowRoot);
      it.focus({ preventScroll: true });
      const { x, y, width, height } = it.getBoundingClientRect();
      return { x, y, width, height };
    },
    [tangram, part],
  );
  const take = async () =>
    `data:image/png;base64,${(await page.screenshot({ clip, animations: "disabled" })).toString("base64")}`;
  const on = await take();
  await page.evaluate(() => {
    let at = document.activeElement;
    while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
    at?.blur();
  });
  return page.evaluate(
    async ({ shots, by }) => {
      const [on, off] = await Promise.all(
        shots.map(async (shot) => {
          const image = await createImageBitmap(await (await fetch(shot)).blob());
          const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d");
          canvas.drawImage(image, 0, 0);
          return canvas.getImageData(0, 0, image.width, image.height);
        }),
      );
      const light = (data, i) =>
        [0.2126, 0.7152, 0.0722].reduce((sum, part, c) => {
          const v = data[i + c] / 255;
          return sum + part * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        }, 0.05);
      let seen = 0;
      for (let i = 0; i < on.data.length; i += 4) {
        const [a, b] = [light(on.data, i), light(off.data, i)];
        if (Math.max(a, b) / Math.min(a, b) >= by) seen++;
      }
      return seen / (4 * (on.width + on.height));
    },
    { shots: [on, await take()], by },
  );
}

async function check(scheme) {
  const context = await browser.newContext({
    viewport: { width: 1620, height: 1000 },
    reducedMotion: "reduce",
    colorScheme: scheme,
  });
  await context.addInitScript((t) => (localStorage.hassTokens = JSON.stringify(t)), tokens);
  await context.addInitScript(withoutGlobalTheme);
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date("2026-12-01T12:00:00Z"));
  await page.goto(`${BASE}/tangram-studio`);
  await page.waitForFunction(
    () =>
      document.querySelector("home-assistant")?.hass?.states &&
      customElements.get("tgs-studio-preview"),
    null,
    { timeout: 30000 },
  );
  const cards = await page.evaluate(wall, {
    tangrams,
    // All of them are known, as one can be made of others.
    shown: cardsOnly.length ? ["std_light", "tinted_sub_buttons", ...cardsOnly] : undefined,
  });
  // The whole wall at once: a picture of a page taller than the window repaints as it scrolls. How
  // tall it is differs by theme.
  const fit = async () => {
    const height = await page.evaluate(
      () => document.getElementById("contrast-wall").getBoundingClientRect().height,
    );
    await page.setViewportSize({ width: 1620, height: Math.ceil(height) + 20 });
  };
  await fit();
  const out = [];
  for (const theme of themes) {
    const values = { ...theme.values, ...theme.modes?.[scheme] };
    await page.evaluate(
      ([values, picture]) => {
        const { style } = document.getElementById("contrast-wall");
        style.background = picture
          ? "repeating-linear-gradient(45deg, #000 0 60px, #fff 60px 120px, #f0f 120px 180px)"
          : "var(--primary-background-color)";
        for (const name of [...style])
          if (name.startsWith("--tangram-")) style.removeProperty(name);
        for (const [name, value] of Object.entries(values))
          style.setProperty(`--tangram-${name}`, value);
      },
      [values, theme.picture],
    );
    // Which way a sub-button's tint steps from its card's is read when it draws, as with the next
    // state in a home.
    await page.evaluate(() => {
      const walk = (root) => {
        for (const one of root.querySelectorAll("*")) {
          if (one.localName === "tgs-sub-button") one.requestUpdate();
          if (one.shadowRoot) walk(one.shadowRoot);
        }
      };
      walk(document.getElementById("contrast-wall"));
    });
    await page.waitForTimeout(400);
    await fit();
    await page.waitForTimeout(500);
    // Parts that choose their place by their width can still move: the picture is of texts that are
    // where they were found, before it and after it.
    let found = await page.evaluate(texts, theme.picture === true);
    let shot;
    for (let tries = 0; ; tries++) {
      await page.evaluate(iconsShown, false);
      const hide = await page.addStyleTag({
        content: "#contrast-wall{-webkit-text-fill-color:transparent}",
      });
      shot = await page.screenshot({ animations: "disabled" });
      await hide.evaluate((e) => e.remove());
      await page.evaluate(iconsShown, true);
      const after = await page.evaluate(texts, theme.picture === true);
      const places = (all) => JSON.stringify(all.map(({ box }) => box));
      if (places(after) === places(found)) break;
      if (tries === 9) throw new Error(`${theme.theme}, ${scheme}: its texts keep moving`);
      found = after;
      await fit();
      await page.waitForTimeout(300);
    }
    const rows = await page.evaluate(contrasts, {
      shot: `data:image/png;base64,${shot.toString("base64")}`,
      found,
    });
    // The keyboard's ring, on a card that is a slider and on one that is pressed.
    const rings = [];
    for (const [tangram, part] of [
      ["std_light", '[role="slider"]'],
      ["tinted_sub_buttons", ".surface"],
    ])
      rings.push({
        tangram,
        seen: await ringSeen(page, tangram, part, theme.least === 7 ? 3 : RING),
      });
    out.push({
      rings,
      scheme,
      theme: theme.theme,
      least: theme.least ?? STRONG[`${theme.theme}, ${scheme}`] ?? LEAST,
      cards,
      rows,
    });
  }
  await context.close();
  return out;
}

let failed = 0;
try {
  for (const {
    scheme,
    theme,
    least,
    cards,
    rows,
    rings,
  } of // Both at once, where there is memory for two pages.
  (totalmem() > 8 * 2 ** 30
    ? await Promise.all(["light", "dark"].map(check))
    : [await check("light"), await check("dark")]
  ).flat()) {
    const onBlue = ON_BLUE[`${theme}, ${scheme}`] ?? least;
    const faint = rows
      .filter(({ ratio, text, icon, apart }) =>
        icon
          ? ratio < ICON.ratio && apart < ICON.apart
          : ratio < (text === "Sub-button" ? onBlue : least),
      )
      .sort((a, b) => a.ratio - b.ratio);
    console.log(
      `${faint.length ? "FAIL" : "ok  "} ${theme}, ${scheme}: ${rows.length} texts on ${cards} cards, ${faint.length} under ${least}:1`,
    );
    for (const { card, text, ratio } of faint)
      console.log(`       ${ratio.toFixed(2)}  ${card}: ${text}`);
    // With nothing to measure, the check could not say no.
    const few =
      rows.length < (cardsOnly.length ? 10 : 100) ||
      !rows.some(({ text }) => text === "Sub-button");
    if (few) console.log(`       only ${rows.length} texts were found, or no tinted sub-button`);
    const lost = rings.filter(({ seen }) => seen < 0.5);
    for (const { tangram, seen } of lost)
      console.log(
        `       the keyboard's ring on ${tangram}: ${Math.round(seen * 100)}% of it is seen`,
      );
    failed += faint.length + lost.length + (few ? 1 : 0);
  }
} finally {
  await browser.close();
}
if (!failed) passed?.();
process.exit(failed ? 1 : 0);
