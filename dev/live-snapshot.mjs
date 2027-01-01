// Writes src/live/snapshot.json: what the documentation site's live examples need from Home
// Assistant, read from the dev instance, so the examples draw without one:
// - the default theme's variables in light mode (dark mode is src/studio/dark-palette.ts);
// - the states of the entities the dev tangrams name;
// - for every state those entities take in the variants and in the documentation's examples (and
//   the one a toggle leaves), the icon Home Assistant shows (as its SVG path) and the text it
//   formats the state as;
// - the SVG path of every `mdi:` icon the dev tangrams and the documentation's examples name;
// - the styles of Home Assistant's <ha-card>, <ha-icon>, <ha-state-icon> and <ha-svg-icon>;
// - the areas those entities are in, and the icons and words of Home Assistant's area controls,
//   for the site's clones of its tile card and card features (src/live/clones.ts);
// - the few settings the cards read (units, time zone, version).
// And for each variant that needs Home Assistant itself (a template, one of its cards, card
// features), the variant as the Studio draws it, as HTML, in src/live/frozen/TANGRAM/VARIANT.html:
// the site shows it, without presses, where it cannot draw the variant itself (dev/frozen.mjs).
// All of it comes from Home Assistant's frontend (Apache-2.0); the icons are Material Design Icons
// (Pictogrammers, Apache-2.0).
// Run against the dev instance after a Home Assistant upgrade, or after a dev tangram names an
// entity, a state or an icon that is not in the snapshot yet:
//   node dev/live-snapshot.mjs
// It logs in as dev/screens.mjs does (dev/config/.dev-login) and needs a Chromium for
// playwright-core (`CHROMIUM=/path/to/chrome` if it is not where playwright-core looks).
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { runnerImport } from "vite";
import { parse } from "yaml";
import { fileOf, needsHomeAssistant, serialize } from "./frozen.mjs";
import { VARIATIONS } from "../site/examples.mjs";
import { FRAMES } from "../site/home.mjs";
import { fillAreas } from "./areas.mjs";
import { login } from "./login.mjs";
import { variant } from "./studio-menus.mjs";

// Home Assistant's area controls, as src/live/clones-model.ts lists them.
const AREA_CONTROLS = [
  "light",
  "fan",
  "cover-shutter",
  "cover-blind",
  "cover-curtain",
  "cover-shade",
  "cover-awning",
  "cover-garage",
  "cover-gate",
  "cover-door",
  "cover-window",
  "cover-damper",
  "switch",
];

const DEV = dirname(fileURLToPath(import.meta.url));
const ROOT = dirname(DEV);
const BASE = process.env.HA_URL ?? "http://127.0.0.1:8123";
const OUT = join(ROOT, "src/live/snapshot.json");

async function yamlFiles(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true }))
    if (entry.isFile() && entry.name.endsWith(".yaml"))
      found.push(join(entry.parentPath, entry.name));
  return found.sort();
}

/** Every string in a parsed YAML tree. */
function strings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const one of value) strings(one, out);
  else if (value && typeof value === "object")
    for (const [key, one] of Object.entries(value)) strings(one, strings(key, out));
  return out;
}

// What the variants set each entity to: a whole state, or a preset by name.
const tangrams = [];
for (const dir of ["config/tangram", "../custom_components/tangram_studio/shipped/tangrams"])
  for (const file of await yamlFiles(join(DEV, dir)))
    tangrams.push(parse(await readFile(file, "utf8"), { merge: true }));
const named = new Set();
const iconNames = new Set();
const states = new Map();
for (const tangram of tangrams) {
  for (const text of strings(tangram)) {
    for (const [id] of text.matchAll(/\b[a-z_]+\.[a-z0-9_]+\b/g)) named.add(id);
    for (const [icon] of text.matchAll(/\bmdi:[a-z0-9-]+/g)) iconNames.add(icon);
  }
  for (const variant of Object.values(tangram?.variants ?? {}))
    for (const [id, value] of Object.entries(variant?.states ?? {})) {
      if (!states.has(id)) states.set(id, []);
      if (value && typeof value === "object") states.get(id).push(value);
    }
}

// And the icons the cards' code names itself (a fallback, the commands', the stepper's...).
for (const folder of ["cards", "components", "ha", "live", "schema", "tangram"])
  for (const file of await readdir(join(ROOT, "src", folder)))
    if (file.endsWith(".ts") && !file.endsWith(".test.ts"))
      for (const [icon] of (await readFile(join(ROOT, "src", folder, file), "utf8")).matchAll(
        /\bmdi:[a-z0-9-]{2,}/g,
      ))
        iconNames.add(icon);

