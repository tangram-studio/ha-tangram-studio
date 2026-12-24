// Parity check: sizes and colours of our cards against Bubble Card 3.4.3, as measured
// on a real dashboard at 400 px, in Home Assistant's default theme, in light and
// dark mode (2026-12-06). Our cards are drawn in the shipped
// Bubble Card theme (shipped/themes/bubble.yaml), so this also checks that theme.
//
//   node dev/parity.mjs        exit 1 if any value is off
//
// It needs what dev/screens.mjs needs: the dev Home Assistant running with a fresh build, the login
// in dev/config/.dev-login, and a Chromium for playwright-core (`CHROMIUM=/path/to/chrome`).
import fs from "node:fs";
import zlib from "node:zlib";
import { chromium } from "playwright-core";
import { parse } from "yaml";
import { fillKitchen } from "./kitchen.mjs";
import { login, withoutGlobalTheme } from "./login.mjs";

const BASE = process.env.HA_URL ?? "http://127.0.0.1:8123";

/**
 * A screenshot's pixels (8-bit RGB or RGBA PNG, as Chromium writes them), read with zlib alone.
 * Returns RGB triples, row by row.
 */
function pixels(png) {
  let at = 8;
  let width = 0;
  let channels = 0;
  const data = [];
  while (at < png.length) {
    const length = png.readUInt32BE(at);
    const type = png.toString("ascii", at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      if (body[8] !== 8 || ![2, 6].includes(body[9])) throw new Error("unexpected PNG");
      channels = body[9] === 6 ? 4 : 3;
    } else if (type === "IDAT") data.push(body);
    at += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const rows = raw.length / (stride + 1);
  const out = Buffer.alloc(rows * stride);
  for (let y = 0; y < rows; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x];
      const left = x >= channels ? out[y * stride + x - channels] : 0;
      const up = y > 0 ? out[(y - 1) * stride + x] : 0;
      const corner = y > 0 && x >= channels ? out[(y - 1) * stride + x - channels] : 0;
      const p = left + up - corner;
      const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const paeth = pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
      const predicted = [0, left, up, (left + up) >> 1, paeth][filter];
      out[y * stride + x] = (value + predicted) & 255;
    }
  }
  const triples = [];
  for (let i = 0; i < out.length; i += channels) triples.push([out[i], out[i + 1], out[i + 2]]);
  return triples;
}

/**
 * What is painted in a box, as Bubble Card was measured (HA-2): its
 * background, the commonest colour, and its ink, the pixel farthest from that. A computed colour
 * can differ from what is painted.
 */
async function painted(page, [x, y, width, height]) {
  const png = await page.screenshot({ clip: { x, y, width, height } });
  const all = pixels(png);
  const counts = new Map();
  for (const p of all) counts.set(p.join(), (counts.get(p.join()) ?? 0) + 1);
  const background = [...counts]
    .sort((a, b) => b[1] - a[1])[0][0]
    .split(",")
    .map(Number);
  const distance = (p) => Math.hypot(...p.map((c, i) => c - background[i]));
  const ink = all.reduce((far, p) => (distance(p) > distance(far) ? p : far), background);
  return { background, ink };
}

// The shipped Bubble Card theme, so that its values are what is checked.
const BUBBLE = parse(
  fs.readFileSync(
    new URL("../custom_components/tangram_studio/shipped/themes/bubble.yaml", import.meta.url),
    "utf8",
  ),
);
const themeIn = (mode) =>
  Object.fromEntries(
    Object.entries({ ...BUBBLE.values, ...BUBBLE.modes?.[mode] }).map(([name, value]) => [
      `--tangram-${name}`,
      String(value),
    ]),
  );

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
  /** A garden light (HA-1): a pale colour, far from the accent. */
  "light.parity_rgb": {
    state: "on",
    attributes: {
      friendly_name: "Garden light",
      brightness: 200,
      rgb_color: [156, 175, 255],
      supported_color_modes: ["rgb"],
      color_mode: "rgb",
    },
  },
  "light.parity_white": {
    state: "on",
    attributes: {
      friendly_name: "Bathroom",
      brightness: 230,
      supported_color_modes: ["brightness"],
      color_mode: "brightness",
    },
  },
  "media_player.parity": {
    // Paused: Bubble Card's play and pause and volume fill stay in its accent (finding 54).
    state: "paused",
    attributes: {
      friendly_name: "TV",
      supported_features: 21437,
      volume_level: 0.4,
      is_volume_muted: false,
      media_title: "Film",
      entity_picture:
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 2'%3E%3Crect width='2' height='2' fill='%23c33'/%3E%3C/svg%3E",
    },
  },
  "climate.parity": {
    state: "heat",
    attributes: { friendly_name: "Heating", hvac_action: "heating", current_temperature: 20 },
  },
  "fan.parity": {
    state: "on",
    attributes: {
      friendly_name: "Fan",
      percentage: 66,
      percentage_step: 33.33,
      supported_features: 1,
    },
  },
  "cover.parity": {
    state: "closed",
    attributes: { friendly_name: "Garage window", current_position: 0, supported_features: 15 },
  },
  "input_button.parity": { state: "unknown", attributes: { friendly_name: "Bell" } },
  "sensor.parity": { state: "43", attributes: { friendly_name: "CPU", unit_of_measurement: "°C" } },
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
      { entity: "switch.parity_on", tint: true, icon: "mdi:window-open", title: "name" },
      { entity: "switch.parity_on", tint: true },
    ],
  },
  gone: { entity: "switch.parity_gone" },
  /** Unavailable and disabled, as a camera's switch while the camera is offline. */
  goneDisabled: { entity: "switch.parity_gone", disabled: true },
  menu: {
    entity: "input_select.parity",
    menu: {},
    sub_buttons: [{ entity: "input_select.parity", menu: {} }],
  },
  light: { entity: "light.parity", slider: { min: 5, step: 5 } },
  white: { entity: "light.parity_white", slider: {} },
  /** Bubble Card's climate cards on a real dashboard: no state colour, so the icon is in the text colour. */
  plainclimate: { entity: "climate.parity", state_color: false },
  /** HA-13: Home Assistant's border, and the corners the theme gives pictures: Bubble's cards'. */
  picture: {
    _tag: "tangram-picture",
    type: "custom:tangram-picture",
    image: "/static/images/image-broken.svg",
  },
  /** HA-9: a sensor's icon, neither on nor off, in the text colour as Bubble Card's. */
  sensor: { entity: "sensor.parity" },
  /** HA-10: a select's sub-button of an icon and the arrow, as a region picker. */
  picker: {
    entity: "switch.parity_off",
    sub_buttons: [
      {
        entity: "input_select.parity",
        icon: "mdi:earth",
        title: false,
        menu: { show_arrow: true },
      },
    ],
  },
  /** A tinted fan with a slider, as std_fan: Bubble shows only the fill, in its accent. */
  fan: { entity: "fan.parity", tint: true, slider: {} },
  offsub: { entity: "switch.parity_off", sub_buttons: [{ entity: "switch.parity_off" }] },
  /** Untinted sub-buttons of entities that are on or have a value: Bubble draws them in text. */
  onsub: {
    entity: "switch.parity_off",
    sub_buttons: [{ entity: "switch.parity_on" }, { entity: "sensor.parity" }],
  },
  /**
   * TS-61 (HA-1): Bubble Card's light_background: false draws a light's sub-button as any other
   * that is on; light_color: false, as the switch beside it. The last keeps the light's own colour.
   */
  lightsub: {
    entity: "switch.parity_off",
    sub_buttons: [
      { entity: "light.parity_rgb", tint: true, light_color: false },
      { entity: "switch.parity_on", tint: true },
      { entity: "light.parity_rgb", tint: true },
    ],
  },
  media: {
    entity: "media_player.parity",
    commands: { buttons: ["power", "previous", "next", "volume", "play_pause"] },
    // Bubble Card's min_volume and max_volume, and its cover_background.
    slider: { activation: "swipe", min: 10, max: 80 },
    artwork: true,
  },
  cover: {
    entity: "cover.parity",
    slider: {},
    sub_buttons: [
      { entity: "switch.parity_on", tint: true, icon: "mdi:window-open", title: "name" },
    ],
  },
  /** Home Assistant's heading card, measured there (2026.12.0) in both styles. */
  heading: {
    _tag: "tangram-heading",
    type: "custom:tangram-heading",
    title: { text: "Living room" },
    icon: "mdi:sofa",
  },
  subheading: {
    _tag: "tangram-heading",
    type: "custom:tangram-heading",
    title: { text: "Living room" },
    icon: "mdi:sofa",
    heading_style: "subtitle",
  },
  /** Home Assistant's entities card, which Bubble Card's dashboards use for lists. */
  list: {
    _tag: "tangram-list",
    type: "custom:tangram-list",
    // template-entity-row's lines, as on a real dashboard (both 14px on 22.4px).
    style: { row_line_height: 22.4, row_subtitle_size: 14 },
    rows: [
      { entity: "sensor.parity" },
      { entity: "sensor.parity", subtitle: "state" },
      { entity: "sensor.parity" },
    ],
  },
  /**
   * Home Assistant's entities card with a title and a Press row (measured there, 2026.12.0): a
   * heading drawn as a card's header over a list, in a stack.
   */
  titled: {
    _tag: "tangram-stack",
    type: "custom:tangram-stack",
    parts: [
      { type: "heading", heading_style: "card", title: { text: "Host" } },
      {
        type: "list",
        style: { padding: "8 16 16" },
        rows: [{ entity: "sensor.parity" }, { entity: "input_button.parity" }],
      },
    ],
  },
  /** visible_rows: two of four rows shown, the rest scrolled to. */
  scrolling: {
    _tag: "tangram-list",
    type: "custom:tangram-list",
    visible_rows: 2,
    rows: [1, 2, 3, 4].map(() => ({ entity: "sensor.parity" })),
  },
};

