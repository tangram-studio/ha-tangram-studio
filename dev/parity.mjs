// Parity check: sizes and colours of our cards against Bubble Card 3.4.3, as measured
// on a real dashboard at 400 px, in Home Assistant's default theme, in light and
// dark mode (2026-12-06; docs/trial-findings.md, "After 0.1.1"). Our cards are drawn with the
// trial's theme values (below), as on that dashboard.
//
//   node dev/parity.mjs        exit 1 if any value is off
//
// It needs what dev/screens.mjs needs: the dev Home Assistant running with a fresh build, the login
// in dev/config/.dev-login, and a Chromium for playwright-core (`CHROMIUM=/path/to/chrome`).
import { chromium } from "playwright-core";
import { login } from "./login.mjs";

const BASE = process.env.HA_URL ?? "http://127.0.0.1:8123";

/** The trial theme's values that the measured cards depend on (tangram_trial, 2026-12-06). */
const ACCENT = "color-mix(in srgb, rgb(0 145 255) 70%, var(--primary-background-color))";
const THEME = {
  "--tangram-background": "var(--secondary-background-color)",
  "--tangram-border-width": "0px",
  "--tangram-border-radius": "28px",
  "--tangram-padding": "8px",
  "--tangram-content-gap": "12px",
  "--tangram-icon-background": "var(--card-background-color)",
  "--tangram-title-size": "13px",
  "--tangram-subtitle-size": "12px",
  "--tangram-sub-button-background": "var(--card-background-color)",
  "--tangram-sub-button-icon-size": "20px",
  "--tangram-sub-button-text-size": "12px",
  "--tangram-tint-opacity": "100%",
  "--tangram-tint-color": ACCENT,
  "--state-switch-active-color": ACCENT,
};

/** Made-up states, so that nothing depends on the demo's. */
const STATES = {
  "switch.parity_on": { state: "on", attributes: { friendly_name: "Garage window" } },
  "switch.parity_off": { state: "off", attributes: { friendly_name: "Fan" } },
  "switch.parity_gone": { state: "unavailable", attributes: { friendly_name: "JBL" } },
  "light.parity": {
    state: "on",
    attributes: {
      friendly_name: "Office",
      brightness: 119,
      supported_color_modes: ["brightness"],
      color_mode: "brightness",
    },
  },
  "input_select.parity": {
    state: "Cotton",
    attributes: { friendly_name: "Program", options: ["Cotton", "Wool"] },
  },
};

const CARDS = {
  plain: { entity: "switch.parity_off" },
  tinted: {
    entity: "switch.parity_on",
    tint: true,
    sub_buttons: [
      { entity: "switch.parity_on", tint: true, icon: "mdi:window-open", content: "name" },
      { entity: "switch.parity_on", tint: true },
    ],
  },
  gone: { entity: "switch.parity_gone" },
  menu: {
    entity: "input_select.parity",
    menu: {},
    sub_buttons: [{ entity: "input_select.parity", menu: {} }],
  },
  light: { entity: "light.parity", slider: { min: 5, step: 5 } },
};