// And the icons and made-up states the documentation's own examples name: a
// `<!-- live: {...} -->` marker in docs/, a `states="..."` attribute on a hand-written page.
const madeUp = (made) => {
  for (const [id, value] of Object.entries(made ?? {})) {
    if (!states.has(id)) states.set(id, []);
    if (value && typeof value === "object") states.get(id).push(value);
  }
};
for (const folder of ["docs", "site/src/content/docs"])
  for (const file of await readdir(join(ROOT, folder)))
    if (/\.mdx?$/.test(file)) {
      const text = await readFile(join(ROOT, folder, file), "utf8");
      for (const [icon] of text.matchAll(/\bmdi:[a-z0-9-]{2,}/g)) iconNames.add(icon);
      for (const [, made] of text.matchAll(/<!-- live: ([\s\S]*?) -->/g)) madeUp(parse(made));
      for (const [, made] of text.matchAll(/ states="([^"]*)"/g))
        madeUp(JSON.parse(made.replaceAll("&quot;", '"').replaceAll("&amp;", "&")));
    }

// And those of the variations on the Examples pages.
for (const variation of Object.values(VARIATIONS).flat()) {
  for (const [icon] of variation.yaml.matchAll(/\bmdi:[a-z0-9-]{2,}/g)) iconNames.add(icon);
  madeUp(variation.states);
}

// And those of the main page's frames.
for (const { component, states: made } of Object.values(FRAMES).flat()) {
  for (const text of strings(component ?? {}))
    for (const [icon] of text.matchAll(/\bmdi:[a-z0-9-]{2,}/g)) iconNames.add(icon);
  madeUp(made);
}

// And the icons of made-up rooms, and of the Studio's theme editor, which the site shows too, with
// the entities of its preview (`src/live/theme-editor.test.ts` checks that none is missing).
for (const file of ["mock", "piece-picker", "settings-list", "theme-gallery", "theme-pane", "ui"]) {
  const text = await readFile(join(ROOT, "src/studio", `${file}.ts`), "utf8");
  for (const [icon] of text.matchAll(/\bmdi:[a-z0-9-]{2,}/g)) iconNames.add(icon);
}
const { module: gallery } = await runnerImport(join(ROOT, "src/studio/theme-gallery.ts"), {
  configFile: false,
  logLevel: "error",
});
madeUp(gallery.GALLERY_STATES);