/** What Bubble Card draws, per mode: [what, expected, measure(cards) → value]. */
const near = (a, b, by = 1) => Math.abs(a - b) <= by;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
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
  ["name at (left)", 60, (m) => m.plain.title[2], near],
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
  [
    "unavailable and disabled: the whole card fades, once",
    [0.5, 0.5],
    (m) => m.goneDisabled,
    (a, b) => a.every((x, i) => near(x, b[i], 0.01)),
  ],
  ["off icon opacity", 0.6, (m) => m.plain.icon, (a, b) => near(a, b, 0.01)],
  ["off icon in the text colour", true, (m) => m.plain.iconIsText, (a, b) => a === b],
  [
    "light fill: brightness/255, min ignored",
    119 / 255,
    (m) => m.light.fill,
    (a, b) => near(a, b, 0.002),
  ],
  [
    "brightness-only light: icon",
    dark ? [225, 225, 210] : [180, 180, 168],
    (m) => m.white.icon,
    sameRgb,
  ],
  [
    "brightness-only light: fill, as painted (HA-6)",
    dark ? [145, 145, 136] : [215, 215, 205],
    (m) => m.white.fill,
    sameRgb,
  ],
  [
    "heading: height, size, weight, text and icon x",
    [25.6, 16, 400, 30, 4, 18],
    (m) => m.heading,
    (a, b) => a.every((x, i) => near(x, b[i], 0.2)),
  ],
  [
    "subheading: height, size, weight, text x",
    [24, 14, 500, 30],
    (m) => m.subheading.slice(0, 4),
    (a, b) => a.every((x, i) => near(x, b[i], 0.2)),
  ],
  ["subheading: colour", dark ? [155, 155, 155] : [94, 94, 94], (m) => m.subheading[4], sameRgb],
  [
    "sensor's icon, neither on nor off: the text colour (HA-9)",
    dark ? [225, 225, 225] : [20, 20, 20],
    (m) => m.sensorIcon,
    sameRgb,
  ],
  ["select sub-button of an icon and the arrow: 60px wide (HA-10)", 60, (m) => m.picker, near],
  [
    "picture: the theme's corners and Home Assistant's 1px border (HA-13)",
    [28, 1],
    (m) => m.picture,
    same,
  ],
  [
    "button icon without state colour: the text colour",
    dark ? [225, 225, 225] : [20, 20, 20],
    (m) => m.plainclimate,
    sameRgb,
  ],
  [
    "list row icon: Home Assistant's icon colour, as its entities card",
    true,
    (m) => m.rowIcon,
    (a, b) => a === b,
  ],
  [
    "list row icon, as painted: --state-icon-color (HA-6)",
    [68, 115, 158],
    (m) => m.rowIconPainted,
    sameRgb,
  ],
  [
    "off icon, as painted: the text colour at 0.6 over its circle (HA-6)",
    dark ? [146, 146, 146] : [114, 114, 114],
    (m) => m.offIcon,
    sameRgb,
  ],
  ["light fill strength", 0.7, (m) => m.light.opacity, (a, b) => near(a, b, 0.01)],
  [
    "fan with a slider: no tint, fill at 1 in the accent",
    [0, 1, ...(dark ? [5, 107, 184] : [75, 177, 254])],
    (m) => m.fan,
    (a, b) => a.length === b.length && a.every((v, i) => near(v, b[i], i < 2 ? 0.01 : 2)),
  ],
  ["sub-buttons: gap between", 8, (m) => m.tinted.pitch, near],
  ["menu arrow after a sub-button: gap", 8, (m) => m.menu.arrowGap, near],
  ["off sub-button icon: not faded", 1, (m) => m.offsub.icon, (a, b) => near(a, b, 0.01)],
  [
    "sub-button icons on (switch, sensor): the text colour",
    [true, true],
    (m) => m.onsub,
    (a, b) => a.length === 2 && a.every((x, i) => x === b[i]),
  ],
  [
    "light_color: false: a light's sub-button as a switch's, not the light's own",
    [true, false],
    (m) => [sameRgb(m.lightsub[0], m.lightsub[1]), sameRgb(m.lightsub[2], m.lightsub[1])],
    same,
  ],
  [
    // HA-11: an empty fill paints nothing to step from (Bubble Card steps here, not on an off light).
    "tinted sub-button on a closed cover, not stepped",
    dark ? [5, 107, 184] : [75, 177, 254],
    (m) => m.cover.sub,
    sameRgb,
  ],
  [
    // Bubble Card's x on its 384px card, counted from the card's right edge: 384 - x.
    "media: buttons, from the card's right edge",
    [226, 182, 138, 94, 50],
    (m) => m.media.at,
    (a, b) => a.length === b.length && a.every((x, i) => near(x, b[i])),
  ],
  [
    "media: play and pause",
    [42, 42],
    (m) => m.media.main,
    (a, b) => a.every((x, i) => near(x, b[i])),
  ],
  // HA-2 and HA-3, painted on a real dashboard (Bubble Card's computed colours say otherwise).
  [
    "media: power while on, the text colour",
    dark ? [225, 225, 225] : [20, 20, 20],
    (m) => m.media.power,
    sameRgb,
  ],
  [
    "media: play and pause icon, the text colour",
    dark ? [225, 225, 225] : [20, 20, 20],
    (m) => m.media.mainIcon,
    sameRgb,
  ],
  [
    "media, paused: play and pause in the accent",
    dark ? [5, 107, 184] : [75, 177, 254],
    (m) => m.media.mainColor,
    (a, b) => a.every((x, i) => near(x, b[i], 2)),
  ],
  [
    "media volume panel, paused: fill in the accent",
    dark ? [5, 107, 184] : [75, 177, 254],
    (m) => m.media.volumeFill,
    (a, b) => !!a && a.every((x, i) => near(x, b[i], 2)),
  ],
  ["media: other icons in the text colour", true, (m) => m.media.textIcons, (a, b) => a === b],
  [
    "media volume panel: its level at the end, 12px, at 0.8, 20px in",
    ["40%", 12, 0.8, 20],
    (m) => m.media.volumeLevel,
    same,
  ],
  [
    "media volume panel: opens as Bubble Card's, and still with reduced motion",
    [
      [
        "button.close transform translateX(14px) → 200 ease",
        "div.panel opacity 0→1 200 ease",
        "div.track transform translateX(14px) → 200 ease",
        "tgs-sub-button.main opacity 1→0 300 ease",
        "tgs-sub-button.plain opacity 1→0 300 ease",
        "tgs-sub-button.plain opacity 1→0 300 ease",
        "tgs-sub-button.plain opacity 1→0 300 ease",
        "tgs-sub-button.plain opacity 1→0 300 ease",
        "tgs-sub-button.plain transform translateX(14px) → 200 ease",
      ],
      0,
    ],
    (m) => m.panelMotion,
    same,
  ],
  ["media volume panel: slider height", 42, (m) => m.media.panel?.[0], near],
  ["media volume panel: slider radius", 28, (m) => m.media.panel?.[1], near],
  [
    "media volume panel: mute and close",
    [42, 42],
    (m) => m.media.panel?.slice(2, 4),
    (a, b) => !!a && a.every((x, i) => near(x, b[i])),
  ],
  [
    "media volume panel: min_volume and max_volume",
    [10, 80],
    (m) => m.media.panel?.slice(4),
    (a, b) => !!a && a.every((x, i) => x === b[i]),
  ],
  [
    "media cover background: blur, opacity, clipped",
    ["blur(50px)", 0.5, "hidden"],
    (m) => m.media.artwork,
    (a, b) => !!a && a[0] === b[0] && near(a[1], b[1], 0.01) && a[2] === b[2],
  ],
  ["list: one-line row", 40, (m) => m.list.rows[0], near],
  ["list: two-line row (template-entity-row's lines)", 44.78, (m) => m.list.rows[1], near],
  [
    "list row: icon and text x, as Home Assistant's entities card (HA-12)",
    [25, 73],
    (m) => m.list.x,
    (a, b) => a.every((x, i) => near(x, b[i])),
  ],
  ["titled list: first row, inside the border", 65, (m) => m.titled.firstRow, near],
  [
    "Press: 62x32 pill, right edge 10px in",
    [62, 32, -10, 1],
    (m) => m.titled.press,
    (a, b) => a.every((x, i) => near(x, b[i])),
  ],
  ["Press: colour", dark ? [55, 200, 253] : [0, 154, 199], (m) => m.titled.pressColor, sameRgb],
  ["list: gap between rows", 8, (m) => m.list.gap, near],
  [
    "visible_rows 2 of 4: two rows tall, scrolls to the rest",
    [88, 1],
    (m) => m.scrolling,
    (a, b) => near(a[0], b[0]) && a[1] === b[1],
  ],
  [
    "bullets: text, wrapped line and bullet x, line pitch, as Home Assistant's markdown list",
    true,
    (m) => m.markdown,
    (a) => a.ours.every((x, i) => near(x, a.theirs[i], 0.5)),
  ],
  ["bullet icon: its colour and 16px", ["rgb(244, 67, 54)", 16], (m) => m.markdown.icon, same],
  [
    "divider: x, width, colour, space above and below, as the entities card's footer line",
    true,
    (m) => m.stacks,
    (a) => same(a.ours, a.theirs),
  ],
  [
    "graph: under the rows, edge to edge, its height, as the entities card's graph footer",
    true,
    (m) => m.graph,
    (a) => same(a.ours, a.theirs),
  ],
  [
    "divider: goes with a footer that hides, the stack as tall as without it",
    [true, false],
    (m) => m.stacks.gone,
    same,
  ],
  [
    "dividers: only between shown parts, once",
    "|- + |+ |- - |- + |-".split(" "),
    (m) => m.stacks.lines,
    same,
  ],
  [
    "stack side by side: equal widths, a 1px line standing up between",
    [true, "1px", true],
    (m) => m.stacks.across,
    same,
  ],
  [
    "on and off: the tint fades in 1.5 s, as Bubble Card's (TS-85)",
    ["opacity 1.5s ease"],
    (m) => [m.onOff.moving.tint],
    same,
  ],
  [
    "on and off: the icon's colour in 0.3 s",
    ["color 0.3s ease-in-out"],
    (m) => [m.onOff.moving.icon],
    same,
  ],
  [
    "on and off: the slider's fill and its colour in 0.5 s",
    ["clip-path, background-color 0.5s, 0.5s ease-in-out, ease-in-out"],
    (m) => [m.onOff.moving.fill],
    same,
  ],
  [
    "on and off: a tinted sub-button's background in 0.5 s",
    ["background-color 0.5s ease-in-out"],
    (m) => [m.onOff.moving.sub],
    same,
  ],
  [
    "turned off: the tint still fading halfway, gone after",
    true,
    (m) =>
      m.onOff.moving.on > 0.15 &&
      m.onOff.moving.halfway > 0.02 &&
      m.onOff.moving.halfway < m.onOff.moving.on &&
      m.onOff.moving.off === 0,
    same,
  ],
  [
    "with reduced motion: nothing fades (Bubble Card fades anyway)",
    true,
    (m) => m.onOff.still.halfway === 0 && m.onOff.still.tint.includes(" 0s "),
    same,
  ],
  ["stack with nothing shown: takes no place", 0, (m) => m.stacks.empty, same],
  [
    "card features under a button: as high as a tile card's, and as many area controls as an area card's",
    true,
    (m) => m.features,
    (a) => a.theirs.every((value) => value > 0) && same(a.ours, a.theirs),
  ],
  ["italic: title_style and a text item", ["italic", "italic"], (m) => m.markdown.italic, same],
  [
    "tabs: the bar as Home Assistant's segmented control (height, corners, background, its opacity, the picked tab filled)",
    true,
    (m) => m.segmented,
    (a) => a.theirs[0] > 0 && same(a.ours, a.theirs),
  ],
];

