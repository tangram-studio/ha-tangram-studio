// Pictures of the Studio for the documentation site's pages about it (site/public/studio/), taken in
// the dev Home Assistant:
//   node dev/studio-shots.mjs
// Run it after the Studio changes how it looks: a picture that looks the same is left as it is, and
// each that changed is listed, with its differing pixels in a folder outside the repository. It
// opens things and saves nothing (no Save, no "Add a variant", and its browser keeps no draft), but for
// the tutorial's `my_light`, which it creates and deletes; one that is there already is left alone.
// Like dev/screens.mjs it needs the dev instance running with a fresh build, the login in
// dev/config/.dev-login, and a Chromium for playwright-core (`CHROMIUM=/path/to/chrome` if it is
// not where playwright-core looks).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { compare } from "./compare.mjs";
import { BASE, login } from "./login.mjs";
import { more, testing, variant } from "./studio-menus.mjs";

const OUT = join(dirname(dirname(fileURLToPath(import.meta.url))), "site/public/studio");
/** The tangram the editor pictures show. */
const TANGRAM = "light";

await mkdir(OUT, { recursive: true });
const tokens = await login();
const browser = await chromium.launch({
  args: ["--disable-lcd-text"],
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});
const taken = [];
const changed = [];
/** Where the differing pixels of a changed picture go: outside the repository. */
const DIFFS = join(tmpdir(), "tangram-studio-shots");
await mkdir(DIFFS, { recursive: true });
/**
 * Keeps a picture: a file that looks the same is left as it is, so only what changed shows in git,
 * and each change is listed with a picture of where.
 */