const tokens = await login();
const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
try {
  const context = await browser.newContext({ colorScheme: "light" });
  await context.addInitScript((t) => (localStorage.hassTokens = JSON.stringify(t)), tokens);
  const page = await context.newPage();
  await page.goto(`${BASE}/profile`);
  await fillAreas(page);
  await page.waitForFunction(() => document.querySelector("home-assistant")?.hass?.states, null, {
    timeout: 30000,
  });
  const snapshot = await page.evaluate(
    async ({ named, mocked, iconNames, controlKinds }) => {
      const app = document.querySelector("home-assistant");
      // A domain's state names are loaded only when the instance has an entity of it, and the
      // examples' entities are mostly made up: load them for every domain they use.
      const domains = new Set([...named, ...Object.keys(mocked)].map((id) => id.split(".")[0]));
      for (const domain of domains)
        await app.hass.loadBackendTranslation("entity_component", domain);
      await new Promise((resolve) => setTimeout(resolve, 500));
      const hass = app.hass;
      const light = {};
      for (const sheet of document.styleSheets) {
        let rules;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of rules)
          if (rule.selectorText === "html")
            for (const name of rule.style)
              if (name.startsWith("--")) light[name] = rule.style.getPropertyValue(name).trim();
      }
      const isTime = (value) => typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value);
      const OWN = new Set(["friendly_name", "icon", "entity_picture", "unit_of_measurement"]);
      const entities = {};
      for (const id of named) {
        const one = hass.states[id];
        if (!one) continue;
        // Without its context (who changed it, by which automation).
        const rest = { ...one };
        delete rest.context;
        // Times of day (the sun's next rising...) say where the instance is, and no example shows them.
        const attributes = Object.fromEntries(
          Object.entries(rest.attributes).filter(([, value]) => !isTime(value)),
        );
        entities[id] = { ...rest, attributes };
      }
      // Each entity in each state it takes: as it is, as each variant sets it, toggled, and set
      // by a press.
      const OPPOSITE = {
        on: "off",
        off: "on",
        open: "closed",
        closed: "open",
        locked: "unlocked",
        unlocked: "locked",
      };
      const cases = [];
      for (const id of new Set([...Object.keys(entities), ...Object.keys(mocked)])) {
        const base = entities[id] ?? { entity_id: id, state: "unknown", attributes: {} };
        const seen = [
          base,
          ...(mocked[id] ?? []).map((m) => ({
            ...base,
            state: m.state ?? base.state,
            attributes: { ...base.attributes, ...m.attributes },
          })),
        ];
        for (const one of [...seen]) {
          const other = OPPOSITE[one.state];
          if (other) seen.push({ ...one, state: other });
          seen.push({ ...one, state: "unavailable" }, { ...one, state: "unknown" });
          // And every state a press can set it to: a climate's modes, a select's options.
          for (const name of ["hvac_modes", "options"])
            for (const state of one.attributes[name] ?? [])
              if (typeof state === "string") seen.push({ ...one, state });
        }
        cases.push(...seen);
      }
      // The path Home Assistant draws for an element (inside its <ha-icon> once it has worked the
      // icon out), once it has stayed the same for half a second: it draws its domain's icon
      // first, and the one for the state when the icons have come.
      const pathOf = async (element) => {
        let path;
        let since = 0;
        for (let tries = 0; tries < 200 && since < 20; tries++) {
          await new Promise((resolve) => setTimeout(resolve, 25));
          const root = element.shadowRoot;
          const inner = root?.querySelector("ha-icon")?.shadowRoot ?? root;
          const now = inner?.querySelector("ha-svg-icon")?.path;
          since = now && now === path ? since + 1 : 0;
          path = now;
        }
        return path;
      };
      const paths = {};
      const icons = {};
      const texts = {};
      const host = document.createElement("div");
      // Inside <home-assistant>: <ha-state-icon> takes the entities, config and connection from
      // its context there, and without them draws only its domain's icon.
      (app.shadowRoot ?? app).append(host);
      // State icons are kept by path, and paths are kept once each.
      const pathIds = new Map();
      const keep = (path) => {
        if (!pathIds.has(path)) {
          const id = `p${pathIds.size}`;
          pathIds.set(path, id);
          paths[id] = path;
        }
        return pathIds.get(path);
      };
      const jobs = [];
      // Attributes as Home Assistant shows them: a number by its unit (a template where {} is the
      // number; brightness is worked out apart), a word in words. A list of options is shown as
      // its current option would be (`preset_modes` as `preset_mode`).
      const numbers = {};
      const words = {};
      const PROBE = 70;
      for (const one of cases) {
        const domain = one.entity_id.split(".")[0];
        for (const [name, value] of Object.entries(one.attributes)) {
          if (typeof value === "number") {
            const shown = hass.formatEntityAttributeValue(one, name, PROBE);
            if (shown.includes(String(PROBE)))
              numbers[`${domain}|${name}`] = shown.replace(String(PROBE), "{}");
          } else if (typeof value === "string" && !OWN.has(name) && !isTime(value)) {
            words[`${domain}|${name}|${value}`] = hass.formatEntityAttributeValue(one, name, value);
          } else if (Array.isArray(value)) {
            const current = name.endsWith("_list") ? name.slice(0, -5) : name.replace(/s$/, "");
            for (const option of value)
              if (typeof option === "string")
                words[`${domain}|${current}|${option}`] = hass.formatEntityAttributeValue(
                  one,
                  current,
                  option,
                );
          }
        }
      }
      for (const one of cases) {
        const key = `${one.entity_id}|${one.state}`;
        if (key in texts) continue;
        texts[key] = hass.formatEntityState(one);
        const element = document.createElement("ha-state-icon");
        element.hass = hass;
        element.stateObj = one;
        host.append(element);
        jobs.push(pathOf(element).then((path) => path && (icons[key] = keep(path))));
      }
      // The areas the entities are in, and the icons and words of Home Assistant's area controls
      // for each kind of control in either state, for the site's clone of them.
      const areas = {};
      for (const [area_id, area] of Object.entries(hass.areas)) {
        const held = Object.keys(entities).filter((id) => {
          const entry = hass.entities[id];
          const device = hass.devices[entry?.device_id];
          return entry?.area_id ? entry.area_id === area_id : device?.area_id === area_id;
        });
        if (!held.length) continue;
        areas[area_id] = { name: area.name, icon: area.icon ?? null, entities: held };
        if (area.icon) iconNames.push(area.icon);
      }
      const controls = {};
      const controlLabels = {};
      for (const control of controlKinds) {
        const [domain, device_class] = control.split("-");
        for (const state of domain === "cover" ? ["open", "closed"] : ["on", "off"]) {
          const element = document.createElement("ha-state-icon");
          element.hass = hass;
          element.stateObj = {
            entity_id: `${domain}.tgs_area_control`,
            state,
            attributes: device_class ? { device_class } : {},
          };
          host.append(element);
          jobs.push(
            pathOf(element).then((path) => path && (controls[`${control}|${state}`] = keep(path))),
          );
        }
        for (const press of ["on", "off"])
          controlLabels[`${control}|${press}`] = hass.localize(
            `ui.card_features.area_controls.${control}.${press}`,
          );
      }
      const byName = {};
      for (const name of iconNames) {
        const element = document.createElement("ha-icon");
        element.icon = name;
        host.append(element);
        jobs.push(pathOf(element).then((path) => path && (byName[name] = keep(path))));
      }
      await Promise.all(jobs);
      host.remove();
      // The styles of Home Assistant's own elements the cards draw with.
      const styles = {};
      for (const tag of ["ha-card", "ha-icon", "ha-state-icon", "ha-svg-icon"]) {
        const element = customElements.get(tag);
        const sheets = element?.elementStyles ?? [];
        styles[tag] = sheets.map((sheet) => sheet.cssText).join("\n");
      }
      return {
        version: hass.config.version,
        config: {
          unit_system: hass.config.unit_system,
          time_zone: hass.config.time_zone,
          version: hass.config.version,
        },
        light,
        styles,
        entities,
        paths,
        named: byName,
        icons,
        texts,
        numbers,
        words,
        areas,
        controls,
        controlLabels,
      };
    },
    {
      named: [...named],
      mocked: Object.fromEntries(states),
      iconNames: [...iconNames],
      controlKinds: AREA_CONTROLS,
    },
  );
  await writeFile(OUT, `${JSON.stringify(snapshot, null, 1)}\n`);

  // The variants that need Home Assistant, as its Studio draws them (reduced motion, as the
  // screenshots are taken).
  const frozen = join(ROOT, "src/live/frozen");
  await page.emulateMedia({ reducedMotion: "reduce" });
  let drawn = 0;
  for (const tangram of tangrams) {
    const variants = Object.keys(tangram?.variants ?? {});
    if (!variants.length || !needsHomeAssistant(tangram)) continue;
    const dir = join(frozen, tangram.tangram);
    for (const variant of variants) await rm(join(dir, fileOf(variant)), { force: true });
    await mkdir(dir, { recursive: true });
    await page.goto(`${BASE}/tangram-studio/${tangram.tangram}`);
    await page.locator("tgs-editor-page tgs-studio-preview").first().waitFor({ timeout: 30000 });
    await variant(page, "All");
    const figures = page.locator("tgs-editor-page .side figure");
    await figures.first().waitFor();
    // Long enough for templates to come back and icons to load.
    await page.waitForTimeout(2500);
    for (let i = 0; i < (await figures.count()); i++) {
      const figure = figures.nth(i);
      const variant = (await figure.locator("figcaption ha-button").textContent()).trim();
      if (!variant) throw new Error(`${tangram.tangram}: a variant without a name in the Studio`);
      const html = await figure.locator("tgs-studio-preview").evaluate(serialize);
      await writeFile(join(dir, fileOf(variant)), `${html}\n`);
      drawn++;
    }
  }
  console.log(`${frozen}: ${drawn} variants drawn by Home Assistant`);
  console.log(
    `${OUT}: Home Assistant ${snapshot.version}, ${Object.keys(snapshot.light).length} variables, ` +
      `${Object.keys(snapshot.entities).length} entities, ${Object.keys(snapshot.paths).length} paths, ${Object.keys(snapshot.named).length} named icons, ${Object.keys(snapshot.icons).length} state icons, ` +
      `${Object.keys(snapshot.texts).length} texts`,
  );
} finally {
  await browser.close();
}