/**
 * Bullets against Home Assistant's markdown card's list (finding 57), both in the default theme on
 * a dashboard, where the markdown card can be made: it reads its connection from the app, so both
 * are placed inside it. Its marker is no element, so both bullets are read from the screenshot
 * (HA-8: worked out from a "• " instead, it hid a dot 1px smaller and 7px nearer the text).
 */
async function againstMarkdown(context) {
  const page = await context.newPage();
  await page.goto(`${BASE}/tangram-dev/home-replica`);
  await page.waitForFunction(
    () => customElements.get("tangram-list") && window.loadCardHelpers,
    null,
    {
      timeout: 30000,
    },
  );
  const LONG = "A second item that is long enough to wrap onto another line of the card";
  const measured = await page.evaluate(async (LONG) => {
    const app = document.querySelector("home-assistant");
    const helpers = await window.loadCardHelpers();
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:0;left:0;z-index:9999;width:400px";
    app.shadowRoot.append(box);
    const theirs = helpers.createCardElement({ type: "markdown", content: `- One\n- ${LONG}` });
    const row = { show_icon: false, value: false, wrap: true };
    const ours = document.createElement("tangram-list");
    ours.setConfig({
      type: "custom:tangram-list",
      bullet: true,
      rows: [
        { ...row, title: { text: "One" } },
        { ...row, title: { text: LONG } },
      ],
    });
    const icons = document.createElement("tangram-list");
    icons.setConfig({
      type: "custom:tangram-list",
      style: { title_style: "italic" },
      rows: [
        {
          ...row,
          bullet: "mdi:check",
          bullet_color: "red",
          title: { text: "Plain" },
          subtitle: { text: "Italic", italic: true },
        },
      ],
    });
    for (const card of [theirs, ours, icons]) {
      card.hass = app.hass;
      card.style.display = "block";
      box.append(card);
    }
    const deep = (root, selector, found = []) => {
      for (const element of (root.shadowRoot ?? root).querySelectorAll("*")) {
        if (element.matches(selector)) found.push(element);
        if (element.shadowRoot) deep(element, selector, found);
      }
      return found;
    };
    for (let wait = 0; wait < 100 && !deep(theirs, "li").length; wait++)
      await new Promise((resolve) => setTimeout(resolve, 100));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const left = (card) => deep(card, "ha-card")[0].getBoundingClientRect().left;
    const lines = (node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return [...range.getClientRects()];
    };
    // Theirs: the items' lines.
    const items = deep(theirs, "li");
    const theirLines = items.flatMap((item) => lines(item.firstChild));
    // Ours: the titles' lines and the bullet character.
    const titles = deep(ours, "tgs-row").map((row) => deep(deep(row, ".title")[0], "bdi")[0]);
    const ourLines = titles.flatMap((title) => lines(title));
    const rectOf = (card) => {
      const b = card.getBoundingClientRect();
      return [b.left, b.top, b.width, b.height];
    };
    const icon = deep(icons, ".bullet > ha-icon")[0];
    const colour = getComputedStyle(icon).color;
    const shape = (all, card, dotLeft, dotRight) => [
      all[0].left - left(card),
      all[2].left - left(card),
      dotLeft,
      dotRight,
      all[2].top - all[1].top,
      all.length,
    ];
    // The bullets' x is read from the screenshot: a list's disc is painted, not a character.
    return {
      theirs: shape(theirLines, theirs, 0, 0),
      ours: shape(ourLines, ours, 0, 0),
      boxes: [rectOf(theirs), rectOf(ours)],
      icon: [colour, icon.getBoundingClientRect().width],
      italic: [
        getComputedStyle(deep(icons, ".title")[0]).fontStyle,
        getComputedStyle(deep(deep(icons, ".subtitle")[0], "i")[0]).fontStyle,
      ],
    };
  }, LONG);
  // Each bullet: the first painted columns from the card's left, on its first line.
  const shot = pixels(await page.screenshot());
  const width = page.viewportSize().width;
  measured.boxes.forEach(([x, y, , height], i) => {
    const at = (px, py) => shot[py * width + px];
    const ground = at(Math.round(x + 4), Math.round(y + height / 2));
    const painted = [];
    for (let px = Math.round(x) + 2; px < x + 56; px++)
      for (let py = Math.round(y) + 2; py < y + 40; py++) {
        const c = at(px, py);
        if (c.reduce((sum, v, k) => sum + Math.abs(v - ground[k]), 0) > 90)
          painted.push(px - Math.round(x));
      }
    const side = i ? measured.ours : measured.theirs;
    side[2] = Math.min(...painted);
    side[3] = Math.max(...painted);
  });
  delete measured.boxes;
  await page.close();
  return measured;
}