async function keep(page, name, shot) {
  taken.push(name);
  const file = join(OUT, `${name}.png`);
  const before = await readFile(file).catch(() => undefined);
  if (before) {
    const result = await compare(page, before, shot);
    if (!result) return;
    if (result.diff) await writeFile(join(DIFFS, `${name}.diff.png`), result.diff);
    changed.push(`${name}: ${result.what}`);
  } else changed.push(`${name}: new`);
  await writeFile(file, shot);
}
let restore;
try {
  const open = async (width, height, colorScheme = "light") => {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 2,
      colorScheme,
      reducedMotion: "reduce",
    });
    await context.addInitScript((t) => (localStorage.hassTokens = JSON.stringify(t)), tokens);
    return context.newPage();
  };
  /** The Studio's panel, without Home Assistant's sidebar (which shows the instance's own pages). */
  const panel = (page) => page.locator("ha-panel-custom").first();
  const shoot = async (target, name, clip) => {
    const page = "page" in target ? target.page() : target;
    await keep(page, name, await target.screenshot({ animations: "disabled", ...clip }));
  };
  /** The top of an element, `height` CSS pixels of it. */
  const top = async (target, name, height) => {
    const box = await target.boundingBox();
    const shot = await target.page().screenshot({
      animations: "disabled",
      clip: { ...box, height: Math.min(height, box.height) },
    });
    await keep(target.page(), name, shot);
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
  // Nor are tangrams made on this instance.
  await page.evaluate(() => {
    const find = (root) => {
      for (const node of root.querySelectorAll("*")) {
        if (node.localName === "tangram-studio-app") return node;
        const inner = node.shadowRoot && find(node.shadowRoot);
        if (inner) return inner;
      }
      return undefined;
    };
    const app = find(document);
    const listed = Object.entries(app.snapshot.tangrams).filter(
      ([, one]) => one.origin !== "studio",
    );
    app.snapshot = { ...app.snapshot, tangrams: Object.fromEntries(listed), errors: [] };
    app.renderRoot.querySelector("tgs-list-page").choose("light", false);
  });
  await page.waitForTimeout(1000);
  await shoot(panel(page), "list");
  await page.getByRole("button", { name: /^All of the library/ }).click();
  await page.waitForTimeout(1500);
  await page.mouse.move(0, 0);
  await shoot(panel(page), "library");
  // As after an update that changed a card and a theme in use; nothing is kept or taken.
  await page.evaluate(() => {
    const find = (root) => {
      for (const node of root.querySelectorAll("*")) {
        if (node.localName === "tangram-studio-app") return node;
        const inner = node.shadowRoot && find(node.shadowRoot);
        if (inner) return inner;
      }
      return undefined;
    };
    const app = find(document);
    const { tangrams, themes } = app.snapshot;
    const light = structuredClone(tangrams.std_light.definition);
    light.render.style = { border_radius: 28 };
    const pill = structuredClone(themes.pill.definition);
    pill.values = { ...pill.values, "border-radius": "12px" };
    app.snapshot = {
      ...app.snapshot,
      newer: {
        tangrams: {
          std_light: {
            definition: light,
            changed: ["The corners are round"],
          },
        },
        themes: { pill: { definition: pill, changed: ["The corners are smaller"] } },
      },
    };
  });
  await page.getByRole("button", { name: "2 newer versions" }).click();
  await page.waitForTimeout(2000);
  await shoot(
    page.locator("tgs-newer ha-dialog").locator("dialog, [role=dialog]").first(),
    "newer",
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "New tangram" }).click();
  await page.waitForTimeout(800);
  await page.mouse.move(0, 0);
  await shoot(panel(page), "new");

  // The tutorial's own, just created. `call` asks the integration, through the Studio's connection.
  const FIRST = "my_light";
  const inApp = (work, argument) =>
    page.evaluate(
      ([work, argument]) => {
        const find = (root) => {
          for (const node of root.querySelectorAll("*")) {
            if (node.localName === "tangram-studio-app") return node;
            const inner = node.shadowRoot && find(node.shadowRoot);
            if (inner) return inner;
          }
          return undefined;
        };
        const app = find(document);
        const entry = app.snapshot.tangrams[argument];
        if (work === "there") return Boolean(entry);
        return app.hass.connection.sendMessagePromise({
          type: "tangram_studio/delete",
          tangram: argument,
          revision: entry.revision,
        });
      },
      [work, argument],
    );
  if (await inApp("there", FIRST)) throw new Error(`${FIRST} is there already: delete it first`);
  await page
    .locator("tgs-new-page nav button", { hasText: "Build your own" })
    .click({ timeout: 30000 });
  await page.locator("tgs-new-page button.name", { hasText: /^Button$/ }).click();
  await page.locator("tgs-editor-page tgs-studio-preview").first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  // What the outermost part can grow into.
  await page
    .getByRole("button", { name: /^Put it in/ })
    .first()
    .click();
  await page.waitForTimeout(500);
  await shoot(panel(page), "grow");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  const save = () => page.locator("ha-button:visible", { hasText: /^\s*Save…?\s*$/ }).last();
  await save().click();
  await page.waitForTimeout(500);
  await page.locator("tgs-editor-page ha-dialog input:visible").first().fill(FIRST);
  await save().click();
  // The message that it is saved goes.
  await page.waitForTimeout(1500);
  await page
    .locator("tgs-editor-page ha-alert button:visible")
    .first()
    .click()
    .catch(() => {});
  try {
    await page.waitForTimeout(1500);
    await page.mouse.move(0, 0);
    await shoot(panel(page), "my-light");
  } finally {
    await inApp("delete", FIRST);
  }

  // The homepage's Studio, in light and dark, at a desk and on a phone: a new living room, with
  // its thermostat picked. And the list to choose from, for Getting started.
  const sofa = { type: "heading", title: { text: "Living room" }, icon: "mdi:sofa" };
  const lamp = (entity, name) => ({
    type: "button",
    entity,
    name,
    slider: {},
    tap_action: { action: "toggle" },
    grid_options: { columns: 6 },
  });
  const on = (brightness, rgb_color) => ({
    state: "on",
    attributes: { brightness, color_mode: "hs", rgb_color, supported_color_modes: ["hs"] },
  });
  const ROOM = {
    params: {},
    render: {
      type: "section",
      cards: [
        { ...sofa, grid_options: { columns: 12 } },
        lamp("light.demo_a", "Ceiling"),
        lamp("light.demo_b", "Reading"),
        {
          type: "button",
          entity: "climate.demo_a",
          name: "Radiator",
          icon: "mdi:radiator",
          tint: true,
          subtitle: ["state", { attribute: "current_temperature" }],
          stepper: {},
          sub_buttons: [
            {
              entity: "climate.demo_a",
              icon: "mdi:fire",
              tint: true,
              menu: { list: "hvac_modes" },
            },
          ],
          grid_options: { columns: 12 },
        },
        {
          type: "button",
          entity: "cover.demo_a",
          name: "Garden blind",
          slider: {},
          grid_options: { columns: 12 },
        },
      ],
    },
    variants: {
      Evening: {
        states: {
          "light.demo_a": on(180, [255, 200, 90]),
          "light.demo_b": on(110, [255, 102, 153]),
          "climate.demo_a": {
            state: "heat",
            attributes: {
              hvac_action: "heating",
              hvac_modes: ["heat", "off"],
              current_temperature: 20.5,
              temperature: 21.5,
              min_temp: 7,
              max_temp: 30,
              target_temp_step: 0.5,
              supported_features: 385,
            },
          },
          "cover.demo_a": {
            state: "open",
            attributes: { device_class: "blind", current_position: 60, supported_features: 15 },
          },
        },
      },
    },
  };
  for (const mode of ["light", "dark"]) {
    for (const [name, width, height] of [
      ["home-studio", 1280, 860],
      ["home-studio-phone", 390, 700],
    ]) {
      const room = await open(width, height, mode);
      await room.goto(`${BASE}/tangram-studio/_new`);
      await room
        .locator("tgs-new-page nav button", { hasText: "Build your own" })
        .click({ timeout: 30000 });
      await room.locator("tgs-new-page button.name", { hasText: /^Button$/ }).click();
      await room.locator("tgs-editor-page tgs-studio-preview").first().waitFor({ timeout: 30000 });
      await room.waitForTimeout(1000);
      await room.evaluate((made) => {
        const find = (root) => {
          for (const node of root.querySelectorAll("*")) {
            if (node.localName === "tgs-editor-page") return node;
            const inner = node.shadowRoot && find(node.shadowRoot);
            if (inner) return inner;
          }
          return undefined;
        };
        const page = find(document);
        page.edit({ ...page.draft, ...made });
      }, ROOM);
      await room.waitForTimeout(800);
      await variant(room, "Evening");
      await room.waitForTimeout(500);
      const radiator = room.locator("tgs-studio-preview .surface[aria-label=Radiator]").first();
      await radiator.click({ position: { x: 20, y: 20 } });
      await room.waitForTimeout(800);
      await room.mouse.move(0, 0);
      await shoot(panel(room), `${name}-${mode}`);
      await room.close();
    }
    const home = await open(1280, 800, mode);
    await home.goto(`${BASE}/tangram-studio`);
    await home.getByRole("button", { name: "New tangram" }).waitFor({ timeout: 30000 });
    await home.waitForTimeout(1500);
    // What a new Tangram card opens, over nothing of the instance's own.
    await home.evaluate(async () => {
      const app = document.querySelector("home-assistant");
      const editor = await customElements.get("tangram-card").getConfigElement();
      editor.hass = app.hass;
      editor.setConfig({ type: "custom:tangram-card", tangram: "" });
      app.shadowRoot.append(editor);
      window.useChooser = editor;
    });
    await home.locator("tgs-part-picker .tile").first().waitFor();
    const dialog = await home.evaluate(async () => {
      const editor = window.useChooser;
      const { snapshot } = editor;
      const shipped = Object.entries(snapshot.tangrams).filter(([, { origin }]) =>
        ["shipped", "standard"].includes(origin),
      );
      editor.snapshot = { ...snapshot, tangrams: Object.fromEntries(shipped) };
      editor.roots = [];
      await editor.updateComplete;
      // Asked again, for the library alone.
      const picker = editor.renderRoot.querySelector("tgs-part-picker");
      editor.ask(editor.config, "");
      picker.show = "library";
      await picker.updateComplete;
      const root = picker.renderRoot;
      const shelf = [...root.querySelectorAll("h4")].find((one) =>
        /^Climate/.test(one.textContent),
      );
      const list = root.querySelector(".found");
      list.scrollTop += shelf.getBoundingClientRect().top - list.getBoundingClientRect().top;
      // The window itself, from its title to its edges.
      const inner = root.querySelector("ha-dialog").shadowRoot.querySelector("wa-dialog, dialog");
      const box = (inner.shadowRoot?.querySelector("dialog") ?? inner).getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    });
    await home.waitForTimeout(2500);
    await home.mouse.move(0, 0);
    await shoot(home, `choose-${mode}`, { clip: dialog });
    await home.close();
  }

  // The themes, one of them open.
  await page.goto(`${BASE}/tangram-studio/_themes`);
  await page.locator("tgs-themes-page button.name", { hasText: "Pill" }).click({ timeout: 30000 });
  await page.waitForTimeout(1500);
  // Themes made on this instance are nobody's business.
  await page.evaluate(() => {
    const find = (root) => {
      for (const node of root.querySelectorAll("*")) {
        if (node.localName === "tangram-studio-app") return node;
        const inner = node.shadowRoot && find(node.shadowRoot);
        if (inner) return inner;
      }
      return undefined;
    };
    const app = find(document);
    const shipped = Object.entries(app.snapshot.themes).filter(
      ([, one]) => one.origin !== "studio",
    );
    app.snapshot = { ...app.snapshot, themes: Object.fromEntries(shipped) };
  });
  await page.waitForTimeout(800);
  await shoot(panel(page), "themes");

  // An add-on being made.
  await page.locator("tgs-themes-page .editor ha-button.edit").click();
  await page.evaluate(() => {
    const all = (root) =>
      [...root.querySelectorAll("*")].flatMap((e) => [
        e,
        ...(e.shadowRoot ? all(e.shadowRoot) : []),
      ]);
    const themes = all(document).find((e) => e.localName === "tgs-themes-page");
    themes.draft = {
      ...themes.draft,
      values: {
        "border-radius": "8px",
        "icon-radius": "6px",
        "active-color": "var(--purple-color)",
        "light-color": "var(--tangram-active-color)",
        "title-weight": "700",
      },
    };
  });
  await page.waitForTimeout(1500);
  await shoot(page.locator("tgs-themes-page .editor"), "add-on");

  // Another being changed, in dark mode, and a value of it with what there is to pick.
  const themes = await open(1440, 900);
  await themes.goto(`${BASE}/tangram-studio/_themes`);
  await themes
    .locator("tgs-themes-page button.name", { hasText: "Dusk" })
    .click({ timeout: 30000 });
  await themes.getByRole("button", { name: "Dark", exact: true }).first().click();
  await themes.locator("tgs-themes-page .editor ha-button.edit").click();
  await themes.waitForTimeout(1500);
  await themes.mouse.move(0, 0);
  await shoot(panel(themes), "theme-editor");
  const value = themes.getByRole("combobox", { name: /^Background.*dark/i }).first();
  await value.click();
  await themes.waitForTimeout(800);
  const row = await value.boundingBox();
  const right = await themes.locator("tgs-themes-page .editor").boundingBox();
  await shoot(themes, "theme-value", {
    clip: { x: right.x, y: row.y - 48, width: right.width, height: 400 },
  });
  await themes.close();

  // The editor: the card and its options, then each closer.
  await editor(page);
  await shoot(panel(page), "editor");
  await top(page.locator('tgs-editor-page aside[aria-label="Options"]'), "inspector", 580);

  // Made-up states: the light unavailable, in the preview only.
  await editor(page);
  await testing(page);
  const state = page.locator("tgs-states-panel ha-select").first();
  await state.click();
  await page.waitForTimeout(400);
  await state.getByText("Unavailable", { exact: true }).last().click();
  await page.waitForTimeout(800);
  await shoot(panel(page), "states");

  // Every variant at once.
  await editor(page);
  await page.setViewportSize({ width: 1440, height: 1600 });
  await variant(page, "All");
  await page.waitForTimeout(1500);
  await top(page.locator("tgs-editor-page .stage"), "variants", 680);
  await page.setViewportSize({ width: 1440, height: 900 });

  // Building on the card: a part of the room is selected, with the + on its nearer edge.
  await page.goto(`${BASE}/tangram-studio/room`);
  await page.locator("tgs-editor-page tgs-studio-preview").first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  await variant(page, "Living room");
  await page.waitForTimeout(800);
  const light = await page
    .locator("tgs-studio-preview")
    .first()
    .getByText("71%")
    .first()
    .boundingBox();
  await page.mouse.click(light.x - 60, light.y + 12);
  await page.waitForTimeout(500);
  await shoot(panel(page), "arrange");
  // Tall enough for every part and input under the card.
  await page.setViewportSize({ width: 1440, height: 1200 });
  await page.waitForTimeout(500);
  await top(page.locator("tgs-editor-page .stage"), "parts", 1080);

  // Repeats, one in the other, in the list of parts.
  await page.goto(`${BASE}/tangram-studio/room`);
  const repeat = page.locator("nav.parts button.item").nth(2);
  await repeat.waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  await variant(page, "Living room");
  await page.waitForTimeout(800);
  await repeat.click();
  await page.waitForTimeout(500);
  await shoot(panel(page), "repeats");
  await page.setViewportSize({ width: 1440, height: 900 });

  // Export.
  await editor(page);
  await more(page, "Export");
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
console.log(`${OUT}: ${taken.length} pictures, ${changed.length ? "changed:" : "unchanged"}`);
for (const line of changed) console.log(`  ${line}`);
if (changed.length) console.log(`Where each changed: ${DIFFS}`);