/** What Bubble Card draws, per mode: [what, expected, measure(cards) → value]. */
const near = (a, b, by = 1) => Math.abs(a - b) <= by;
const sameRgb = (a, b) => a.length === 3 && a.every((c, i) => near(c, b[i]));
const CHECKS = (dark) => [
  ["card height", 56, (m) => m.plain.card[1], near],
  [
    "icon circle size",
    [42, 42],
    (m) => m.plain.circle.slice(2),
    (a, b) => sameRgb([...a, 0], [...b, 0]),
  ],
  [
    "icon circle at",
    [8, 7],
    (m) => m.plain.circle.slice(0, 2),
    (a, b) => near(a[0], b[0]) && near(a[1], b[1]),
  ],
  ["name at (top)", 10, (m) => m.plain.title[0], near],
  ["name line height", 18, (m) => m.plain.title[1], near],
  ["menu arrow on the card: box", 36, (m) => m.menu.cardArrow[0], near],
  ["menu arrow on the card: corner radius", 20, (m) => m.menu.cardArrow[1], near],
  ["menu arrow on the card: icon", 24, (m) => m.menu.cardArrow[2], near],
  ["menu arrow in a sub-button: no circle", 0, (m) => m.menu.subArrow[0], (a, b) => a === b],
  ["menu arrow in a sub-button: icon", 24, (m) => m.menu.subArrow[1], near],
  ["sub-button height", 36, (m) => m.tinted.subs[0].box[1], near],
  ["sub-button icon beside text", 16, (m) => m.tinted.subs[0].icon, near],
  ["sub-button gap before text", 4, (m) => m.tinted.subs[0].gap, near],
  ["sub-button icon alone", 20, (m) => m.tinted.subs[1].icon, near],
  [
    "tinted sub-button, stepped from the card",
    dark ? [5, 98, 169] : [81, 191, 255],
    (m) => m.tinted.subs[0].background,
    sameRgb,
  ],
  ["unavailable: the whole card fades", 0.5, (m) => m.gone.opacity, (a, b) => near(a, b, 0.01)],
  ["unavailable: icon opacity", 0.6, (m) => m.gone.icon, (a, b) => near(a, b, 0.01)],
  ["off icon opacity", 0.6, (m) => m.plain.icon, (a, b) => near(a, b, 0.01)],
  ["off icon in the text colour", true, (m) => m.plain.iconIsText, (a, b) => a === b],
  [
    "light fill: brightness/255, min ignored",
    119 / 255,
    (m) => m.light.fill,
    (a, b) => near(a, b, 0.002),
  ],
];