/**
 * Stacks (finding 58): a divider against the line over the footer of Home Assistant's entities
 * card, measured in the same page; and where dividers are drawn as parts hide.
 */
/**
 * A graph under a list in a stack, against Home Assistant's entities card with its graph footer:
 * the gap under the last row, the graph's width and height, and how far it ends from the card's
 * bottom. The list says it wants no space under its rows, as the composition in the docs does.
 */
/**
 * HA-5: the volume panel opening, as Bubble Card's: the five commands fade in 300 ms, and the
 * panel and its parts (opacity, then 14px) in 200 ms, eased; and with reduced motion, nothing.
 * Returns [what moves without reduced motion, how many animations with it].
 */
async function panelMotion(page) {
  const open = () =>
    page.evaluate(async () => {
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
      const host = deep(window.parityCards.media, "tgs-button")[0];
      host.shadowRoot.getAnimations({ subtree: true }).forEach((animation) => animation.finish());
      host.panel = undefined;
      await host.updateComplete;
      host.dispatchEvent(new CustomEvent("tgs-panel", { detail: "volume" }));
      await host.updateComplete;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const moves = host.shadowRoot.getAnimations({ subtree: true }).map((animation) => {
        const { duration, easing } = animation.effect.getTiming();
        const frames = animation.effect.getKeyframes();
        const what = frames[0].transform ? `transform ${frames[0].transform}` : "opacity";
        return `${animation.effect.target.localName}.${animation.effect.target.className.trim() || "-"} ${what} ${frames[0].opacity ?? ""}→${frames.at(-1).opacity ?? ""} ${duration} ${easing}`;
      });
      host.panel = undefined;
      await host.updateComplete;
      return moves;
    });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const moving = (await open()).sort();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const still = (await open()).length;
  return [moving, still];
}

/**
 * TS-85: on and off as Bubble Card 3.4.3 animates them, measured 2026-12-14 by plain CSS transitions
 * alone: its tint fades in its own colour over 1.5 s (ease), the icon's colour takes 0.3 s and the
 * slider's fill and a sub-button's background 0.5 s (ease-in-out). A light with a slider, a tint and
 * a tinted sub-button is turned off; what moves is read before, halfway and after, and again with
 * reduced motion, where ours, unlike Bubble Card, does not move.
 */
async function onOff(page) {
  const run = () =>
    page.evaluate(async () => {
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
      const app = document.querySelector("home-assistant");
      const light = (on) => ({
        entity_id: "light.parity_motion",
        state: on ? "on" : "off",
        last_changed: "",
        last_updated: "",
        context: {},
        attributes: {
          friendly_name: "Motion",
          supported_color_modes: ["brightness"],
          color_mode: on ? "brightness" : null,
          brightness: on ? 128 : null,
        },
      });
      const hassWith = (on) => ({
        ...app.hass,
        states: { ...app.hass.states, "light.parity_motion": light(on) },
      });
      const card = document.createElement("tangram-button");
      card.setConfig({
        type: "custom:tangram-button",
        entity: "light.parity_motion",
        tint: true,
        style: { tint_opacity: 30 },
        slider: {},
        sub_buttons: [{ entity: "light.parity_motion", tint: true }],
      });
      card.hass = hassWith(true);
      card.style.cssText = "position:fixed;top:0;left:0;width:300px;z-index:9999";
      document.body.append(card);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const timing = (element) => {
        const style = getComputedStyle(element);
        return `${style.transitionProperty} ${style.transitionDuration} ${style.transitionTimingFunction}`;
      };
      const tint = deep(card, ".tint")[0];
      const fill = deep(card, ".fill")[0];
      const sub = deep(deep(card, "tgs-sub-button")[0], "button")[0];
      const icon = deep(deep(card, "tgs-icon")[0], "ha-state-icon, ha-icon")[0];
      const opacity = () => Number(getComputedStyle(deep(card, ".tint")[0] ?? card).opacity);
      const result = {
        tint: timing(tint),
        icon: timing(icon),
        fill: timing(fill),
        sub: timing(sub),
        on: opacity(),
      };
      card.hass = hassWith(false);
      await new Promise((resolve) => setTimeout(resolve, 700));
      result.halfway = opacity();
      await new Promise((resolve) => setTimeout(resolve, 1200));
      result.off = opacity();
      card.remove();
      return result;
    });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const moving = await run();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const still = await run();
  return { moving, still };
}

/**
 * Home Assistant's card features under a button, against its tile card: the height of a brightness
 * bar; and its area controls on a button with an `area`, against its area card: how many, how high.
 */
async function againstFeatures(context) {
  const page = await context.newPage();
  await page.goto(`${BASE}/tangram-dev/home-replica`);
  await page.waitForFunction(
    () => customElements.get("tangram-button") && window.loadCardHelpers,
    null,
    { timeout: 30000 },
  );
  await fillKitchen(page);
  await page.waitForTimeout(1000);
  const measured = await page.evaluate(async () => {
    const app = document.querySelector("home-assistant");
    const helpers = await window.loadCardHelpers();
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:0;left:0;z-index:9999;width:400px";
    app.shadowRoot.append(box);
    const entity = "light.kitchen_lights";
    const bar = [{ type: "light-brightness" }];
    const controls = [{ type: "area-controls" }];
    const ours = (config) => {
      const card = document.createElement("tangram-button");
      card.setConfig({ type: "custom:tangram-button", ...config });
      return card;
    };
    const cards = [
      helpers.createCardElement({ type: "tile", entity, features: bar }),
      helpers.createCardElement({ type: "area", area: "kitchen", features: controls }),
      ours({ entity, features: bar }),
      ours({ area: "kitchen", features: controls }),
    ];
    for (const card of cards) {
      card.hass = app.hass;
      card.style.display = "block";
      box.append(card);
    }
    const deep = (root, selector, found = []) => {
      for (const element of (root.shadowRoot ?? root).querySelectorAll("*")) {
        if (element.matches(selector)) found.push(element);
        if (element.shadowRoot) deep(element, selector, found);
      }
      return found;
    };
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const height = (card) => deep(card, "hui-card-feature")[0]?.offsetHeight ?? 0;
    const count = (card) => deep(card, "ha-control-button").length;
    const read = (light, area) => [height(light), height(area), count(area)];
    return { theirs: read(cards[0], cards[1]), ours: read(cards[2], cards[3]) };
  });
  await page.close();
  return measured;
}

/**
 * Tabs' segmented bar against Home Assistant's segmented control, as its tile card draws a
 * climate's modes as icons: height, corners, the background under the options and the picked one.
 */
async function againstSegmented(context) {
  const page = await context.newPage();
  await page.goto(`${BASE}/tangram-dev/home-replica`);
  await page.waitForFunction(
    () => customElements.get("tangram-tabs") && window.loadCardHelpers,
    null,
    { timeout: 30000 },
  );
  const measured = await page.evaluate(async () => {
    const app = document.querySelector("home-assistant");
    const helpers = await window.loadCardHelpers();
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:0;left:0;z-index:9999;width:400px";
    app.shadowRoot.append(box);
    const entity = Object.keys(app.hass.states).find(
      (id) => id.startsWith("climate.") && app.hass.states[id].attributes.hvac_modes?.length > 1,
    );
    const modes = app.hass.states[entity].attributes.hvac_modes;
    const theirs = helpers.createCardElement({
      type: "tile",
      entity,
      features: [{ type: "climate-hvac-modes", style: "icons", hvac_modes: modes }],
    });
    const ours = document.createElement("tangram-tabs");
    ours.setConfig({
      type: "custom:tangram-tabs",
      tabs: modes.map((mode) => ({ name: mode, cards: [] })),
    });
    for (const card of [theirs, ours]) {
      card.hass = app.hass;
      card.style.display = "block";
      box.append(card);
    }
    const deep = (root, selector, found = []) => {
      for (const element of (root.shadowRoot ?? root).querySelectorAll("*")) {
        if (element.matches(selector)) found.push(element);
        if (element.shadowRoot) deep(element, selector, found);
      }
      return found;
    };
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const read = (bar, background, option) => {
      const under = getComputedStyle(background, "::before");
      return [
        bar.getBoundingClientRect().height,
        parseFloat(getComputedStyle(bar).borderTopLeftRadius),
        parseFloat(getComputedStyle(option).borderTopLeftRadius),
        under.backgroundColor,
        Number(under.opacity),
        Number(getComputedStyle(option, "::before").opacity),
      ];
    };
    const select = deep(theirs, "ha-control-select")[0];
    const container = select.shadowRoot.querySelector(".container");
    const selected = select.shadowRoot.querySelector(".option.selected");
    const list = deep(ours, "[role=tablist]")[0];
    const picked = deep(ours, "tgs-tab[aria-selected=true]")[0];
    return {
      theirs: read(select, container, selected),
      ours: read(list, list, picked),
    };
  });
  await page.close();
  return measured;
}