const tokens = await login();
const browser = await chromium.launch({
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});
let failed = 0;
try {
  for (const mode of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: 400, height: 900 },
      reducedMotion: "reduce",
      colorScheme: mode,
    });
    await context.addInitScript((tokens) => {
      localStorage.hassTokens = JSON.stringify(tokens);
    }, tokens);
    const page = await context.newPage();
    await page.goto(`${BASE}/tangram-studio`);
    await page.waitForFunction(() => document.querySelector("home-assistant")?.hass?.states, null, {
      timeout: 30000,
    });
    await page.waitForFunction(() => customElements.get("tangram-button"));
    const measured = await page.evaluate(
      async ({ THEME, STATES, CARDS }) => {
        const app = document.querySelector("home-assistant");
        const states = Object.fromEntries(
          Object.entries(STATES).map(([id, s]) => [
            id,
            { entity_id: id, last_changed: "", last_updated: "", context: {}, ...s },
          ]),
        );
        const hass = { ...app.hass, states: { ...app.hass.states, ...states } };
        const box = document.createElement("div");
        box.style.cssText =
          "position:fixed;top:0;left:0;z-index:9999;width:400px;" +
          "background:var(--primary-background-color);display:block";
        for (const [name, value] of Object.entries(THEME)) box.style.setProperty(name, value);
        document.body.append(box);
        const cards = {};
        for (const [name, config] of Object.entries(CARDS)) {
          const card = document.createElement("tangram-button");
          card.setConfig(config);
          card.hass = hass;
          card.style.cssText = "display:block;margin-bottom:8px";
          box.append(card);
          cards[name] = card;
        }
        await new Promise((resolve) => setTimeout(resolve, 3000));
        const deep = (root, selector) => {
          const found = [];
          const walk = (r) =>
            r.querySelectorAll("*").forEach((e) => {
              if (e.matches(selector)) found.push(e);
              if (e.shadowRoot) walk(e.shadowRoot);
            });
          walk(root.shadowRoot ?? root);
          return found;
        };
        const one = (card, selector) => deep(card, selector)[0];
        const rect = (e) => e.getBoundingClientRect();
        const cs = (e) => getComputedStyle(e);
        const rgb = (text) => {
          const srgb = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(text);
          if (srgb) return srgb.slice(1).map((c) => Math.round(Number(c) * 255));
          return (/rgba?\(([^)]+)\)/.exec(text)?.[1] ?? "")
            .split(/[\s,/]+/)
            .slice(0, 3)
            .map(Number);
        };
        const within = (card, selector) => {
          const outer = rect(one(card, "ha-card"));
          const inner = rect(one(card, selector));
          return [inner.left - outer.left, inner.top - outer.top, inner.width, inner.height];
        };
        const iconOf = (card) => one(card, "tgs-icon");
        const text = rgb(cs(box).color);
        const plainIcon = one(cards.plain, "ha-state-icon");
        const subs = deep(cards.tinted, "tgs-sub-button").map((sub) => {
          const button = sub.shadowRoot.querySelector("button");
          const icon = deep(sub, "ha-state-icon, ha-icon")[0];
          return {
            box: [rect(button).width, rect(button).height],
            icon: rect(icon).width,
            gap: cs(button).columnGap === "normal" ? 0 : parseFloat(cs(button).columnGap),
            background: rgb(cs(button).backgroundColor),
          };
        });
        const cardArrow = one(cards.menu, "div.card ha-icon.arrow");
        const subArrow = deep(one(cards.menu, "tgs-sub-button"), "ha-icon.arrow")[0];
        const clip = /inset\([^)]*?([\d.]+)%/.exec(cs(one(cards.light, ".fill")).clipPath);
        return {
          plain: {
            card: [
              rect(one(cards.plain, "ha-card")).width,
              rect(one(cards.plain, "ha-card")).height,
            ],
            circle: within(cards.plain, ".icon"),
            title: [
              within(cards.plain, ".title")[1],
              parseFloat(cs(one(cards.plain, ".title")).lineHeight),
            ],
            icon: Number(cs(iconOf(cards.plain)).opacity) * Number(cs(plainIcon).opacity),
            iconIsText: rgb(cs(plainIcon).color).every((c, i) => Math.abs(c - text[i]) <= 1),
          },
          tinted: { subs },
          gone: {
            opacity: Number(cs(one(cards.gone, "ha-card")).opacity),
            icon:
              Number(cs(iconOf(cards.gone)).opacity) *
              Number(cs(one(cards.gone, "ha-state-icon")).opacity),
          },
          menu: {
            cardArrow: [
              rect(cardArrow).width,
              parseFloat(cs(cardArrow).borderTopLeftRadius),
              parseFloat(cs(cardArrow).getPropertyValue("--mdc-icon-size")),
            ],
            subArrow: [
              rgb(cs(subArrow).backgroundColor).length &&
              cs(subArrow).backgroundColor !== "rgba(0, 0, 0, 0)"
                ? 1
                : 0,
              parseFloat(cs(subArrow).getPropertyValue("--mdc-icon-size") || cs(subArrow).width),
            ],
          },
          light: { fill: clip ? 1 - Number(clip[1]) / 100 : NaN },
        };
      },
      { THEME, STATES, CARDS },
    );
    console.log(`${mode} mode`);
    for (const [what, expected, measure, same] of CHECKS(mode === "dark")) {
      let got;
      try {
        got = measure(measured);
      } catch (error) {
        got = `not measured (${error.message})`;
      }
      const ok = typeof got !== "string" && same(got, expected);
      if (!ok) failed++;
      const show = (value) =>
        typeof value === "number" ? +value.toFixed(3) : JSON.stringify(value);
      console.log(
        `  ${ok ? "ok  " : "OFF "} ${what}: ${show(got)}${ok ? "" : `, Bubble Card ${show(expected)}`}`,
      );
    }
    await context.close();
  }
} finally {
  await browser.close();
}
if (failed) {
  console.log(`${failed} value(s) differ from Bubble Card`);
  process.exitCode = 1;
}