async function againstGraph(context) {
  const page = await context.newPage();
  await page.goto(`${BASE}/tangram-dev/home-replica`);
  await page.waitForFunction(
    () => customElements.get("tangram-stack") && window.loadCardHelpers,
    null,
    { timeout: 30000 },
  );
  const measured = await page.evaluate(async () => {
    const app = document.querySelector("home-assistant");
    const helpers = await window.loadCardHelpers();
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:0;left:0;z-index:9999;width:400px";
    app.shadowRoot.append(box);
    const sensor = "sensor.outside_temperature";
    const theirs = helpers.createCardElement({
      type: "entities",
      entities: [sensor],
      footer: { type: "graph", entity: sensor },
    });
    const ours = document.createElement("tangram-stack");
    ours.setConfig({
      type: "custom:tangram-stack",
      parts: [
        { type: "list", style: { padding: "8 8 0" }, rows: [{ entity: sensor }] },
        { type: "graph", entity: sensor },
      ],
    });
    for (const card of [theirs, ours]) {
      card.hass = app.hass;
      card.style.display = "block";
      box.append(card);
    }
    const deep = (root, selector, found = []) => {
      for (const element of (root.shadowRoot ?? root).querySelectorAll("*")) {
        if (element.matches(selector)) found.push(element);
        if (element.shadowRoot) deep(element, selector, found);
      }
      return found;
    };
    const graphOf = (card) => deep(card, "hui-graph-header-footer")[0];
    for (let wait = 0; wait < 100 && !(graphOf(theirs) && graphOf(ours)); wait++)
      await new Promise((resolve) => setTimeout(resolve, 100));
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const rect = (element) => element.getBoundingClientRect();
    const measure = (card, rows) => {
      const graph = rect(graphOf(card));
      const row = rect(deep(card, rows).at(-1));
      const frame = rect(deep(card, "ha-card")[0]);
      return [graph.top - row.bottom, graph.width, graph.height, frame.bottom - graph.bottom].map(
        Math.round,
      );
    };
    const result = {
      theirs: measure(theirs, "hui-sensor-entity-row"),
      ours: measure(ours, "tgs-row"),
    };
    box.remove();
    return result;
  });
  await page.close();
  return measured;
}

async function stacks(context) {
  const page = await context.newPage();
  await page.goto(`${BASE}/tangram-dev/home-replica`);
  await page.waitForFunction(
    () => customElements.get("tangram-stack") && window.loadCardHelpers,
    null,
    { timeout: 30000 },
  );
  const measured = await page.evaluate(async () => {
    const app = document.querySelector("home-assistant");
    const helpers = await window.loadCardHelpers();
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:0;left:0;z-index:9999;width:400px";
    app.shadowRoot.append(box);
    const stack = (config) => {
      const card = document.createElement("tangram-stack");
      card.setConfig(config);
      return card;
    };
    const list = { type: "list", rows: [{ entity: "sun.sun" }] };
    const text = (name, hidden) => ({ type: "text", title: { text: name }, hidden });
    const cards = {
      theirs: helpers.createCardElement({
        type: "entities",
        entities: ["sun.sun"],
        footer: { type: "buttons", entities: ["sun.sun"] },
      }),
      ours: stack({ parts: [list, { type: "divider" }, { type: "row", entity: "sun.sun" }] }),
      gone: stack({
        parts: [list, { type: "divider" }, { type: "row", entity: "sun.sun", hidden: true }],
      }),
      alone: stack({ parts: [list] }),
      lines: stack({
        parts: [
          { type: "divider" },
          text("A"),
          { type: "divider" },
          { type: "divider" },
          text("B", true),
          { type: "divider" },
          text("C"),
          { type: "divider" },
        ],
      }),
      across: stack({
        direction: "horizontal",
        parts: [
          { type: "button", entity: "sun.sun" },
          { type: "divider" },
          { type: "button", entity: "sun.sun" },
        ],
      }),
      empty: stack({ parts: [{ type: "divider" }, text("A", true)] }),
    };
    for (const card of Object.values(cards)) {
      card.hass = app.hass;
      card.style.cssText = "display:block;margin-bottom:8px";
      box.append(card);
    }
    const deep = (root, selector, found = []) => {
      for (const element of (root.shadowRoot ?? root).querySelectorAll("*")) {
        if (element.matches(selector)) found.push(element);
        if (element.shadowRoot) deep(element, selector, found);
      }
      return found;
    };
    for (let wait = 0; wait < 100 && !deep(cards.theirs, "li.divider").length; wait++)
      await new Promise((resolve) => setTimeout(resolve, 100));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const rect = (element) => element.getBoundingClientRect();
    const frame = (card) => rect(deep(card, "ha-card")[0]);
    // The line's x and width in the card, its colour, and the space above and below it.
    const line = (card, divider, above, below) => [
      rect(divider).left - frame(card).left,
      rect(divider).width,
      getComputedStyle(divider).borderBottomColor,
      rect(divider).top - rect(above).bottom,
      rect(below).top - rect(divider).bottom,
    ];
    const ourRows = deep(cards.ours, "tgs-row");
    const parts = (card) => deep(card, "tgs-stack-part");
    const shown = (element) => getComputedStyle(element).display !== "none";
    const across = parts(cards.across);
    return {
      theirs: line(
        cards.theirs,
        deep(cards.theirs, "li.divider")[0],
        deep(cards.theirs, "hui-simple-entity-row")[0],
        deep(cards.theirs, "hui-buttons-base")[0],
      ),
      ours: line(cards.ours, parts(cards.ours)[1], ourRows[0], ourRows[1]),
      gone: [frame(cards.gone).height === frame(cards.alone).height, shown(parts(cards.gone)[1])],
      lines: parts(cards.lines).map(
        (part) => (part.hasAttribute("divider") ? "|" : "") + (shown(part) ? "+" : "-"),
      ),
      across: [
        Math.round(rect(across[0]).width) === Math.round(rect(across[2]).width),
        getComputedStyle(across[1]).borderInlineEndWidth,
        Math.round(rect(across[1]).height) === Math.round(rect(across[0]).height),
      ],
      empty: cards.empty.offsetHeight,
    };
  });
  await page.close();
  return measured;
}

const tokens = await login();
const browser = await chromium.launch({
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});
let failed = 0;
try {
  for (const mode of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: 400, height: 3200 },
      reducedMotion: "reduce",
      colorScheme: mode,
    });
    await context.addInitScript((tokens) => {
      localStorage.hassTokens = JSON.stringify(tokens);
    }, tokens);
    // Only the Bubble Card theme set here: not the global one the instance was last given.
    await context.addInitScript(withoutGlobalTheme);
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
          const { _tag, ...rest } = config;
          const card = document.createElement(_tag ?? "tangram-button");
          card.setConfig(rest);
          card.hass = hass;
          card.style.cssText = "display:block;margin-bottom:8px";
          box.append(card);
          cards[name] = card;
          window.parityCards = cards;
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
        const subButtons = deep(cards.tinted, "tgs-sub-button");
        const menuSub = one(cards.menu, "tgs-sub-button");
        const mediaCard = rect(one(cards.media, "ha-card"));
        const mediaSubs = deep(cards.media, ".row tgs-sub-button");
        const mediaButton = (sub) => sub.shadowRoot.querySelector("button");
        const iconIn = (sub) => deep(sub, "ha-state-icon, ha-icon")[0];
        // The volume panel: opened by the volume button, measured, then closed.
        mediaButton(mediaSubs[3]).dispatchEvent(
          new PointerEvent("pointerdown", { bubbles: true, composed: true, isPrimary: true }),
        );
        mediaButton(mediaSubs[3]).dispatchEvent(
          new PointerEvent("pointerup", { bubbles: true, composed: true, isPrimary: true }),
        );
        await new Promise((resolve) => setTimeout(resolve, 800));
        const track = one(cards.media, ".panel .track");
        const fillEl = track && one(one(cards.media, ".panel tgs-slider"), ".fill");
        const volumeFill = fillEl ? rgb(cs(fillEl).backgroundColor) : undefined;
        const panel = track
          ? [
              rect(track).height,
              parseFloat(cs(track).borderTopLeftRadius),
              rect(one(cards.media, ".panel tgs-sub-button")).width,
              rect(one(cards.media, ".panel .close")).width,
              ...["aria-valuemin", "aria-valuemax"].map((name) =>
                Number(
                  deep(one(cards.media, ".panel tgs-slider"), "[role=slider]")[0]?.getAttribute(
                    name,
                  ),
                ),
              ),
            ]
          : undefined;
        // HA-4: the level at the panel's end, as Bubble Card's: [text, size, opacity, from the end].
        const level = track ? one(cards.media, ".panel tgs-slider") : undefined;
        const levelText = level ? deep(level, ".value")[0] : undefined;
        const volumeLevel = levelText
          ? [
              levelText.textContent.trim(),
              parseFloat(cs(levelText).fontSize),
              Number(cs(levelText).opacity),
              Math.round(rect(track).right - rect(deep(levelText, "bdi")[0]).right),
            ]
          : undefined;
        // Closed again, so that what is painted under it can be read.
        const panelHost = track ? one(cards.media, ".panel").getRootNode().host : undefined;
        if (panelHost) {
          panelHost.panel = undefined;
          await panelHost.updateComplete;
        }
        const artwork = one(cards.media, ".artwork.now");
        artwork?.getAnimations().forEach((animation) => animation.finish());
        const rows = deep(cards.list, "tgs-row").map((row) => rect(row));
        const titledRows = deep(cards.titled, "tgs-row");
        const titledBox = rect(cards.titled);
        const press = one(cards.titled, "button.press");
        /** Boxes to read painted colours in, a little larger than the element. */
        const around = (e) => {
          const r = rect(e);
          return [r.left - 2, r.top - 2, r.width + 4, r.height + 4].map(Math.round);
        };
        const boxes = {
          onsub: deep(cards.onsub, "tgs-sub-button").map((sub) => around(iconIn(sub))),
          sensorIcon: around(one(cards.sensor, "ha-state-icon")),
          whiteIcon: around(one(cards.white, "ha-state-icon")),
          // A small box inside the filled part (90%): past the text, above the bottom corners.
          whiteFill: (() => {
            const r = rect(one(cards.white, ".fill"));
            return [r.left + r.width * 0.75, r.bottom - 10, 6, 4].map(Math.round);
          })(),
          offIcon: around(plainIcon),
          rowIcon: around(one(one(cards.list, "tgs-row"), "ha-state-icon, ha-icon")),
          subheading: around(one(cards.subheading, "tgs-line")),
          mediaIcons: mediaSubs.map((sub) => around(iconIn(sub))),
          mediaMain: around(mediaButton(mediaSubs[4])),
          tinted: deep(cards.tinted, "tgs-sub-button").map((sub) => around(mediaButton(sub))),
          lightsub: deep(cards.lightsub, "tgs-sub-button").map((sub) => around(mediaButton(sub))),
          cover: around(mediaButton(one(cards.cover, "tgs-sub-button"))),
          press: around(press),
        };
        return {
          boxes,
          text,
          plain: {
            card: [
              rect(one(cards.plain, "ha-card")).width,
              rect(one(cards.plain, "ha-card")).height,
            ],
            circle: within(cards.plain, ".icon"),
            title: [
              within(cards.plain, ".title")[1],
              parseFloat(cs(one(cards.plain, ".title")).lineHeight),
              within(cards.plain, ".title")[0],
            ],
            icon: Number(cs(iconOf(cards.plain)).opacity) * Number(cs(plainIcon).opacity),
            iconIsText: rgb(cs(plainIcon).color).every((c, i) => Math.abs(c - text[i]) <= 1),
          },
          tinted: {
            subs,
            pitch: rect(subButtons[1]).left - rect(subButtons[0]).right,
          },
          // The card's own fade, then the strongest fade of its text inside it.
          goneDisabled: [
            Number(cs(one(cards.goneDisabled, "ha-card")).opacity),
            Number(cs(one(cards.goneDisabled, "ha-card")).opacity) *
              Number(cs(one(cards.goneDisabled, ".text")).opacity),
          ],
          gone: {
            opacity: Number(cs(one(cards.gone, "ha-card")).opacity),
            icon:
              Number(cs(iconOf(cards.gone)).opacity) *
              Number(cs(one(cards.gone, "ha-state-icon")).opacity),
          },
          menu: {
            arrowGap: rect(cardArrow).left - rect(menuSub).right,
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
          light: {
            fill: clip ? 1 - Number(clip[1]) / 100 : NaN,
            opacity: Number(cs(one(cards.light, ".fill")).opacity),
          },
          ...Object.fromEntries(
            ["heading", "subheading"].map((name) => {
              const card = cards[name];
              const box = card.getBoundingClientRect();
              const text = one(card, "tgs-line");
              const icon = one(card, "ha-state-icon, ha-icon");
              const style = cs(text);
              return [
                name,
                [
                  box.height,
                  parseFloat(style.fontSize),
                  Number(style.fontWeight),
                  rect(text).left - box.left,
                  ...(name === "heading" ? [rect(icon).left - box.left, rect(icon).width] : []),
                  ...(name === "subheading" ? [rgb(style.color)] : []),
                ],
              ];
            }),
          ),
          plainclimate: rgb(cs(one(cards.plainclimate, "ha-state-icon")).color),
          picker: rect(deep(one(cards.picker, "tgs-sub-button"), "button")[0]).width,
          picture: (() => {
            const card = cs(one(cards.picture, "ha-card"));
            // The border is an inset shadow over the card; its width is the shadow's spread.
            const border = getComputedStyle(one(cards.picture, "ha-card.picture"), "::after");
            const spread = /([\d.]+)px inset/.exec(border.boxShadow)?.[1];
            return [parseFloat(card.borderTopLeftRadius), parseFloat(spread)];
          })(),
          rowIcon: (() => {
            const probe = document.createElement("div");
            probe.style.color = "var(--state-icon-color)";
            box.append(probe);
            const want = cs(probe).color;
            probe.remove();
            return cs(one(one(cards.list, "tgs-row"), "ha-state-icon, ha-icon")).color === want;
          })(),
          fan: (() => {
            const tint = one(cards.fan, ".tint");
            const fill = one(cards.fan, ".fill");
            return [
              tint ? Number(cs(tint).opacity) : 0,
              Number(cs(fill).opacity),
              ...rgb(cs(fill).backgroundColor),
            ];
          })(),
          white: {
            icon: rgb(cs(one(cards.white, "ha-state-icon")).color),
            fill: rgb(cs(one(cards.white, ".fill")).backgroundColor),
          },
          offsub: {
            icon: (() => {
              const sub = one(cards.offsub, "tgs-sub-button");
              return Number(cs(one(sub, "tgs-icon")).opacity) * Number(cs(iconIn(sub)).opacity);
            })(),
          },
          onsub: deep(cards.onsub, "tgs-sub-button").map((sub) =>
            rgb(cs(iconIn(sub)).color).every((c, i) => Math.abs(c - text[i]) <= 1),
          ),
          lightsub: deep(cards.lightsub, "tgs-sub-button").map((sub) =>
            rgb(cs(mediaButton(sub)).backgroundColor),
          ),
          cover: {
            sub: rgb(cs(mediaButton(one(cards.cover, "tgs-sub-button"))).backgroundColor),
          },
          media: {
            at: mediaSubs.map((sub) => Math.round(mediaCard.right - rect(sub).left)),
            main: [rect(mediaSubs[4]).width, rect(mediaSubs[4]).height],
            mainColor: rgb(cs(mediaButton(mediaSubs[4])).backgroundColor),
            volumeFill,
            power: rgb(cs(iconIn(mediaSubs[0])).color),
            textIcons: mediaSubs
              .slice(1, 4)
              .every((sub) =>
                rgb(cs(iconIn(sub)).color).every((c, i) => Math.abs(c - text[i]) <= 1),
              ),
            panel,
            volumeLevel,
            artwork: artwork
              ? [
                  cs(artwork).filter,
                  Number(cs(artwork).opacity),
                  cs(artwork.parentElement).overflow,
                ]
              : undefined,
          },
          titled: {
            // From inside the card's border, whose room is padding: Home Assistant's 66 includes
            // its 1px one.
            firstRow:
              rect(titledRows[0]).top -
              rect(one(cards.titled, "ha-card")).top -
              parseFloat(cs(one(cards.titled, "ha-card")).paddingTop),
            press: [
              rect(press).width,
              rect(press).height,
              Math.round(rect(press).right - titledBox.right),
              parseFloat(cs(press).borderTopLeftRadius) >= 999 ? 1 : 0,
            ],
            pressColor: rgb(cs(press).color),
          },
          scrolling: (() => {
            const box = one(cards.scrolling, ".rows");
            return [rect(box).height, box.scrollHeight > box.clientHeight + 40 ? 1 : 0];
          })(),
          list: {
            // HA-12: the first row's icon and text from the card's left, painted glyphs aside.
            x: (() => {
              const row = deep(cards.list, "tgs-row")[0];
              const left = rect(cards.list).left;
              const text = deep(deep(row, ".title")[0], "bdi")[0];
              return [
                Math.round(rect(one(row, "ha-state-icon")).left - left),
                Math.round(rect(text).left - left),
              ];
            })(),
            rows: rows.map((r) => r.height),
            gap: rows.length > 1 ? rows[1].top - rows[0].bottom : NaN,
          },
        };
      },
      { THEME: themeIn(mode), STATES, CARDS },
    );
    // Colours as painted, in place of computed ones (HA-2): icons and text by their ink, the
    // backgrounds of sub-buttons and buttons by their commonest colour.
    const { boxes, text } = measured;
    const ink = async (box) => (await painted(page, box)).ink;
    const fill = async (box) => (await painted(page, box)).background;
    const isText = (colour) => colour.every((c, i) => Math.abs(c - text[i]) <= 2);
    // The off icon stays computed: it is painted faded (0.6, checked apart), so its ink is a mix.
    measured.onsub = await Promise.all(boxes.onsub.map(async (box) => isText(await ink(box))));
    measured.white.icon = await ink(boxes.whiteIcon);
    measured.white.fill = await fill(boxes.whiteFill);
    measured.offIcon = await ink(boxes.offIcon);
    measured.rowIconPainted = await ink(boxes.rowIcon);
    measured.sensorIcon = await ink(boxes.sensorIcon);
    measured.subheading[4] = await ink(boxes.subheading);
    const mediaIcons = [];
    for (const box of boxes.mediaIcons) mediaIcons.push(await ink(box));
    measured.media.power = mediaIcons[0];
    measured.media.textIcons = mediaIcons.slice(1, 4).every(isText);
    measured.media.mainIcon = (await painted(page, boxes.mediaMain)).ink;
    measured.media.mainColor = await fill(boxes.mediaMain);
    for (const [i, box] of boxes.tinted.entries()) {
      measured.tinted.subs[i].background = await fill(box);
    }
    measured.lightsub = [];
    for (const box of boxes.lightsub) measured.lightsub.push(await fill(box));
    measured.cover.sub = await fill(boxes.cover);
    measured.titled.pressColor = await ink(boxes.press);
    measured.panelMotion = await panelMotion(page);
    measured.onOff = await onOff(page);
    console.log(`${mode} mode`);
    measured.markdown = await againstMarkdown(context);
    measured.stacks = await stacks(context);
    measured.features = await againstFeatures(context);
    measured.segmented = await againstSegmented(context);
    measured.graph = await againstGraph(context);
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
