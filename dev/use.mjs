// Use check: does with the Studio and the cards what a person does, on a running Home Assistant, with
// motion on and with states changing all the time, as in a house. Pictures cannot see any of it.
//
//   node dev/use.mjs             all of it; exit 1 if anything is wrong
//   node dev/use.mjs typing      only the parts whose name has this in it (typing, taps, saving,
//                                loading)
//
//   typing   every text field of the Studio and the card editors keeps what is typed in it, and an
//            entity cleared in the Studio stays cleared
//   taps     every variant of every standard tangram is pressed on and off again: nothing moves
//            while it is off, nothing jumps, and it comes back to what it was; a list to pick from
//            is whole when there is room
//   saving   a variant, a theme and an import, saved and opened again, are what was made; what is
//            wrong is said, not saved; a standard tangram changed is changed wherever it is used
//   loading  the cards wait for Home Assistant, and a picture fills the height beside a taller card;
//            the Studio's previews are drawn once, not again when the dashboards are read
//
// Five pages work at once; USE_TABS=2 where there is little memory. It needs what dev/screens.mjs
// needs. What it saves is named zz_use_* and deleted at the end.
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { chromium } from "playwright-core";
import { BASE, login, withoutGlobalTheme } from "./login.mjs";
import { variant as showVariant } from "./studio-menus.mjs";
import { ALWAYS_RUN, PREVIEW, filesOf, lastPassed } from "./unchanged.mjs";

const only = process.argv[2];
const tokens = await login();
const browser = await chromium.launch({
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});
/** A browser of its own, logged in, with what the checks look things up with. */
const loggedIn = async (as = {}) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "no-preference",
    ...as,
  });
  await context.addInitScript((tokens) => {
    localStorage.hassTokens = JSON.stringify(tokens);
    addEventListener("unhandledrejection", (event) => {
      const { reason } = event;
      if (window.useNoEnergy && reason?.code === "unknown_command") return event.preventDefault();
      if (!(reason instanceof Error)) console.info("use.mjs, refused:", JSON.stringify(reason));
    });
  }, tokens);
  await context.addInitScript(withoutGlobalTheme);
  // The list opens on the kind and the tangram of last time, in any tab: here each tab, a check of
  // its own, has its own kind, and knows nothing of what another chose.
  await context.addInitScript(() => {
    const { getItem, setItem } = Storage.prototype;
    const KIND = "tangram-studio:list-kind";
    const CHOSEN = "tangram-studio:list-chosen";
    Storage.prototype.getItem = function (key) {
      if (key === CHOSEN && this === localStorage) return null;
      return getItem.call(key === KIND ? sessionStorage : this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      setItem.call(key === KIND ? sessionStorage : this, key, value);
    };
  });
  await context.addInitScript(() => {
    /** Every element that matches, through shadow roots. */
    window.useAll = (selector, root = document) => {
      const found = [];
      const walk = (node) => {
        for (const element of node.querySelectorAll("*")) {
          if (element.matches(selector)) found.push(element);
          if (element.shadowRoot) walk(element.shadowRoot);
        }
      };
      walk(root);
      return found;
    };
    /** The editor's page, whose variants and preview the check works with. */
    window.useEditor = () =>
      window.useAll("*").find((element) => typeof element.showVariant === "function");
    /** States that keep coming, as from a house: every part is given a new hass each time. */
    window.useHouse = (on) => {
      clearInterval(window.useTimer);
      if (!on) return;
      window.useTimer = setInterval(() => {
        for (const element of [...window.useAll("tangram-studio-app"), ...(window.useGiven ?? [])])
          if (element.hass) element.hass = { ...element.hass, states: { ...element.hass.states } };
      }, 60);
    };
  });
  return context;
};
const context = await loggedIn();

const wrong = [];
let done = 0;
const say = (ok, text) => {
  done++;
  if (!ok) wrong.push(text);
  if (!ok || process.env.VERBOSE) console.log(`  ${ok ? "ok   " : "WRONG"} ${text}`);
};

/** Where an error comes from: the nearest functions and files, since a message alone may not say. */
const where = (error) =>
  (error.stack ?? "")
    .split("\n")
    .filter((line) => /^\s+at /.test(line))
    .slice(0, 8)
    .map((line) => line.trim().replace(/https?:\/\/[^/]+/, ""))
    .join(" < ");
/** What a promise was refused with where that is no error, which a page error says nothing about. */
const REJECTED = "use.mjs, refused:";
/** The commands that src/ sends. */
const OUR_COMMANDS =
  /^(tangram_studio|lovelace)\/|^config\/(auth\/list|entity_registry\/get)$|^weather\/subscribe_forecast$/;
const open = async (path, ready, within = context) => {
  const page = await within.newPage();
  page.setDefaultTimeout(15000);
  // Home Assistant's own dialogs may ask for what this release or this instance does not have.
  const asked = new Map();
  let theirs = 0;
  page.on("websocket", (socket) => {
    const each = (data, read) => {
      if (typeof data !== "string" || data.length > 1e5) return;
      for (const one of [JSON.parse(data)].flat()) read(one);
    };
    socket.on("framesent", ({ payload }) =>
      each(payload, ({ id, type }) => id !== undefined && asked.set(id, type)),
    );
    socket.on("framereceived", ({ payload }) =>
      each(payload, ({ id, error }) => {
        if (error?.code !== "unknown_command") return;
        const type = asked.get(id);
        console.log(`  ${path}: not known here: ${type}`);
        if (!OUR_COMMANDS.test(type)) theirs++;
      }),
    );
  });
  page.on("pageerror", (error) => {
    // Refused with an object, not an error, so its message is only that.
    if (error.message === "Object" && theirs > 0) theirs--;
    else say(false, `${path}: ${error.message.slice(0, 200)} ${where(error)}`);
  });
  page.on("console", (message) => {
    if (message.text().startsWith(REJECTED)) console.log(`  ${path}: ${message.text()}`);
  });
  await page.goto(BASE + path);
  await page.waitForFunction(ready ?? (() => window.useAll("h1").length > 0), null, {
    timeout: 60000,
  });
  return page;
};
/** Runs what there is to do, `most` at a time: each has a page of its own, and pages take memory. */
const some = async (most, todo) => {
  let next = 0;
  const work = async () => {
    while (next < todo.length) await todo[next++]();
  };
  await Promise.all(Array.from({ length: most }, work));
};
const settle = (page, ms = 500) => page.waitForTimeout(ms);
const editorReady = () => Boolean(window.useEditor?.()?.draft);

// --- typing ------------------------------------------------------------------------------------

const FIELDS =
  "ha-input, ha-textarea, .cm-content, input.text, input.entry, .entry > input, .find > input";
/** Types in up to `most` fields of a page and says which lose it. */
async function typeIn(page, where, most = 8) {
  const count = await page.evaluate((selector) => {
    // Only an editor that is laid over the page: a press on a field behind it lands on the editor.
    const [over] = window.useGiven ?? [];
    window.useFields = window.useAll(selector, over?.shadowRoot).filter((field) => {
      const { width, height } = field.getBoundingClientRect();
      const locked = field.readonly || field.disabled;
      const code = field.matches(".cm-content");
      return (
        width > 5 &&
        height > 5 &&
        !locked &&
        !(code && field.getAttribute("contenteditable") !== "true")
      );
    });
    return window.useFields.length;
  }, FIELDS);
  let typedIn = 0;
  for (let i = 0; i < Math.min(count, most); i++) {
    const field = await page.evaluate(async (i) => {
      const field = window.useFields[i];
      if (!field.isConnected) return undefined;
      field.scrollIntoView({ block: "center" });
      await new Promise((resolve) => setTimeout(resolve, 60));
      const box = field.getBoundingClientRect();
      const code = field.matches(".cm-content");
      return {
        code,
        label: code ? "YAML" : field.label || field.ariaLabel || field.placeholder || "field",
        number: field.type === "number",
        x: box.x + Math.min(60, box.width / 2),
        y: box.y + Math.min(box.height - 10, box.height * 0.6),
      };
    }, i);
    if (!field) continue;
    await page.mouse.click(field.x, field.y);
    const inIt = await page.evaluate((i) => {
      let at = document.activeElement;
      while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
      while (at) {
        if (at === window.useFields[i]) return true;
        at = at.parentElement ?? at.getRootNode().host;
      }
      return false;
    }, i);
    // Under something else, such as a field behind a dialog.
    if (!inIt) continue;
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Delete");
    const text = field.code ? "zz: [1, 2" : field.number ? "15" : "15m x";
    await page.evaluate(() => window.useHouse(true));
    await page.keyboard.type(text, { delay: 65 });
    await settle(page, 150);
    const got = await page.evaluate((i) => {
      window.useHouse(false);
      const field = window.useFields[i];
      return field.isConnected ? (field.value ?? field.innerText) : "(the field is gone)";
    }, i);
    typedIn++;
    const kept = field.code ? got.replace(/\s/g, "").startsWith("zz:[1,2") : got === text;
    say(
      kept,
      `typing, ${where}, ${field.label}: typed ${JSON.stringify(text)}, holds ${JSON.stringify(got.slice(0, 60))}`,
    );
  }
  if (!typedIn) say(false, `typing, ${where}: no field to type in was found`);
}

/** A card's own editor, over the page, as the dashboard's dialog shows it. */
const cardEditor = (page, config) =>
  page.evaluate(async (config) => {
    const home = document.querySelector("home-assistant");
    const card = customElements.get(config.type.replace("custom:", ""));
    const editor = await card.getConfigElement();
    window.useGiven = [editor];
    editor.hass = home.hass;
    const box = document.createElement("div");
    box.style.cssText =
      "position:fixed;inset:0;z-index:9999;background:#fff;overflow:auto;padding:16px";
    box.append(editor);
    home.shadowRoot.append(box);
    editor.setConfig(config);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    for (const panel of window.useAll("ha-expansion-panel", box)) panel.expanded = true;
    for (const panel of window.useAll("details", box)) panel.open = true;
  }, config);

const press = (page, name) => page.getByRole("button", { name }).first().click();
const typing = [
  [
    "Entity states",
    "/tangram-studio/light",
    editorReady,
    async (page) => {
      await press(page, "Test");
      await settle(page);
      await page.evaluate(() => {
        const panel = window.useAll("tgs-states-panel")[0];
        const [id] = panel.entities;
        const made = { [id]: { state: "on", attributes: { a: 1 } } };
        panel.dispatchEvent(new CustomEvent("mocks-changed", { detail: made }));
      });
    },
  ],
  [
    "Inputs",
    "/tangram-studio/devices",
    editorReady,
    (page) => page.locator('nav[aria-label="Parts"] .item').first().click(),
  ],
  [
    "Duplicate",
    "/tangram-studio/light",
    editorReady,
    (page) => choose(page, "More actions", "Duplicate"),
  ],
  ["Themes", "/tangram-studio/_themes", undefined, (page) => press(page, /^Edit$/)],
  [
    "New tangram",
    "/tangram-studio/_new",
    undefined,
    async (page) => {
      await page.getByRole("button", { name: "Build your own" }).click();
      await press(page, /^Blank card$/);
    },
  ],
  [
    "a new one's name",
    "/tangram-studio/_new",
    undefined,
    async (page) => {
      await begin(page, "Button");
      await page.waitForFunction(editorReady);
      await page.locator("ha-button:visible", { hasText: "Save…" }).first().click();
    },
  ],
  ["Import", "/tangram-studio/_import"],
  ["the list", "/tangram-studio"],
  [
    "the button card's editor",
    "/tangram-studio",
    undefined,
    (page) =>
      cardEditor(page, {
        type: "custom:tangram-button",
        entity: "sun.sun",
        name: "a",
        slider: {},
        icon_badge: { text: "1" },
      }),
  ],
  [
    "the tangram card's editor",
    "/tangram-studio",
    undefined,
    (page) =>
      cardEditor(page, {
        type: "custom:tangram-card",
        tangram: "light",
        params: { entity: "sun.sun", name: "a" },
      }),
  ],
].map(([where, path, ready, prepare]) => [
  "typing",
  async () => {
    const page = await open(path, ready);
    await settle(page, 1500);
    await prepare?.(page);
    await settle(page, 900);
    await typeIn(page, where);
    await page.close();
  },
]);

// --- taps --------------------------------------------------------------------------------------

/** States in which nothing about the entity is happening. */
const STILL = [
  "off",
  "unavailable",
  "unknown",
  "closed",
  "locked",
  "idle",
  "standby",
  "docked",
  "paused",
  "disarmed",
];

/** What the preview shows: whether something in it moves on and on, and where its card stands. */
const look = (page) =>
  page.evaluate(() => {
    const editor = window.useEditor();
    const preview = window.useAll("tgs-studio-preview")[0];
    if (!preview?.shadowRoot) return undefined;
    const card = window.useAll("ha-card", preview.shadowRoot)[0] ?? preview;
    const moving = window
      .useAll("*", preview.shadowRoot)
      .filter((element) => {
        const style = getComputedStyle(element);
        // A long text that slides is not about the state.
        return (
          style.animationIterationCount === "infinite" &&
          !["none", "tgs-scroll"].includes(style.animationName) &&
          element.getClientRects().length
        );
      })
      .map((element) => `${element.localName} ${getComputedStyle(element).animationName}`);
    const box = card.getBoundingClientRect();
    const { entity } = preview.instance.params ?? {};
    const mock = editor.mocks[entity];
    const title = window.useAll(".name, .title, bdi", card)[0]?.getBoundingClientRect();
    return {
      entity,
      state: mock?.missing
        ? "missing"
        : (mock?.state ?? editor.copies?.[entity]?.state ?? preview.hass.states[entity]?.state),
      moving,
      height: Math.round(box.height),
      title: title && [Math.round(title.x - box.x), Math.round(title.y - box.y)].join(),
      at:
        title && title.width
          ? [title.x + Math.min(20, title.width / 2), title.y + title.height / 2]
          : undefined,
    };
  });

const standard = async () => {
  const page = await open(
    "/tangram-studio",
    () => window.useAll("tangram-studio-app")[0]?.snapshot,
  );
  const ids = await page.evaluate(() =>
    Object.entries(window.useAll("tangram-studio-app")[0].snapshot.tangrams)
      .filter(
        ([, entry]) => entry.origin === "standard" && entry.definition.render.type !== "section",
      )
      .map(([id, entry]) => [id, Object.keys(entry.definition.variants ?? {})]),
  );
  await page.close();
  return ids;
};

/** Opens every group of settings: the button closes them first where some are open. */
const expandAll = async (page) => {
  const collapse = page.getByRole("button", { name: "Collapse all" }).first();
  if (await collapse.isVisible()) await collapse.click();
  await press(page, "Expand all");
};

const tapped = async (id, variants) => {
  const before = wrong.length;
  const page = await open(`/tangram-studio/${id}`, editorReady);
  await settle(page, 1200);
  for (const variant of variants) {
    await page.evaluate((variant) => window.useEditor().showVariant(variant), variant);
    await settle(page, 700);
    const seen = [await look(page)];
    if (!seen[0]) {
      say(false, `taps, ${id}, ${variant}: nothing is drawn`);
      continue;
    }
    // Twice, so it ends as it began. A press that only shows details changes nothing here.
    for (let i = 0; i < 2 && seen.at(-1)?.at; i++) {
      await page.mouse.click(...seen.at(-1).at);
      await settle(page, 700);
      seen.push(await look(page));
    }
    for (const now of seen)
      if (STILL.includes(now.state))
        say(
          !now.moving.length,
          `taps, ${id}, ${variant}: ${now.state}, and still moving: ${now.moving.join(", ")}`,
        );
    const [first, second, third] = seen;
    if (second)
      say(
        second.height === first.height && second.title === first.title,
        `taps, ${id}, ${variant}: ${first.state} to ${second.state} moves what is there (height ${first.height} to ${second.height}, title at ${first.title} to ${second.title})`,
      );
    if (third && third.state === first.state)
      say(
        JSON.stringify([third.moving, third.height, third.title]) ===
          JSON.stringify([first.moving, first.height, first.title]),
        `taps, ${id}, ${variant}: back to ${first.state}, it is not what it was`,
      );
  }
  await page.close();
  // Nor may another one's have gone wrong meanwhile: those are few, and are looked at again.
  if (wrong.length === before) tapPassed(id);
};

/** The standard tangrams but those that passed with all they draw with as it is now. */
const untapped = async () => {
  const last = await lastPassed("taps", {
    draws: [PREVIEW],
    script: [open, tapped, look, settle, standard, STILL].map(String),
  });
  const files = filesOf();
  const all = await standard();
  const todo = all.filter(([id]) => !last.same(id, files(id)) || ALWAYS_RUN.includes(id));
  if (todo.length < all.length)
    console.log(
      `${all.length - todo.length} more passed before with all they draw with as it is now`,
    );
  tapPassed = (id) => last.passed(id);
  return todo;
};
let tapPassed;

// --- saving ------------------------------------------------------------------------------------

const call = (page, message) =>
  page.evaluate(
    (message) => document.querySelector("home-assistant").hass.callWS(message),
    message,
  );

/** What is saved for this check, taken away again whatever happens. */
const clear = async (page) => {
  const left = await page.evaluate(async () => {
    const { tangrams, themes } = window.useAll("tangram-studio-app")[0].snapshot;
    const ours = (all) =>
      Object.entries(all ?? {})
        .filter(([id, entry]) => id.startsWith("zz_use_") && entry.origin === "studio")
        .map(([id, { revision }]) => [id, revision]);
    return { tangrams: ours(tangrams), themes: ours(themes) };
  });
  // What uses another goes first.
  for (const [tangram, revision] of left.tangrams.reverse())
    await call(page, { type: "tangram_studio/delete", tangram, revision });
  for (const [theme, revision] of left.themes)
    await call(page, { type: "tangram_studio/delete_theme", theme, revision });
};
const listed = () => window.useAll("tangram-studio-app")[0]?.snapshot;
const snapshot = (page, kind) =>
  page.evaluate((kind) => window.useAll("tangram-studio-app")[0].snapshot[kind], kind);
/** Waits for something to become so; whether it did. */
const becomes = (page, test, given) =>
  page.waitForFunction(test, given, { timeout: 6000 }).then(
    () => true,
    () => false,
  );
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const LAMP = {
  tangram: "zz_use_lamp",
  params: { light: { type: "entity", required: true }, text: { type: "string", default: "Lamp" } },
  render: { type: "button", entity: { $param: "light" }, name: { $param: "text" } },
};
const ARRANGED = {
  tangram: "zz_use_arrange",
  params: { text: { type: "string", default: "Card" } },
  render: { type: "button", name: { $param: "text" }, sub_buttons: [{ icon: "mdi:star" }] },
  variants: { One: { params: { text: "One" } }, Two: { params: { text: "Two" } } },
};
/** A list where a loop, a condition that is not met, one that is, and a slot stand for others. */
const SPREAD = {
  tangram: "zz_use_spread",
  params: {
    names: { type: "list", of: { type: "string" }, default: ["Ann", "Bob"] },
    none: { type: "string", required: false },
    some: { type: "string", default: "Some" },
  },
  slots: { extra: { accepts: "card" } },
  render: {
    type: "section",
    cards: [
      { type: "button", name: "First" },
      { $each: "names", as: "one", render: { type: "button", name: { $item: "one" } } },
      { $if: "none", render: { type: "button", name: "Never" } },
      { $if: "some", render: { type: "button", name: { $param: "some" } } },
      { $slot: "extra" },
      { type: "button", name: "Last" },
    ],
  },
  variants: { Filled: { slots: { extra: [{ type: "button", name: "Slotted" }] } } },
};
const ROOM = {
  tangram: "zz_use_room",
  render: {
    type: "section",
    theme: "midnight",
    style: { title_size: 31 },
    cards: [
      { type: "tangram", tangram: "zz_use_lamp", params: { light: "sun.sun", text: "Zed" } },
      { type: "button", name: "Own", style: { title_size: 17 } },
      { type: "ha_card", card: { type: "markdown", content: "a" } },
    ],
  },
};

/** Types in the field of that name, in place of what is in it; `within` is what it is in. */
const into = async (page, label, text, within) => {
  // A theme's settings are in groups that open; looking for one shows it.
  if (label.startsWith("--tangram-")) {
    await page.evaluate((name) => {
      window.useAll("tgs-settings")[0].search = name;
    }, label);
    await settle(page);
  }
  await page.evaluate(
    ([label, within]) => {
      const setting = window
        .useAll("tgs-css-value")
        .find((one) => `--tangram-${one.name}` === label);
      const field =
        setting ??
        window
          .useAll(
            "ha-input, input.text, input.entry, .entry > input",
            within && window.useAll(within)[0],
          )
          .find((field) => field.label === label || field.ariaLabel === label);
      field.scrollIntoView({ block: "center" });
      field.focus();
    },
    [label, within],
  );
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  await page.keyboard.type(text);
};

const ASIDE = 'aside[aria-label="Options"]';
const choose = async (page, menu, item) => {
  await page.getByRole("button", { name: menu }).first().click();
  await settle(page);
  await page
    .getByRole("menuitem", { name: item })
    .or(page.locator("ha-dropdown-item", { hasText: item }))
    .filter({ visible: true })
    .first()
    .click();
  await settle(page, 900);
};

/** Picks a part or a tangram in the list that `button` opens. */
const swap = async (page, button, what) => {
  await page.getByLabel(button, { exact: true }).locator("visible=true").first().click();
  await fromList(page, what);
};
const fromList = async (page, what) => {
  await page
    .locator("tgs-part-picker :is(.grid button, button.name)")
    .filter({ has: page.getByText(what, { exact: true }) })
    .first()
    .click();
  // Until its dialog is gone nothing behind it takes the focus, and what is typed goes nowhere.
  await becomes(page, () => !window.useAll("dialog").some((one) => one.matches(":modal")));
  await settle(page);
};

/** The Themes page's options: the themes to choose from, or the values of the one chosen. */
const themesTab = async (page, name) => {
  await page.locator("tgs-themes-page").getByRole("tab", { name, exact: true }).click();
  await settle(page, 300);
};
const pressTheme = async (page, id) => {
  await themesTab(page, "Themes");
  await page.locator(`.theme[data-id="${id}"] button.name`).click();
};

/** Opens a part of the options that is folded. */
const unfold = async (page, title) => {
  await page
    .locator(`${ASIDE} :is(summary, button.opens[aria-expanded="false"]):visible`, {
      hasText: title,
    })
    .first()
    .click({ position: { x: 40, y: 20 } });
  await settle(page);
};

/** Picks in the menu of the selected part's options; "Actions" is a tab's name too. */
const part = async (page, item) => {
  await page.locator(`${ASIDE} ha-icon-button[title="Actions"]`).first().click();
  await settle(page);
  await page.locator("ha-dropdown-item:visible", { hasText: item }).first().click();
  await settle(page);
};

/** Starts a new tangram from a tile of the New tangram page, on one of the shelves at its side. */
const begin = async (page, name, shelf = "Build your own") => {
  const at = page.locator("tgs-new-page");
  await at.locator("nav button", { hasText: shelf }).click({ timeout: 30000 });
  await at
    .locator("button.name")
    .filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) })
    .click();
};

/**
 * One flow: a button is started and saved, grows a heading above it and a section around that, is
 * used in it as it was saved, opened from there and changed, and both are saved together.
 */
const flow = async () => {
  const page = await open("/tangram-studio/_new");
  await begin(page, "Button");
  await page.waitForFunction(editorReady);
  await settle(page);
  const now = () =>
    page.evaluate(() => {
      const { draft, tangram, trail, others } = window.useEditor();
      return { render: draft.render, tangram, trail: trail.length, others };
    });
  const select = async (...path) => {
    await page.evaluate((path) => {
      window.useEditor().selection = { kind: "node", path };
    }, path);
    await settle(page);
  };
  const pressSave = async () => {
    await page
      .locator("ha-button:visible", { hasText: /^\s*Save…?\s*$/ })
      .last()
      .click();
    await settle(page);
  };
  const save = async (name) => {
    await pressSave();
    if (name) {
      await page.keyboard.press("Control+A");
      await page.keyboard.type(name, { delay: 20 });
    }
    await pressSave();
    await page.waitForFunction((name) => window.useEditor()?.tangram === name, name ?? undefined);
    await settle(page, 800);
  };
  await save("zz_use_flow_button");
  await part(page, "Add above…");
  await fromList(page, "Heading");
  await page.waitForFunction(() => /^untitled/.test(window.useEditor()?.tangram ?? ""));
  let is = await now();
  say(
    is.render.cards?.[0]?.type === "heading" &&
      is.render.cards[1]?.tangram === "zz_use_flow_button",
    `saving: flow, a heading above a saved button is in a new tangram: ${JSON.stringify(is.render)}`,
  );
  const carried = await page.evaluate(() => {
    const { draft, samples } = window.useEditor();
    return { params: draft.params, samples };
  });
  say(
    carried.params?.entity?.domain === "light" &&
      /^light\./.test(carried.samples.entity) &&
      is.render.cards[1].params?.entity?.$param === "entity",
    `saving: flow, the button's input is one of the new tangram: ${JSON.stringify(carried)}`,
  );
  await select();
  await choose(page, /^Put it in/, "A section");
  is = await now();
  say(
    is.render.type === "section" && is.render.cards.length === 2,
    `saving: flow, the section takes the group's cards, not the group: ${JSON.stringify(is.render)}`,
  );
  await save("zz_use_flow_section");
  await select("cards", 1);
  await page.evaluate(() => window.useEditor().openUsed(["cards", 1]));
  await page.waitForFunction(() => window.useEditor()?.tangram === "zz_use_flow_button");
  await settle(page);
  say((await now()).trail === 1, "saving: flow, the button is opened from the section");
  await page.evaluate(() => {
    const editor = window.useEditor();
    editor.edit({ ...editor.draft, render: { ...editor.draft.render, name: "Grown" } });
  });
  await settle(page);
  await page.locator("nav.way button").first().click();
  await page.waitForFunction(() => window.useEditor()?.tangram === "zz_use_flow_section");
  await settle(page, 800);
  is = await now();
  say(
    same(is.others, ["zz_use_flow_button"]),
    `saving: flow, back in the section, the button is still to save: ${is.others}`,
  );
  const drawn = await page.evaluate(() =>
    window
      .useAll("*", window.useAll("tgs-studio-preview")[0].shadowRoot)
      .some((one) => !one.children.length && one.textContent.trim() === "Grown"),
  );
  say(drawn, "saving: flow, the section shows the button as it was changed");
  await pressSave();
  await pressSave();
  await settle(page, 1200);
  const kept = await page.evaluate(
    () =>
      window.useAll("tangram-studio-app")[0].snapshot.tangrams.zz_use_flow_button.definition.render
        .name,
  );
  say(kept === "Grown", `saving: flow, the button is saved from the section: ${kept}`);

  await select("cards", 1);
  await swap(page, "Replace with…", "zz_use_lamp");
  const used = (await now()).render.cards[1];
  say(used.tangram === "zz_use_lamp", `saving: flow, a part is replaced: ${JSON.stringify(used)}`);
  await page.locator(ASIDE).getByText("separate it", { exact: true }).click();
  await settle(page);
  const apart = (await now()).render.cards[1];
  say(apart.type === "button", `saving: flow, and separated: ${JSON.stringify(apart)}`);
  await page.close();
};

/** Cards, sections and parts are what both pages are split by, and each way in says what it makes. */
const levels = async () => {
  const page = await open("/tangram-studio");
  await page.waitForFunction(listed);
  await settle(page, 1200);
  const at = (host) =>
    page.evaluate((host) => {
      const [{ renderRoot }] = window.useAll(host);
      const texts = (css) =>
        [...renderRoot.querySelectorAll(css)].map((one) => one.textContent.trim());
      return {
        levels: texts(".level-switch ha-button"),
        says: texts(".kind-says")[0],
        sides: texts(".rail h2"),
        names: [...renderRoot.querySelectorAll("button.name")].map(
          (one) => one.dataset.id ?? one.textContent.trim(),
        ),
      };
    }, host);
  const go = async (host, name) => {
    await page.locator(host).getByRole("button", { name }).first().click();
    await settle(page, 600);
    return at(host);
  };
  const wrong = [];
  const check = (right, what, found) => right || wrong.push(`${what}: ${JSON.stringify(found)}`);
  for (const host of ["tgs-list-page", "tgs-new-page"]) {
    if (host === "tgs-new-page") {
      await page.goto(`${BASE}/tangram-studio/_new`);
      await page.waitForFunction(() => window.useAll("tgs-new-page").length);
      await settle(page, 1200);
    }
    await go(host, "Parts");
    const parts = await go(host, /^All of the library/);
    check(parts.levels.join() === "Cards,Sections,Parts", `${host} levels`, parts.levels);
    check(/inside your other tangrams/.test(parts.says), `${host} says`, parts.says);
    check(parts.sides[0] === "Yours" && parts.sides[1] === "Library", `${host} sides`, parts.sides);
    check(
      parts.names.length === 4 && parts.names.some((name) => /power/i.test(name)),
      `${host} parts`,
      parts.names,
    );
  }
  const empty = await go("tgs-new-page", "Build your own");
  check(empty.names[0] === "Blank part", "from scratch", empty.names);
  await page.locator("tgs-new-page button.name", { hasText: "Blank part" }).click();
  await page.waitForFunction(editorReady);
  await settle(page);
  const status = await page.locator("tgs-editor-page .status").innerText();
  check(/^Part\b/.test(status), "the editor", status);
  say(!wrong.length, `saving: cards, sections and parts: ${wrong.join("; ") || "told apart"}`);
  await page.close();
};

/** While a child lock is on, one tap on a socket's outlet does nothing and two switch it. */
const childLock = async () => {
  const page = await open("/tangram-studio/std_sockets");
  await page.waitForFunction(editorReady);
  await settle(page, 1200);
  const actions = (variant) =>
    page.evaluate(async (variant) => {
      const editor = window.useEditor();
      editor.showVariant(variant);
      await editor.updateComplete;
      await new Promise((done) => setTimeout(done, 600));
      const [sub] = window.useAll("tgs-sub-button");
      const { tap_action, double_tap_action } = sub.now ?? {};
      return [tap_action?.action, double_tap_action?.action];
    }, variant);
  const [open_, locked] = [await actions("Two outlets"), await actions("Locked")];
  say(
    open_[0] === "toggle" && locked[0] === "none" && locked[1] === "toggle",
    `saving: a child lock asks for a double tap: ${JSON.stringify({ open: open_, locked })}`,
  );
  await page.close();
};

/** One that is not saved yet stays over a reload, and leaving it asks. */
const notSaved = async () => {
  const page = await open("/tangram-studio/_new");
  await begin(page, "zz_use_lamp", "All of yours");
  await page.waitForFunction(editorReady);
  await settle(page);
  await page.evaluate(() => {
    const editor = window.useEditor();
    editor.edit({ ...editor.draft, description: "Kept" });
  });
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await page.waitForFunction(editorReady);
  await settle(page);
  const kept = await page.evaluate(() => window.useEditor().draft.description);
  say(kept === "Kept", `saving: not saved, a reload keeps it: ${kept}`);
  await page.getByLabel("Back").locator("visible=true").first().click();
  await settle(page);
  await page.getByRole("button", { name: "Discard", exact: true }).last().click();
  await settle(page, 800);
  const left = await page.evaluate(() => [
    location.pathname,
    Object.keys(sessionStorage).filter((key) => key.includes("untitled")).length,
  ]);
  say(same(left, ["/tangram-studio", 0]), `saving: not saved, discarded, it is gone: ${left}`);
  await page.close();
};

/** The open dialog's field takes the focus by itself: on a slow computer, a moment after the press. */
const inField = (page) =>
  becomes(page, () => {
    let on = document.activeElement;
    while (on?.shadowRoot?.activeElement) on = on.shadowRoot.activeElement;
    return on?.localName === "input";
  });

/** A variant holds what was shown when it was made; the name is typed without a click. */
const variants = async () => {
  const page = await open("/tangram-studio/zz_use_lamp", editorReady);
  await becomes(page, () => window.useEditor().first?.params.text === "Zed");
  await settle(page);
  const instance = () =>
    page.evaluate(() => {
      const { params, slots } = window.useAll("tgs-studio-preview")[0].instance;
      return { params, slots };
    });
  const before = await instance();
  say(
    before.params.text === "Zed",
    `saving: the preview starts with the first use's values, not ${JSON.stringify(before.params)}`,
  );
  await press(page, "Add a variant");
  await inField(page);
  await page.keyboard.type("Evening", { delay: 20 });
  await page.keyboard.press("Enter");
  const made = await becomes(page, () => window.useEditor().draft.variants?.Evening);
  say(made, "saving: Add a variant takes the name typed without a click");
  if (made) {
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await becomes(
      page,
      () =>
        window.useAll("tangram-studio-app")[0].snapshot.tangrams.zz_use_lamp.definition.variants,
    );
    await page.reload();
    await page.waitForFunction(editorReady);
    await page.evaluate(() => window.useEditor().showVariant("Evening"));
    await settle(page);
    const after = await instance();
    say(
      same(before, after),
      `saving: a variant opened again shows what it was made from: ${JSON.stringify(before)}, now ${JSON.stringify(after)}`,
    );
  }
  // Another one, dragged before the first in the list; the order is saved.
  await press(page, "Add a variant");
  await inField(page);
  await page.keyboard.type("Morning", { delay: 20 });
  await page.keyboard.press("Enter");
  await settle(page);
  const row = (name) => page.locator(".variants .list .movable", { hasText: name });
  await page.locator(".variants .picker").click();
  await settle(page);
  const grip = await row("Morning").locator(".drag").boundingBox();
  const goal = await row("Evening").boundingBox();
  await page.mouse.move(grip.x + 8, grip.y + 8);
  await page.mouse.down();
  await page.mouse.move(goal.x + 60, goal.y + 20, { steps: 4 });
  await page.mouse.move(goal.x + 60, goal.y + 4, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await settle(page);
  const order = () => page.evaluate(() => Object.keys(window.useEditor().draft.variants));
  say(
    same(await order(), ["Morning", "Evening"]),
    `saving: variants, one is dragged before the other: ${await order()}`,
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await becomes(page, () => !window.useEditor().dirty);
  await page.reload();
  await page.waitForFunction(editorReady);
  say(
    same(await order(), ["Morning", "Evening"]),
    `saving: variants, their order is saved: ${await order()}`,
  );
  await showVariant(page, "Evening");
  await showVariant(page, "All");
  const all = await becomes(page, () => window.useAll(".side figure").length === 2);
  await page.locator(".variants ha-button.toggle").click();
  const back = await becomes(page, () => window.useEditor().variant === "Evening");
  say(all && back, `saving: variants, all are shown, and then the last one: ${all}, ${back}`);
  for (const [button, says] of [
    ["Duplicate", "Create"],
    ["Rename", "Rename"],
  ]) {
    await choose(page, "More actions", button).catch(() => press(page, button));
    await inField(page);
    await page.keyboard.press("Control+A");
    await page.keyboard.type("zz_use_other", { delay: 20 });
    const typed = await page.evaluate(() => {
      const editor = window.useEditor();
      return (editor.naming ?? editor.renaming)?.id;
    });
    say(
      typed === "zz_use_other",
      `saving: ${says}'s dialog takes the name typed without a click, not ${JSON.stringify(typed)}`,
    );
    await page.keyboard.press("Escape");
    await settle(page);
  }
  // Those of a tangram that it extends are moved too: only their order is written.
  const standard = { tangram: "zz_use_lights", extends: "std_light" };
  await call(page, { type: "tangram_studio/save", definition: standard });
  await page.goto(`${BASE}/tangram-studio/zz_use_lights`);
  await page.waitForFunction(editorReady);
  const [one, two] = await order();
  await showVariant(page, two);
  await choose(page, "This variant", "Move up");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await becomes(page, () => !window.useEditor().dirty);
  await page.reload();
  await page.waitForFunction(editorReady);
  const now = (await order()).slice(0, 2);
  say(same(now, [two, one]), `saving: variants, those of what it extends are moved too: ${now}`);
  await page.close();
};

/** What a section sets reaches its cards, as the dashboard draws it, under what they set themselves. */
const sections = async (bubble) => {
  // On a dashboard: only there does Home Assistant give what makes its cards.
  const page = await open(
    "/tangram-dev/home-replica",
    () => window.loadCardHelpers && customElements.get("ll-strategy-section-tangram"),
  );
  const got = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const strategy = customElements.get("ll-strategy-section-tangram");
    const { cards } = await strategy.generate(
      { type: "custom:tangram", tangram: "zz_use_room" },
      hass,
    );
    const helpers = await window.loadCardHelpers();
    const box = document.createElement("div");
    document.querySelector("home-assistant").shadowRoot.append(box);
    const drawn = cards.map((config) => {
      const card = helpers.createCardElement(config);
      card.hass = hass;
      box.append(card);
      return card;
    });
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const read = (card) => {
      const inside = window.useAll("ha-card", card.shadowRoot ?? card)[0] ?? card;
      const style = getComputedStyle(inside);
      return [
        style.getPropertyValue("--tangram-title-size"),
        style.getPropertyValue("--tangram-border-radius"),
      ].map((v) => v.trim());
    };
    const out = drawn.map(read);
    box.remove();
    return out;
  });
  const [lamp, own, native] = got;
  say(
    same(lamp, ["31px", bubble]),
    `saving: a section's theme and style reach its cards: ${JSON.stringify(lamp)}`,
  );
  say(
    same(own, ["17px", bubble]),
    `saving: a card's own style wins over its section's: ${JSON.stringify(own)}`,
  );
  say(
    same(native, ["31px", bubble]),
    `saving: they reach Home Assistant's cards in it too: ${JSON.stringify(native)}`,
  );
  await page.close();
};

/** A card's size in its section: a width in words and a height, one line each. */
const cardSize = async () => {
  const page = await open("/tangram-studio/zz_use_room", editorReady);
  const size = () => page.evaluate(() => window.useEditor().draft.render.cards[0].grid_options);
  await page.evaluate(() =>
    Object.assign(window.useEditor(), {
      selection: { kind: "node", path: ["cards", 0] },
      tab: "look",
    }),
  );
  await settle(page, 1000);
  await unfold(page, /^\s*Size in the section/);
  const pick = async (name, text) => {
    await fromSelect(page.locator(ASIDE), name, text);
    return size();
  };
  const tall = () =>
    page.evaluate(() => {
      const preview = window.useAll("tgs-section")[0];
      return Math.round(window.useAll("tgs-frame", preview.shadowRoot)[0].offsetHeight);
    });
  const got = [
    await pick("Width", "Half"),
    await pick("Height", "2 rows"),
    await tall(),
    await pick("Width", "Full, even in a wide section"),
  ];
  say(
    same(got, [{ columns: 6 }, { columns: 6, rows: 2 }, 120, { columns: "full", rows: 2 }]),
    `saving: a card's size in its section: ${JSON.stringify(got)}`,
  );
  await page.close();
};

/** Picks from the list of the option of that name. */
const fromSelect = async (within, name, text) => {
  const page = within.page();
  const row = within.locator(".option.row", {
    has: page.locator(".name", { hasText: new RegExp(`^\\s*${name}\\s*$`) }),
  });
  await row.locator("ha-select").first().click();
  await settle(page);
  await page
    .locator("ha-dropdown-item:visible", { hasText: new RegExp(`^\\s*${text}\\s*$`) })
    .first()
    .click();
  await settle(page);
};

/** Saves changes for the first time: what the window asks, answered. */
const saveAs = async (page, name, { whole = false, use = false } = {}) => {
  await press(page, /^Save$/);
  const dialog = page.locator("tgs-theme-dialog");
  await dialog.locator("ha-input input").first().waitFor();
  await settle(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.type(name, { delay: 20 });
  if (whole) await dialog.getByText("Make a look of its own").click();
  if (!use) await dialog.locator("ha-switch").click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
};

/** Changes to a theme are not lost by leaving it, and do not overwrite someone else's. */
const unsaved = async (page) => {
  const size = () =>
    page.evaluate(() => window.useAll("tgs-themes-page")[0].shown?.values["title-size"]);
  const dialog = page.getByRole("button", { name: "Leave", exact: true });
  const asked = () =>
    dialog.waitFor({ timeout: 4000 }).then(
      () => true,
      () => false,
    );
  const editing = () => page.evaluate(() => Boolean(window.useAll("tgs-themes-page")[0].draft));
  await press(page, /^Edit$/);
  await settle(page);
  const began = await editing();
  await page.keyboard.press("Escape");
  await settle(page);
  say(began && !(await editing()), "saving: Edit starts, and Escape leaves with nothing changed");
  await press(page, /^Edit$/);
  await into(page, "--tangram-title-size", "17px");
  await page.keyboard.press("Tab");
  await pressTheme(page, "pill");
  say(await asked(), "saving: another theme asks before it drops changes");
  await page.getByRole("button", { name: "Cancel", exact: true }).last().click();
  await settle(page);
  say((await size()) === "17px", `saving: Cancel keeps the changes: ${await size()}`);
  page.once("dialog", (leaving) => void leaving.accept());
  await page.reload();
  await page.waitForFunction(() => window.useAll("tgs-themes-page")[0]?.draft, null, {
    timeout: 60000,
  });
  say((await size()) === "17px", `saving: a reload keeps the changes: ${await size()}`);
  // Someone else saves the same theme.
  const entry = (await snapshot(page, "themes")).zz_use_theme;
  await call(page, {
    type: "tangram_studio/save_theme",
    definition: { ...entry.definition, description: "Theirs" },
    revision: entry.revision,
  });
  const theirs = page.getByRole("button", { name: "Drop mine and load theirs" });
  await theirs.waitFor();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await settle(page, 700);
  const kept = (await snapshot(page, "themes")).zz_use_theme.definition;
  say(kept.description === "Theirs", "saving: a theme changed elsewhere is not overwritten");
  await theirs.click();
  await settle(page);
  say((await size()) === "16px", `saving: theirs is loaded: ${await size()}`);
  await press(page, /^Edit$/);
  await into(page, "--tangram-title-size", "18px");
  await page.keyboard.press("Tab");
  await pressTheme(page, "pill");
  say(await asked(), "saving: another theme asks again");
  await dialog.click();
  say(
    await becomes(page, () => !window.useAll("tgs-themes-page")[0].draft),
    "saving: Leave drops the changes",
  );
};

/** A press on a piece of the preview narrows the values to what shapes it. */
const pieces = async () => {
  const page = await open("/tangram-studio/_themes", listed);
  const listedNow = () =>
    page.evaluate(() =>
      window
        .useAll(".row code", window.useAll("tgs-settings")[0].shadowRoot)
        .map((one) => one.textContent.slice("--tangram-".length)),
    );
  const names = () => page.evaluate(() => window.useAll("tgs-themes-page")[0].picked?.names);
  const inspect = async () => {
    await page.getByRole("button", { name: "Inspect", exact: true }).click();
    await settle(page);
  };
  const inspecting = () => page.evaluate(() => window.useAll("tgs-themes-page")[0].inspecting);
  /** Presses a piece of the first card, by its name. */
  const on = async (name) => {
    const at = await page.evaluate((name) => {
      const [picker] = window.useAll("tgs-pieces");
      const { element } = picker.look().find((one) => one.name === name);
      const { left, top, width, height } = element.getBoundingClientRect();
      return [left + Math.min(12, width / 2), top + height / 2];
    }, name);
    await page.mouse.click(...at);
    await settle(page);
  };
  await pressTheme(page, "tile");
  await becomes(page, () => window.useAll("tgs-pieces")[0]?.look().length > 4);
  const lamp = () =>
    page.evaluate(() => {
      const { shownHass } = window.useAll("tgs-pieces tgs-studio-preview")[0];
      return shownHass.states["light.preview_lamp"].state;
    });
  await inspect();
  await on("Title");
  say(
    same(await names(), ["Card", "Title"]) &&
      same((await listedNow()).sort(), [
        "title-color",
        "title-size",
        "title-style",
        "title-weight",
      ]),
    `pieces: a press on a title lists what shapes it: ${await names()}: ${await listedNow()}`,
  );
  say(
    (await lamp()) === "on" && (await inspecting()),
    "pieces: it does not press the card, and the next press picks again",
  );
  await on("Icon");
  say((await names()).at(-1) === "Icon", `pieces: as it does: ${await names()}`);
  await on("Title");
  await page.locator("tgs-settings .row").first().hover();
  say(
    await becomes(page, () => window.useAll(".mark.lit").length > 3),
    "pieces: a value pointed at marks every piece it shapes",
  );
  say(await inspecting(), "pieces: looking at the values leaves it on");
  const marks = () => page.evaluate(() => window.useAll(".mark").length);
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await settle(page);
  say(
    (await inspecting()) && (await marks()) > 0,
    "pieces: so does what is at the top of the preview",
  );
  await page.locator("aside h1, aside h2").first().click();
  await settle(page);
  say(
    !(await inspecting()) && (await marks()) === 0 && same(await names(), ["Card", "Title"]),
    `pieces: a press outside the preview ends it and takes the mark away: ${await names()}`,
  );
  await inspect();
  say((await marks()) > 0, "pieces: begun again, the piece is marked as it was");
  await page.locator("tgs-settings .row").first().click();
  await settle(page);
  await page.locator("tgs-settings .row").nth(1).hover();
  await page.waitForTimeout(400);
  say(
    !(await inspecting()) && (await page.evaluate(() => window.useAll(".mark.lit").length)) === 0,
    "pieces: changing one ends it, and nothing is marked then",
  );
  await page.keyboard.press("Control+A");
  await page.keyboard.type("22px");
  await page.keyboard.press("Tab");
  await settle(page);
  const size = await page.evaluate(() => {
    const [picker] = window.useAll("tgs-pieces");
    return getComputedStyle(picker.look().find(({ name }) => name === "Title").element).fontSize;
  });
  say(
    size === "22px" && (await listedNow()).length === 4,
    `pieces: a value is changed there: ${size}, ${await listedNow()}`,
  );
  await page.locator(".piece button", { hasText: "Card" }).click();
  await settle(page);
  say(
    same(await names(), ["Card"]) && (await listedNow()).includes("border-radius"),
    `pieces: its card is a press away: ${await names()}`,
  );
  // After it the cards work again, and the values follow what the piece has become.
  await on("Title");
  say(
    (await lamp()) === "off" && same(await names(), ["Card"]),
    `pieces: then a press acts, and the piece stays picked: ${await lamp()}, ${await names()}`,
  );
  await page.getByRole("button", { name: "Show the first states" }).click();
  await settle(page);
  say((await lamp()) === "on", `pieces: and back to the first states: ${await lamp()}`);
  await page.getByRole("button", { name: "All values", exact: true }).click();
  await settle(page);
  say((await names()) === undefined, "pieces: All values lets go of it");
  // By the keyboard alone.
  await page.keyboard.press("Alt+i");
  await settle(page);
  await page.locator("tgs-pieces .over").first().focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await settle(page);
  say(
    same(await names(), ["Card", "Slider"]) && (await inspecting()),
    `pieces: the arrow keys go through them: ${await names()}`,
  );
  await page.keyboard.press("Enter");
  await settle(page);
  say(
    (await inspecting()) && (await page.locator(".piece h3:focus").count()) === 1,
    "pieces: Enter goes to the values",
  );
  await page.keyboard.press("Escape");
  await settle(page);
  say(!(await inspecting()), "pieces: Escape stops it");
  // A menu that is open stays so for its own pieces.
  const evening = page.locator("tgs-pieces").nth(1).locator("tgs-sub-button").last();
  await evening.click();
  await settle(page);
  await inspect();
  await page.getByRole("menuitemradio", { name: "Night" }).click();
  await settle(page);
  const mode = await page.evaluate(
    () => window.useAll("tgs-themes-page")[0].states["input_select.preview_mode"].state,
  );
  say(
    (await names()).at(-1) === "Menu" && mode === "Evening",
    `pieces: a menu is inspected as it is open: ${await names()}, ${mode}`,
  );
  await page.close();
};

/** The preview of one's own cards on the Themes page: one for each variant ticked, on made-up entities. */
const myCards = async () => {
  // What it keeps in the browser is not for the parts that run beside it.
  const alone = await loggedIn();
  const page = await open("/tangram-studio/_themes", listed, alone);
  const cards = () =>
    page.evaluate(() =>
      window.useAll("figcaption.caption .grow").map((one) => one.textContent.trim()),
    );
  const press = async (name, at = "first") => {
    await page.getByRole("button", { name, exact: true })[at]().click();
    await settle(page);
  };
  await page.getByRole("tab", { name: "My cards" }).click();
  await settle(page);
  say(same(await cards(), []), "my cards: none until one is added");
  await press("Add a card");
  await page.getByPlaceholder("Find by name").fill("climate");
  await settle(page);
  await page
    .locator("tgs-part-picker .tile .name", { hasText: /^\s*climate\s*$/ })
    .first()
    .click();
  await settle(page);
  // On its words, not on the box.
  await page.getByText("Idle", { exact: true }).click();
  await press("Add", "last");
  say(
    same(await cards(), ["climate, Heating", "climate, Idle"]),
    `my cards: a card for each variant ticked: ${await cards()}`,
  );
  const target = (at) =>
    page.evaluate((at) => {
      const { shownHass } = window.useAll("tgs-pieces tgs-studio-preview")[at];
      const [thermostat] = Object.values(shownHass.states).filter(
        ({ entity_id }) => entity_id === "climate.demo_thermostat",
      );
      return thermostat?.attributes.temperature;
    }, at);
  const before = [await target(0), await target(1)];
  await page
    .locator("tgs-pieces")
    .first()
    .getByRole("button", { name: /increase|raise|up/i })
    .first()
    .click();
  const again = page.getByRole("button", { name: "Show the first states" });
  await again.waitFor();
  const after = [await target(0), await target(1)];
  say(
    before[0] !== undefined && after[0] > before[0] && after[1] === before[1],
    `my cards: a press changes that card alone: ${before} to ${after}`,
  );
  await again.click();
  await settle(page);
  say((await target(0)) === before[0], "my cards: and back to the first states");
  const heights = () =>
    page.evaluate(() =>
      window.useAll("tgs-pieces").map((one) => Math.round(one.getBoundingClientRect().top)),
    );
  const stood = await heights();
  await press("Arrange");
  say(same(await heights(), stood), "my cards: Arrange moves no card");
  await press("Down: climate, Heating");
  await page.reload();
  await becomes(page, () => window.useAll("figcaption.caption .grow").length === 2);
  say(
    same(await cards(), ["climate, Idle", "climate, Heating"]),
    `my cards: kept as arranged: ${await cards()}`,
  );
  await press("Arrange");
  await press("Remove: climate, Idle");
  say(same(await cards(), ["climate, Heating"]), `my cards: one taken out: ${await cards()}`);
  await press("Remove: climate, Heating");
  await alone.close();
};

/** From a piece of a card to the tangram that draws it, and back to the theme as it was left. */
const thereAndBack = async () => {
  const alone = await loggedIn();
  const page = await open("/tangram-studio/_themes", listed, alone);
  const id = "zz_use_there";
  await call(page, {
    type: "tangram_studio/save",
    definition: {
      tangram: id,
      render: {
        type: "button",
        entity: "light.zz_use_nowhere",
        name: "Before",
        sub_buttons: [
          {
            type: "sub_button",
            name: "Go",
            icon: { map: { on: "mdi:fire" }, default: "mdi:flash" },
          },
        ],
      },
    },
  });
  await page.evaluate((tangram) => {
    localStorage["tangram-studio:theme-cards"] = JSON.stringify([{ tangram }]);
    localStorage["tangram-studio:theme-preview"] = "mine";
  }, id);
  await page.reload();
  await becomes(page, () => window.useAll("tgs-pieces")[0]?.look().length > 3);
  await pressTheme(page, "tile");
  const state = () =>
    page.evaluate(() => {
      const { picked, draft, tab, showing } = window.useAll("tgs-themes-page")[0];
      const title = window
        .useAll("tgs-pieces")[0]
        ?.look()
        .find(({ name }) => name === "Title");
      return {
        picked: picked?.names,
        changed: JSON.stringify(draft ?? null).includes("21px"),
        tab,
        showing,
        said: title?.element.shadowRoot.textContent.trim(),
      };
    });
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await settle(page);
  const at = await page.evaluate(() => {
    const pieces = window.useAll("tgs-pieces")[0].look();
    const { element } = pieces.find(
      ({ name, within }) => name === "Icon" && within[0]?.name === "Sub-button",
    );
    const { left, top, width, height } = element.getBoundingClientRect();
    return [left + width / 2, top + height / 2];
  });
  await page.mouse.click(...at);
  await settle(page);
  // A change of the theme that is not saved, which has to be there on the way back.
  await page.locator("tgs-settings .row", { hasText: "size" }).first().click();
  await settle(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.type("21px");
  await page.keyboard.press("Tab");
  await settle(page);
  const before = await state();
  await page.getByRole("button", { name: "Edit tangram" }).click();
  await becomes(page, () => window.useEditor?.()?.draft);
  await settle(page);
  const selected = await page.evaluate(() => window.useEditor().selection.path);
  say(
    same(selected, ["sub_buttons", 0]),
    `there and back: the editor has the part of the piece selected: ${JSON.stringify(selected)}`,
  );
  say(
    await becomes(page, () => {
      const [map] = window.useAll("tgs-map-editor");
      return map && window.useAll(".rule", map.shadowRoot).length === 2;
    }),
    "there and back: its icon for each state is there to change",
  );
  await page.evaluate(() => {
    const editor = window.useEditor();
    editor.edit({ ...editor.draft, render: { ...editor.draft.render, name: "After" } });
  });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await becomes(
    page,
    () =>
      window.useAll("tangram-studio-app")[0].snapshot.tangrams.zz_use_there.definition.render
        .name === "After",
  );
  await page.locator("nav.way button").first().click();
  await becomes(page, () => window.useAll("tgs-themes-page")[0]?.picked);
  await settle(page);
  const after = await state();
  say(
    same(after.picked, before.picked) && after.tab === "values" && after.showing === "mine",
    `there and back: the same piece is picked again: ${after.picked}`,
  );
  say(before.changed && after.changed, "there and back: the theme's unsaved change is still there");
  say(after.said === "After", `there and back: the card is as it was saved: ${after.said}`);
  await alone.close();
};

/** An add-on for some people: on their cards alone, and everyone's or nobody's again. */
const forPeople = async () => {
  const page = await open("/tangram-studio/_themes", listed);
  const { user } = await call(page, { type: "config/auth/create", name: "Zz use person" });
  let cards;
  try {
    await page.reload();
    await page.waitForFunction(listed);
    const me = await page.evaluate(() => document.querySelector("home-assistant").hass.user);
    const chosen = async () => [(await snapshot(page, "theme")) ?? "tile"].flat();
    const was = await chosen();
    const whose = () => snapshot(page, "theme_people").then((all) => all?.small_corners ?? []);
    // On a dashboard that is open meanwhile, as another device's is. The sheet is off in these checks
    // (`withoutGlobalTheme`), so it is read.
    cards = await open("/tangram-dev", () => window.useAll("tgs-button").length > 0);
    await page.bringToFront();
    const radius = () =>
      cards.evaluate(
        () =>
          /border-radius: (.*);/.exec(
            document.getElementById("tangram-studio-theme")?.textContent ?? "",
          )?.[1],
      );
    const pick = async (name) => {
      await page.getByRole("button", { name: /^Who has Small corners/ }).click();
      await page.getByRole("menuitem", { name, exact: true }).click();
      await settle(page, 900);
    };
    const before = await radius();
    await pick("Zz use person");
    say(
      same(await whose(), [user.id]) && (await radius()) === before,
      `saving: an add-on for someone else leaves one's own cards: ${await radius()}`,
    );
    await pick(me.name);
    say(
      same(await whose(), [user.id, me.id]) && (await radius()) !== before,
      `saving: one's own add-on is on one's cards: ${before}, ${await radius()}`,
    );
    say(same(await chosen(), was), "saving: and everyone's theme stays");
    await pick("Everyone");
    say(
      (await whose()).length === 0 && (await chosen()).includes("small_corners"),
      "saving: an add-on for everyone is no longer some people's",
    );
    await page.getByRole("button", { name: "Undo", exact: true }).last().click();
    await settle(page, 900);
    say(same(await whose(), [user.id, me.id]), "saving: Undo gives it back to those who had it");
    await page.locator('.theme[data-id="small_corners"] ha-switch').click();
    await settle(page, 900);
    say(
      (await whose()).length === 0 && same(await chosen(), was),
      "saving: its switch takes it off everyone",
    );
  } finally {
    await call(page, { type: "tangram_studio/theme_people", theme: "small_corners", users: [] });
    await call(page, { type: "config/auth/delete", user_id: user.id });
    await cards?.close();
    await page.close();
  }
};

/** A theme keeps what it is given, refuses what CSS would, and "Switch to" can be undone. */
const themes = async () => {
  const page = await open("/tangram-studio/_themes", listed);
  await pressTheme(page, "tile");
  await settle(page);
  await press(page, /^Edit$/);
  const set = async (name, text) => {
    await into(page, `--tangram-${name}`, text);
    await page.keyboard.press("Tab");
    await settle(page, 200);
  };
  for (const [name, text] of [
    ["title-size", "big"],
    ["title-size", "16"],
    ["title-color", "bluish"],
    ["tint-opacity", "0.3"],
    ["title-weight", "fat"],
  ]) {
    await set(name, text);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await settle(page, 700);
    const asked = await page.locator("tgs-theme-dialog").count();
    say(!asked, `saving: a theme with ${name} at "${text}" is not saved`);
    if (asked) break;
    await set(name, "");
  }
  const good = {
    "title-size": "16px",
    "title-color": "var(--primary-color)",
    background: "linear-gradient(red, blue)",
    "tint-opacity": "30%",
    padding: "8px 16px",
    "icon-off-opacity": "0.5",
  };
  for (const [name, text] of Object.entries(good)) await set(name, text);
  await saveAs(page, "Zz use theme", { whole: true });
  await becomes(page, () => window.useAll("tangram-studio-app")[0].snapshot.themes.zz_use_theme);
  const kept = (await snapshot(page, "themes")).zz_use_theme?.definition.values;
  const sorted = (values) => Object.entries(values ?? {}).sort();
  say(
    same(sorted(kept), sorted(good)),
    `saving: a theme is what was typed: ${JSON.stringify(kept)}`,
  );

  await unsaved(page);

  const before = await snapshot(page, "theme");
  try {
    await themesTab(page, "Themes");
    await page
      .locator('.theme[data-id="zz_use_theme"]')
      .getByRole("button", { name: /^Switch to/ })
      .click();
    const on = await becomes(
      page,
      () => window.useAll("tangram-studio-app")[0].snapshot.theme === "zz_use_theme",
    );
    say(on, "saving: Switch to puts the theme on");
    const undo = page.getByRole("button", { name: "Undo" });
    const offered = await undo
      .first()
      .waitFor({ timeout: 4000 })
      .then(
        () => true,
        () => false,
      );
    say(offered, "saving: Switch to offers Undo");
    if (offered) {
      await undo.first().click();
      say(
        await becomes(
          page,
          (before) => window.useAll("tangram-studio-app")[0].snapshot.theme === before,
          before ?? "tile",
        ),
        "saving: Undo brings back the theme there was",
      );
    }
  } finally {
    await call(page, { type: "tangram_studio/global_theme", theme: before ?? null });
  }
  await page.close();
};

/**
 * An add-on, made on the Themes page, goes on top of the theme a card already has; a look leaves
 * nothing of it. It can be made a look and back, and a look's value is changed in one.
 */
const addOns = async () => {
  const page = await open("/tangram-studio/_themes", listed);
  const draft = () => page.evaluate(() => window.useAll("tgs-themes-page")[0].draft);
  const saved = async (id) => (await snapshot(page, "themes"))[id]?.definition;
  await pressTheme(page, "pill");
  await settle(page);
  await press(page, /^Edit$/);
  await into(page, "--tangram-title-size", "19px");
  await page.keyboard.press("Tab");
  await saveAs(page, "Zz use part");
  const part = await saved("zz_use_part");
  say(
    part?.add_on === true && same(part.values, { "title-size": "19px" }) && !part.modes,
    `saving: changes to a look are an add-on with only what was changed: ${JSON.stringify(part)}`,
  );
  await themesTab(page, "Themes");
  await choose(page, "More for Zz use part", "Make it a look of its own");
  const whole = await saved("zz_use_part");
  say(
    !whole?.add_on && whole?.values["title-size"] === "19px" && whole.values["border-radius"],
    `saving: an add-on made a look keeps what the look under it has: ${JSON.stringify(whole)}`,
  );
  await choose(page, "More for Zz use part", "Put it on top of any look");
  const again = await saved("zz_use_part");
  say(
    again?.add_on === true && same(again.values, part.values) && !again.modes,
    `saving: made an add-on again, it is what it was: ${JSON.stringify(again)}`,
  );
  await choose(page, "More for Zz use part", "Rename");
  const fieldOf = (name) => page.locator(`tgs-themes-page textarea[name=${name}]`);
  const typedIn = async (name, words) => {
    await fieldOf(name).click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type(words, { delay: 20 });
    await settle(page);
  };
  await settle(page);
  // The name is ready to be typed over.
  await page.keyboard.type("Pill", { delay: 20 });
  await press(page, /^Save$/);
  await settle(page, 700);
  say(
    (await page.locator("tgs-themes-page .naming .wrong").textContent()) ===
      "Another theme has this name" && (await saved("zz_use_part")).name === "Zz use part",
    "saving: a name another theme has is refused, beside it",
  );
  await typedIn("name", "Another name");
  await typedIn("description", "For the hall");
  say(
    (await page.locator("tgs-themes-page .editor h2").first().textContent()) === "Another name",
    "saving: the heading has the name as it is typed",
  );
  await press(page, /^Save$/);
  const sure = page.locator("ha-dialog", { hasText: "It will be called Another name." });
  await sure.getByText("It gets a new description.").waitFor();
  say(
    (await saved("zz_use_part")).name === "Zz use part",
    "saving: changes to a theme are said before they are saved",
  );
  await sure.getByRole("button", { name: "Save", exact: true }).click();
  say(
    await becomes(
      page,
      () =>
        window.useAll("tangram-studio-app")[0].snapshot.themes.zz_use_part.definition.name ===
        "Another name",
    ),
    "saving: a theme is renamed from its menu",
  );
  const named = await saved("zz_use_part");
  say(
    named.description === "For the hall" && same(named.values, part.values),
    `saving: its description is changed beside it: ${JSON.stringify(named)}`,
  );
  // A new theme is named and described before it is saved, and Save asks only what else it needs.
  await pressTheme(page, "pill");
  await themesTab(page, "Values");
  // What it says stays in the field, to change from.
  const itsWords = await fieldOf("description").inputValue();
  await fieldOf("description").click();
  await settle(page);
  const inFields = [await fieldOf("name").inputValue(), await fieldOf("description").inputValue()];
  say(
    itsWords !== "" && same(inFields, ["Pill", itsWords]),
    `saving: a press on a built-in theme's description keeps its text: ${JSON.stringify(inFields)}`,
  );
  await typedIn("description", "Made before saving");
  await typedIn("name", "Zz use named");
  await press(page, /^Save$/);
  const asks = page.locator("tgs-theme-dialog");
  await asks.locator("ha-input input").first().waitFor();
  await settle(page);
  const offered = await asks.locator("ha-input input").first().inputValue();
  await asks.getByText("Make a look of its own").click();
  await asks.locator("ha-switch").click();
  await asks.getByRole("button", { name: "Save", exact: true }).click();
  await asks.waitFor({ state: "detached" });
  const fresh = await saved("zz_use_named");
  say(
    offered === "Zz use named" &&
      fresh?.name === offered &&
      fresh.description === "Made before saving" &&
      !fresh.add_on,
    `saving: a new theme keeps the name and description of the form: ${offered}, ${fresh?.description}`,
  );
  await themesTab(page, "Themes");
  await pressTheme(page, "zz_use_part");
  await pressTheme(page, "pill");
  await themesTab(page, "Values");
  await settle(page);

  const lines = () =>
    page.evaluate(
      () => window.useAll("tgs-settings")[0].shadowRoot.querySelectorAll(".row").length,
    );
  /** Where the texts of the values start: a colour has a dot before it, in room that all leave. */
  const starts = () =>
    page.evaluate(() => [
      ...new Set(
        window
          .useAll("tgs-css-value")
          .map((one) => one.shadowRoot.querySelector(".read, input.text"))
          .filter((one) => one?.checkVisibility())
          .map((one) => {
            const inside = one.matches("input") ? 4 : 0;
            return Math.round(one.getBoundingClientRect().left) + inside;
          }),
      ),
    ]);
  const linesWith = async (which) => {
    await press(page, which);
    await settle(page);
    return lines();
  };
  // One button closes and opens them all; it starts with only what is set, so with some open.
  const [none, all, some] = [
    await linesWith("Collapse all"),
    await linesWith("Expand all"),
    await linesWith("Only what is set"),
  ];
  say(
    all > 100 && none === 0 && some > 0 && some < 40,
    `saving: a look's settings are all listed, none, or those set: ${all}, ${none}, ${some}`,
  );
  await expandAll(page);
  await settle(page);
  const read = await starts();
  await press(page, /^Edit$/);
  await settle(page);
  const typed = await starts();
  await press(page, /^Cancel$/);
  await settle(page);
  say(
    read.length === 1 && same(read, typed),
    `saving: all values start on one line, with a colour or not: ${read}; ${typed}`,
  );
  const said = await page.locator("tgs-settings summary .said .spoken").allTextContents();
  say(
    said.length > 5 && said.every((one) => /^\d+ of \d+ set/.test(one)),
    `saving: each group says how many are set, of how many: ${said}`,
  );
  const meters = await page.locator("tgs-settings summary .meter").evaluateAll((all) =>
    all.map((one) => {
      const { left, width } = one.getBoundingClientRect();
      const parts = [...one.children].reduce((sum, part) => sum + part.offsetWidth, 0);
      return `${Math.round(left)} ${width} ${Math.abs(parts - width) <= 2}`;
    }),
  );
  say(
    new Set(meters).size === 1 && meters[0].endsWith("true"),
    `saving: the bars of the groups are alike, and whole: ${[...new Set(meters)]}`,
  );
  await press(page, "Only what is set");
  await settle(page);
  await press(page, /^Show \d+ more$/);
  await settle(page);
  const one = await lines();
  await press(page, "Only what is set");
  await settle(page);
  say(
    one > some && one < all && (await lines()) === some,
    `saving: a group lists all of its settings by itself: ${one}`,
  );
  await press(page, /^Edit$/);
  await settle(page);
  say((await lines()) === some, `saving: what is listed stays when editing: ${await lines()}`);
  await into(page, "--tangram-border-radius", "5px");
  await page.keyboard.press("Tab");
  await into(page, "--tangram-border-radius", "");
  await page.keyboard.press("Tab");
  await page.evaluate(() => (window.useAll("tgs-settings")[0].search = ""));
  await settle(page);
  say((await lines()) === some, `saving: a setting emptied stays listed: ${await lines()}`);
  await press(page, /^Cancel$/);
  await settle(page);
  const pencil = page.getByRole("button", { name: "Change Border radius" }).first();
  const seen = () =>
    pencil.evaluate((one) => {
      let least = 1;
      for (let at = one; at; at = at.assignedSlot ?? at.parentElement ?? at.getRootNode().host)
        least = Math.min(least, getComputedStyle(at).opacity);
      return least;
    });
  await page.mouse.move(0, 0);
  const away = await seen();
  await pencil.hover();
  say(away === 0 && (await seen()) === 1, `saving: the pencil shows on its line: ${away}`);
  // Where everything under the heading stands, on a wide page and a narrow one.
  const places = () =>
    page.evaluate(() => {
      const root = window.useAll("tgs-themes-page")[0].shadowRoot;
      const inner = window.useAll("tgs-settings", root)[0].shadowRoot;
      const own = ".editor h2, .top, .segments, .previews, .naming textarea, .row";
      return [...root.querySelectorAll(own), ...inner.querySelectorAll(own)].map((one) => {
        const { top, height } = one.getBoundingClientRect();
        return `${one.querySelector(".variable code")?.textContent ?? one.classList[0]} ${Math.round(top)} ${Math.round(height)}`;
      });
    });
  for (const [id, width] of [
    ["glass", 1100],
    ["midnight", 390],
    ["paper", 390],
  ]) {
    await page.setViewportSize({ width, height: 1000 });
    await pressTheme(page, id);
    await themesTab(page, "Values");
    await becomes(page, (id) => window.useAll("tgs-themes-page")[0].chosen === id, id);
    await settle(page);
    const line = page.locator(".row.fixed", { hasText: "Border width" }).first();
    await line.scrollIntoViewIfNeeded();
    const before = await places();
    // A press on the value itself.
    await line.locator("tgs-css-value").first().click();
    await becomes(page, () => window.useAll("tgs-themes-page")[0].draft?.add_on);
    await settle(page);
    const after = await places();
    const moved = before.filter((one, index) => one !== after[index]);
    say(
      before.length > 20 && moved.length === 0 && Boolean((await draft())?.add_on),
      `saving: nothing moves when a value of ${id} is pressed: ${moved.length}, ${moved[0]}`,
    );
    await press(page, /^Cancel$/);
    await settle(page);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await pressTheme(page, "pill");
  await themesTab(page, "Values");
  await settle(page);

  // The preview has the defaults of its own mode, not of the page's.
  const strengths = [];
  for (const mode of ["Light", "Dark"]) {
    await press(page, mode);
    await settle(page);
    strengths.push(
      await page.evaluate(() => getComputedStyle(window.useAll(".gradient")[0]).opacity),
    );
  }
  await press(page, "Light");
  say(
    same(strengths, ["1", "0.9"]),
    `saving: a slider's colours in the light preview and the dark one: ${strengths}`,
  );

  // A default that differs in dark mode: both in one line, or each in its own.
  await pressTheme(page, "tile");
  await themesTab(page, "Values");
  await settle(page);
  const plain = page.locator(".row", { hasText: "Plain active color" }).first();
  const fields = () =>
    plain.evaluate((row) =>
      [...row.querySelectorAll("tgs-css-value")].map((one) => {
        const text = one.shadowRoot.querySelector("input.text");
        const dot = one.shadowRoot.querySelector(".dot");
        const { backgroundImage, backgroundColor } = getComputedStyle(dot.querySelector("i"));
        const image = backgroundImage === "none" ? backgroundColor : "halves";
        return `${one.mode}: ${text.value || text.placeholder} ${dot.className.trim()} ${image}`;
      }),
    );
  await press(page, /^Edit$/);
  await expandAll(page);
  await settle(page);
  const together = await fields();
  await plain.getByRole("button", { name: "light and dark apart" }).click();
  await settle(page);
  const apart = await fields();
  say(
    same(together, [": #2673cc / #3d8fe8 dot halves"]) &&
      same(apart, ["Light: #2673cc dot rgb(38, 115, 204)", "Dark: #3d8fe8 dot rgb(61, 143, 232)"]),
    `saving: a default for each mode is shown as such: ${together}; ${apart}`,
  );
  await press(page, "Only what is set");
  await press(page, /^Cancel$/);
  await settle(page);
  await pressTheme(page, "pill");
  await themesTab(page, "Values");
  await settle(page);

  await press(page, "Change Border radius");
  await settle(page);
  const shown = await page.evaluate(() =>
    ["Border radius", "Tint opacity, Light"].map((name) => {
      const field = window.useAll("input.text").find((one) => one.ariaLabel === name);
      return field?.value || `(${field?.placeholder})`;
    }),
  );
  say(same(shown, ["28px", "(65%)"]), `saving: the fields show what the look has: ${shown}`);
  const told = await page.evaluate(() =>
    window
      .useAll(".row")
      .map((row) => [...row.querySelectorAll("tgs-css-value")].map((one) => one.mode).join()),
  );
  say(
    told.includes("Light,Dark") && told.every((modes) => !modes || modes === "Light,Dark"),
    `saving: a value for one mode says which, and so does the other: ${[...new Set(told)]}`,
  );
  const stripes = () =>
    page.evaluate(() =>
      ["border-radius", "tint-opacity", "border-width"].map((name) => {
        const line = window
          .useAll(".row")
          .find((one) => one.querySelector("code, .wrong")?.textContent === `--tangram-${name}`);
        return line?.classList[1];
      }),
    );
  await page.keyboard.press("Tab");
  await settle(page);
  const from = await draft();
  say(
    from?.add_on === true && !from.values && same(await stripes(), ["under", "under", "under"]),
    `saving: a value left as it was is not changed: ${JSON.stringify(from)}, ${await stripes()}`,
  );
  // By its name: the same field is drawn again as its line changes.
  const field = (name) => page.getByRole("combobox", { name, exact: true });
  const valueOf = async (name) => (await draft())?.values?.[name];
  await field("Border radius").click();
  await page.getByRole("option", { name: "Slight" }).click();
  await settle(page);
  say(
    (await valueOf("border-radius")) === "8px",
    `saving: a value is picked from its list: ${await valueOf("border-radius")}`,
  );
  say(
    same(await stripes(), ["set", "under", "under"]),
    `saving: what is set here is marked as such: ${await stripes()}`,
  );
  await field("Background").click();
  await page.keyboard.type("--divid");
  await settle(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await settle(page);
  say(
    (await valueOf("background")) === "var(--divider-color)",
    `saving: a variable is found as it is typed: ${await valueOf("background")}`,
  );
  await press(page, "Clear Background");
  await settle(page);
  say((await valueOf("background")) === undefined, "saving: a value is cleared by its button");
  await press(page, "Use this value for Background");
  await settle(page);
  say(
    (await valueOf("background")) === "var(--secondary-background-color)",
    `saving: what the look has is brought in: ${await valueOf("background")}`,
  );
  await press(page, "Clear Background");
  // The browser's picker is given a colour as its window would; it can only say `#rrggbb`.
  const pick = async (hex) => {
    await page.getByLabel("Pick Background", { exact: true }).evaluate((input, hex) => {
      input.value = hex;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, hex);
    await settle(page);
    return valueOf("background");
  };
  await settle(page);
  const picked = [await pick("#ff8000")];
  await field("Background").click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("rgb(1, 2, 3)");
  await page.keyboard.press("Enter");
  await settle(page);
  picked.push(await pick("#ff8000"));
  await field("Background").click();
  await settle(page);
  const fade = page.getByRole("slider", { name: "Opacity of Background", exact: true });
  const box = await fade.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await settle(page);
  const half = await valueOf("background");
  const stays = await fade.isVisible();
  await page.keyboard.press("ArrowRight");
  await settle(page);
  const more = Number(await fade.inputValue());
  picked.push((await pick("#0080ff"))?.replace(/\d+%/, "N%"));
  say(
    same(picked, ["#ff8000", "rgb(255, 128, 0)", "rgb(0 128 255 / N%)"]),
    `saving: a picked colour is written as the one before it: ${picked}`,
  );
  say(
    /^rgb\(255 128 0 \/ (49|50|51)%\)$/.test(half) && stays && half.includes(` ${more - 1}%`),
    `saving: the list has an opacity slider, by mouse and by key: ${half}, ${stays}, ${more}`,
  );
  await field("Background").click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("var(--primary-color)");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await settle(page);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await settle(page);
  const mixed = await valueOf("background");
  await page.keyboard.press("End");
  await settle(page);
  const solid = await valueOf("background");
  await page.keyboard.press("Escape");
  await settle(page);
  say(
    mixed === "color-mix(in srgb, var(--primary-color) 1%, transparent)" &&
      solid === "var(--primary-color)" &&
      !(await fade.isVisible()) &&
      (await field("Background").evaluate((one) => one.matches(":focus"))),
    `saving: a variable stays one at any opacity, by key alone: ${mixed}, ${solid}`,
  );
  const colors = await page.evaluate(() =>
    window
      .useAll("tgs-css-value")
      .filter((one) => one.renderRoot.querySelector("input[type=color]"))
      .map((one) => (one.mode ? `${one.label}, ${one.mode}` : one.label)),
  );
  const text = colors.find((name) => /(title|icon|tint) color(, Light)?$/i.test(name));
  await field(text).first().click();
  await settle(page);
  say(
    (await page.getByRole("slider", { name: /^Opacity of/ }).count()) === 0,
    `saving: ${text} is offered no opacity`,
  );
  await page.keyboard.press("Escape");
  await press(page, "Clear Background");
  await settle(page);
  const heading = await page.evaluate(() => {
    const box = (what) => window.useAll(what)[0].getBoundingClientRect();
    const [top, values, stage] = [".editor .top", ".values", ".stage"].map(box);
    return [
      Math.round(stage.right) <= Math.round(top.left),
      top.bottom <= values.top,
      Math.abs(stage.top - top.top) < 24,
      box(".cancel").right <= box(".save").left,
    ];
  });
  say(
    same(heading, [true, true, true, true]),
    `saving: the preview is on the left, the heading over the settings, Save last: ${heading}`,
  );
  const slider = page.getByRole("slider", { name: "Tint opacity, Light, slider", exact: true });
  const start = await slider.inputValue();
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await settle(page);
  say(
    start === "65" && (await draft())?.modes?.light?.["tint-opacity"] === "66%",
    `saving: a slider starts at what the look has: ${start}, ${JSON.stringify((await draft())?.modes)}`,
  );
  const dark = page.getByRole("slider", { name: "Tint opacity, Dark, slider", exact: true });
  const keptDark = [(await draft())?.modes?.dark?.["tint-opacity"], await dark.inputValue()];
  say(
    same(keptDark, [undefined, "75"]),
    `saving: the look's dark value stays beside it: ${keptDark}`,
  );
  await press(page, /^Clear Tint opacity for Light$/);
  await settle(page);

  await into(page, "--tangram-border-radius", "3px");
  await page.keyboard.press("Tab");
  await settle(page);
  await saveAs(page, "Zz use small");
  await becomes(page, () => window.useAll("tangram-studio-app")[0].snapshot.themes.zz_use_small);
  const kept = (await snapshot(page, "themes")).zz_use_small?.definition;
  say(
    kept?.add_on === true && same(kept.values, { "border-radius": "3px" }),
    `saving: the Themes page makes an add-on: ${JSON.stringify(kept)}`,
  );
  const under = await page.evaluate(() => {
    const [heading] = window.useAll("h2.kind").filter((one) => one.textContent === "Add-ons");
    const at = window.useAll(".theme").find((one) => one.dataset.id === "zz_use_small");
    return Boolean(
      heading && at && heading.compareDocumentPosition(at) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
  say(under, "saving: an add-on is listed under Add-ons");

  const got = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const box = document.createElement("div");
    document.querySelector("home-assistant").shadowRoot.append(box);
    // Each inside a Pill card, so that there is a theme around it.
    const cards = [
      undefined,
      "zz_use_small",
      "tile",
      ["tile", "zz_use_small"],
      ["zz_use_small", "tile"],
    ];
    const drawn = cards.map((theme) => {
      const card = document.createElement("tangram-group");
      card.setConfig({
        theme: "pill",
        cards: [{ type: "button", name: "A", ...(theme && { theme }) }],
      });
      card.hass = hass;
      box.append(card);
      return card;
    });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const out = drawn.map((card) => {
      const button = window.useAll("ha-card", card.shadowRoot).at(-1);
      const style = getComputedStyle(button);
      const tint = style.getPropertyValue("--tangram-tint-opacity") || "none";
      return `${style.borderTopLeftRadius} ${tint}`;
    });
    box.remove();
    return out;
  });
  const expected = ["28px 65%", "3px 65%", "12px none", "3px none", "12px none"];
  say(
    same(got, expected),
    `saving: looks start afresh and add-ons stack: ${JSON.stringify(got)}, not ${JSON.stringify(expected)}`,
  );
  await page.close();
};

/**
 * An add-on is switched on and off for every card, whichever look is used: on the Themes page's
 * previews, and on a card with a look of its own.
 */
const everywhere = async () => {
  const page = await open("/tangram-studio/_themes", listed);
  const before = (await snapshot(page, "theme")) ?? null;
  const tile = (id) => page.locator(`.theme[data-id="${id}"]`);
  const used = (theme) =>
    becomes(
      page,
      (wanted) =>
        JSON.stringify(window.useAll("tangram-studio-app")[0].snapshot.theme ?? null) === wanted,
      JSON.stringify(theme),
    );
  /** The preview's border width, and the title size of a Pill card on the page. */
  const drawn = async () => {
    await settle(page, 700);
    return page.evaluate(async () => {
      const value = (element, name) => getComputedStyle(element).getPropertyValue(name).trim();
      const card = document.createElement("tangram-button");
      card.setConfig({ name: "A", theme: "pill" });
      card.hass = document.querySelector("home-assistant").hass;
      document.querySelector("home-assistant").shadowRoot.append(card);
      await new Promise((resolve) => setTimeout(resolve, 500));
      const own = window.useAll("ha-card", card.shadowRoot).at(-1);
      const out = [
        value(window.useAll(".previews")[0], "--tangram-border-width"),
        value(own, "--tangram-border-width"),
      ].map((width) => width === "2px");
      card.remove();
      return out;
    });
  };
  const marked = () =>
    page.evaluate(() =>
      window
        .useAll(".theme.open")
        .map((one) => one.dataset.id)
        .join(" "),
    );
  const toggle = tile("paper").locator("ha-switch");
  try {
    await call(page, { type: "tangram_studio/global_theme", theme: "midnight" });
    await used("midnight");
    say(same(await drawn(), [false, false]), "saving: Paper is off to start with");
    await toggle.click();
    say(await used(["midnight", "paper"]), "saving: an add-on goes on beside the look in use");
    for (const look of ["midnight", "pill", "tile"]) {
      await pressTheme(page, look);
      say(same(await drawn(), [true, true]), `saving: an add-on that is on shows over ${look}`);
    }
    await tile("pill")
      .getByRole("button", { name: /^Switch to/ })
      .click();
    say(await used(["pill", "paper"]), "saving: another look keeps the add-on on");
    // On every card, it cannot be shown as left out: a press shows its values and no more.
    for (const press of ["one", "another"]) {
      await pressTheme(page, "paper");
      await settle(page);
      say(
        (await marked()) === "pill paper",
        `saving: an add-on that is on stays marked after ${press} press: ${await marked()}`,
      );
    }
    await pressTheme(page, "pill");
    await toggle.click();
    say(await used("pill"), "saving: an add-on goes off and leaves the look");
    say(same(await drawn(), [false, false]), "saving: an add-on that is off shows nowhere");
    say((await marked()) === "pill", `saving: and it is not selected: ${await marked()}`);
    // Also while its own values are the ones open, by Undo, and from another page.
    await toggle.click();
    await used(["pill", "paper"]);
    await pressTheme(page, "paper");
    await toggle.click();
    await used("pill");
    await settle(page);
    say((await marked()) === "pill", `saving: off while it is open, too: ${await marked()}`);
    await toggle.click();
    await used(["pill", "paper"]);
    await page.getByRole("button", { name: "Undo" }).first().click();
    await used("pill");
    await settle(page);
    say((await marked()) === "pill", `saving: and by Undo: ${await marked()}`);
    await call(page, {
      type: "tangram_studio/global_theme",
      theme: ["pill", "paper"],
    });
    await used(["pill", "paper"]);
    await pressTheme(page, "paper");
    await call(page, { type: "tangram_studio/global_theme", theme: "pill" });
    await used("pill");
    await settle(page);
    say((await marked()) === "pill", `saving: and from another page: ${await marked()}`);
    // With changes that are not saved, it asks first.
    await toggle.click();
    await used(["pill", "paper"]);
    await pressTheme(page, "paper");
    await press(page, /^Edit$/);
    await into(page, "--tangram-title-size", "22px");
    await page.keyboard.press("Tab");
    await themesTab(page, "Themes");
    await toggle.click();
    await page.getByRole("button", { name: "Cancel", exact: true }).last().click();
    await settle(page);
    say(
      (await toggle.evaluate((one) => one.checked)) && (await marked()).includes("paper"),
      "saving: with unsaved changes it asks, and Cancel leaves it on",
    );
    await toggle.click();
    await page.getByRole("button", { name: "Leave", exact: true }).click();
    await used("pill");
    await settle(page);
    say((await marked()) === "pill", `saving: Leave takes it off: ${await marked()}`);
    // Open without being on: it is shown over the look last shown.
    await pressTheme(page, "midnight");
    await pressTheme(page, "paper");
    await settle(page);
    const over = await page.evaluate(() => {
      const style = getComputedStyle(window.useAll(".previews")[0]);
      return ["border-width", "border-radius"].map((name) =>
        style.getPropertyValue(`--tangram-${name}`).trim(),
      );
    });
    const look = (await snapshot(page, "themes")).midnight.definition.values["border-radius"];
    say(
      same(over, ["2px", look]),
      `saving: an add-on is previewed over the look shown before it: ${JSON.stringify(over)}`,
    );
    // The look and the add-on are selected apart: neither takes the other's mark, or its preview.
    say((await marked()) === "midnight paper", `saving: both stay marked: ${await marked()}`);
    await pressTheme(page, "pill");
    say((await marked()) === "pill paper", `saving: another look: ${await marked()}`);
    say(same(await drawn(), [true, false]), "saving: the selected add-on shows over another look");
    await pressTheme(page, "small_corners");
    say(
      (await marked()) === "pill paper small_corners",
      `saving: two add-ons at once: ${await marked()}`,
    );
    say(same(await drawn(), [true, false]), "saving: a second add-on leaves the first one on");
    await pressTheme(page, "small_corners");
    await pressTheme(page, "paper");
    say((await marked()) === "pill", `saving: a second press takes it off: ${await marked()}`);
    say(same(await drawn(), [false, false]), "saving: an add-on taken off leaves the preview");
    // Saved and applied in one go, over the look that was changed.
    await press(page, /^Edit$/);
    await into(page, "--tangram-title-size", "21px");
    await page.keyboard.press("Tab");
    await saveAs(page, "Zz use now", { use: true });
    say(await used(["pill", "zz_use_now"]), "saving: changes are applied as they are saved");
    await themesTab(page, "Themes");
    await choose(page, "More for Zz use now", "Make it a look of its own");
    say(
      await used("zz_use_now"),
      `saving: made a look, it is the current one: ${JSON.stringify(await snapshot(page, "theme"))}`,
    );
    await choose(page, "More for Zz use now", "Put it on top of any look");
    say(await used(["pill", "zz_use_now"]), "saving: and on top of its look again");
    say(
      (await page.getByRole("button", { name: "More for Pill" }).count()) === 0,
      "saving: a theme that ships has no menu",
    );
    // One to be deleted while it is in use.
    await call(page, {
      type: "tangram_studio/save_theme",
      definition: {
        theme: "zz_use_gone",
        name: "Zz use gone",
        add_on: true,
        values: { gap: "8px" },
      },
    });
    await becomes(page, () => window.useAll('.theme[data-id="zz_use_gone"]').length);
    await call(page, {
      type: "tangram_studio/global_theme",
      theme: ["pill", "zz_use_now", "zz_use_gone"],
    });
    await used(["pill", "zz_use_now", "zz_use_gone"]);
    await choose(page, "More for Zz use gone", "Delete");
    const asked = page.locator("ha-dialog", { hasText: "Zz use gone" });
    say(
      (await asked.getByText("It is in use").count()) > 0,
      "saving: deleting a theme in use says that it is",
    );
    await asked.getByRole("button", { name: "Delete", exact: true }).click();
    say(
      await becomes(
        page,
        () => !window.useAll("tangram-studio-app")[0].snapshot.themes.zz_use_gone,
      ),
      "saving: a theme is deleted from the menu on its tile",
    );
    say(await used(["pill", "zz_use_now"]), "saving: and the cards go on without it");
    await call(page, { type: "tangram_studio/global_theme", theme: "pill" });
    await used("pill");
    await pressTheme(page, "zz_use_now");
    // Pill is the current one: an add-on's own picture follows the look that is selected instead.
    for (const selected of ["midnight", "tile", "glass"]) {
      await pressTheme(page, selected);
      await settle(page);
      const corners = await page.evaluate(
        (ids) =>
          ids.map((id) => {
            const at = window.useAll(".theme").find((one) => one.dataset.id === id);
            const sample = window.useAll(".sample", at)[0];
            const radius = getComputedStyle(sample).getPropertyValue("--tangram-border-radius");
            return `${radius.trim()} ${sample.classList.contains("picture")}`;
          }),
        [selected, "paper"],
      );
      say(
        corners[0] === corners[1],
        `saving: an add-on's sample is over ${selected}, selected: ${JSON.stringify(corners)}`,
      );
    }
  } finally {
    await call(page, { type: "tangram_studio/global_theme", theme: before });
  }
  await page.close();
};

/** A pop-up opened by an action closes when something in it goes to another page. */
const popupLeaves = async () => {
  const page = await open("/tangram-studio", listed);
  await call(page, {
    type: "tangram_studio/save",
    definition: {
      tangram: "zz_use_popup",
      render: {
        type: "button",
        name: "Go on",
        tap_action: { action: "navigate", navigation_path: "/tangram-studio/_themes" },
      },
    },
  });
  await becomes(page, () => window.useAll("tangram-studio-app")[0].snapshot.tangrams.zz_use_popup);
  await page.evaluate(() => {
    const event = new CustomEvent("tgs-popup-open", {
      detail: { tangram: "zz_use_popup" },
      bubbles: true,
      composed: true,
    });
    document.querySelector("home-assistant").dispatchEvent(event);
  });
  const shown = () => page.evaluate(() => window.useAll("tgs-popup-dialog").length > 0);
  await settle(page, 1000);
  const before = await shown();
  await page.evaluate(() => {
    history.pushState(null, "", "/tangram-studio/_themes");
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  });
  await settle(page, 1000);
  say(
    before && !(await shown()),
    `saving: a pop-up opened by an action closes when the page changes (it was open: ${before})`,
  );
  say(page.url().endsWith("/_themes"), "saving: and stays on the page it went to");
  await page.close();
};

/** A finger's tap: the click that the browser sends after it does not land on what the tap opened. */
const touched = async () => {
  const phone = await loggedIn({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await phone.newPage();
  try {
    await page.goto(`${BASE}/tangram-dev/popups`);
    const card = page.getByText("Tangram action").first();
    await card.waitFor({ timeout: 60000 });
    await card.scrollIntoViewIfNeeded();
    await settle(page);
    const { x, y } = await card.boundingBox();
    await page.touchscreen.tap(x + 20, y + 5);
    await settle(page, 1500);
    const open = await page.evaluate(() => window.useAll("tgs-popup-dialog").length);
    say(open === 1, `saving: a pop-up opened with a finger stays open: ${open} of them`);
  } finally {
    await phone.close();
  }
};

/** The list: what is looked for is found and shown, one chosen is told about before it is opened. */
const catalog = async () => {
  const page = await open("/tangram-studio", listed);
  await call(page, {
    type: "tangram_studio/save",
    definition: {
      tangram: "zz_use_listed",
      description: "Only for the check of the list",
      params: { zz_shine: { type: "string", description: "How it shines" } },
      render: { type: "button", name: { $param: "zz_shine" }, entity: "sun.sun" },
      variants: {
        Dull: { params: { zz_shine: "Dull" } },
        Bright: { params: { zz_shine: "Bright" } },
      },
    },
  });
  await becomes(page, () => window.useAll("tangram-studio-app")[0].snapshot.tangrams.zz_use_listed);
  const search = page.locator("tgs-list-page input[type=search]");
  // Busy, the page may still be drawing the list anew.
  await search.waitFor();
  // In sight, as its stage is; drawn, as it holds a preview or says why it has none.
  await page.evaluate(() => {
    window.useTiles = (list) => {
      const pane = list.renderRoot.querySelector("aside > .scroll").getBoundingClientRect();
      const tiles = [...list.renderRoot.querySelectorAll("tgs-tangram-drawing")];
      const seen = tiles.filter((tile) => {
        const { top, bottom } = tile.getBoundingClientRect();
        return bottom > Math.max(pane.top, 0) && top < Math.min(pane.bottom, innerHeight);
      });
      const has = (what) => (tile) => tile.renderRoot.querySelector(what);
      return {
        tiles: tiles.length,
        drawn: tiles.filter(has("tgs-studio-preview, p")).length,
        blank: seen.filter((tile) => !has("tgs-studio-preview, p")(tile)).length,
        waiting: tiles.filter(has(".waiting")).length,
      };
    };
  });
  const now = () =>
    page.evaluate(() => {
      const [list] = window.useAll("tgs-list-page");
      const root = list.renderRoot;
      const ids = [...root.querySelectorAll("button.name")].map((one) => one.dataset.id);
      return {
        ids,
        chosen: root.querySelector(".tile.open button.name")?.dataset.id,
        heading: root.querySelector(".stage h2").textContent.trim(),
        why: root.querySelector(".tile.open .about")?.textContent.trim(),
        told: root.querySelector(".look").textContent,
        shown: root.querySelector(".shown tgs-studio-preview")?.instance.params.zz_shine,
        ...window.useTiles(list),
      };
    });
  const find = async (text) => {
    await search.fill(text);
    await settle(page, 400);
    return now();
  };
  await becomes(page, () => {
    const { drawn, blank } = window.useTiles(window.useAll("tgs-list-page")[0]);
    return drawn && !blank;
  });
  const all = await now();
  say(
    all.drawn > 3 && !all.blank && !all.waiting,
    `saving: the list draws the tangrams in sight: ${JSON.stringify({ ...all, told: "" })}`,
  );
  // Yours and the library: the other side is there at once, its drawings one in a frame, and only
  // of those in sight; one that is scrolled to is drawn then, and not again while it is away.
  const turned = await page.evaluate(async () => {
    const [list] = window.useAll("tgs-list-page");
    const root = list.renderRoot;
    const frame = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    const turn = async (side) => {
      const button = [...root.querySelectorAll(".rail button")].find((one) =>
        one.textContent.trim().startsWith(side),
      );
      button.click();
      await list.updateComplete;
      const first = window.useTiles(list);
      let most = 0;
      for (let before = first.drawn, still = 0; still < 20;) {
        await frame();
        const { drawn } = window.useTiles(list);
        most = Math.max(most, drawn - before);
        still = drawn === before ? still + 1 : 0;
        before = drawn;
      }
      return { first, most, last: window.useTiles(list) };
    };
    const library = await turn("All of the library");
    const last = [...root.querySelectorAll("tgs-tangram-drawing")].at(-1);
    const before = !!last.renderRoot.querySelector("tgs-studio-preview, p");
    last.scrollIntoView();
    for (let i = 0; i < 30; i++) await frame();
    const reached = window.useTiles(list);
    const [away] = root.querySelectorAll("tgs-tangram-drawing");
    let again = 0;
    const { updated } = away;
    away.updated = function (...all) {
      again++;
      return updated.apply(this, all);
    };
    list.hass = { ...list.hass };
    await list.updateComplete;
    await frame();
    delete away.updated;
    return { library, before, reached, again, yours: await turn("All of yours") };
  });
  for (const side of ["library", "yours"]) {
    const { first, most, last } = turned[side];
    // Busy, a frame or two may pass between two looks here.
    say(
      first.tiles > 20 &&
        !first.drawn &&
        most > 0 &&
        most <= 3 &&
        !last.blank &&
        last.drawn < last.tiles,
      `saving: turning to ${side} draws what is in sight, a few at a time: ${JSON.stringify(turned[side])}`,
    );
  }
  say(
    !turned.before && !turned.reached.blank && !turned.again,
    `saving: a tile is drawn when it is scrolled to, and rests out of sight: ${JSON.stringify({ ...turned, library: 0, yours: 0 })}`,
  );
  const named = await find("zz use listed");
  say(
    named.ids[0] === "zz_use_listed" &&
      named.chosen === named.heading &&
      named.heading === "zz_use_listed",
    `saving: what is looked for is shown: ${named.ids.slice(0, 3)}, ${named.chosen}, ${named.heading}`,
  );
  say(
    ["Only for the check", "How it shines", "Nowhere yet"].every((one) => named.told.includes(one)),
    "saving: one chosen in the list says what it is, its inputs and its uses",
  );
  const input = await find("zz_shine");
  say(
    input.ids.includes("zz_use_listed") && input.why === "Input: zz shine",
    `saving: a tangram is found by its input, and says so: ${input.why}`,
  );
  const slipped = await find("zz use lsited");
  say(slipped.ids[0] === "zz_use_listed", `saving: a slip still finds it: ${slipped.ids[0]}`);
  const none = await find("qqqqqq");
  say(
    !none.ids.length && none.heading === "zz_use_listed",
    `saving: nothing found keeps what was chosen: ${none.ids.length}, ${none.heading}`,
  );
  await find("zz use listed");
  await page.locator("tgs-list-page .modes ha-dropdown ha-button").click();
  await page.locator("tgs-list-page .modes ha-dropdown-item", { hasText: "Bright" }).click();
  await settle(page, 300);
  say((await now()).shown === "Bright", `saving: the list shows a variant: ${(await now()).shown}`);
  // The keys: down from the search goes to the row below, Enter opens what is chosen.
  const many = await find("light");
  await search.press("ArrowDown");
  await settle(page, 200);
  const below = await now();
  say(
    below.chosen !== many.chosen && below.heading === below.chosen,
    `saving: the arrow keys go through what was found: ${many.chosen} to ${below.chosen}`,
  );
  await search.press("Enter");
  await page.waitForFunction(editorReady);
  say(page.url().endsWith(`/${below.chosen}`), `saving: Enter opens the chosen one: ${page.url()}`);
  // As if another tab had looked at another one meanwhile.
  await page.evaluate(() => localStorage.setItem("tangram-studio:list-chosen", "fan"));
  await page.goBack();
  await page.waitForFunction(() => window.useAll(".tile.open").length);
  say(
    (await now()).chosen === below.chosen,
    "saving: back in the list, it is still the chosen one",
  );
  await page.close();
};

/** Puts an add-on on, from the list beside those that are on. */
const putOn = async (page, name) => {
  const box = page.locator("tgs-add-ons").first();
  await box.getByRole("button", { name: "Add", exact: true }).click();
  await box.locator(".item", { hasText: name }).click();
  await settle(page);
};

/**
 * Every look and add-on picked in the Theme menu is on the card as it is drawn: its corners, fill
 * and border against the theme's own values, worked out beside the card. A tangram with a look of
 * its own keeps that one, and the menu says so.
 */
const lookDrawn = async () => {
  const page = await open("/tangram-studio/fan", editorReady);
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  await settle(page);
  const chosenOnes = await page.locator(".look-panel input:checked").count();
  say(chosenOnes === 1, `saving: the Theme panel says which look is chosen: ${chosenOnes}`);
  /** What of a list of themes, each over the last, is not what the card is drawn with. */
  const now = (names) =>
    page.evaluate((names) => {
      const { snapshot } = window.useAll("tangram-studio-app")[0];
      const editor = window.useEditor();
      const frame = window.useAll(".frame", editor.shadowRoot)[0];
      const card = window.useAll("ha-card", frame)[0];
      const values = {};
      for (const name of names) {
        const { definition } = snapshot.themes[name];
        Object.assign(values, definition.values, definition.modes?.light);
      }
      const probe = document.createElement("div");
      card.parentNode.append(probe);
      const bad = [];
      const drawn = getComputedStyle(card);
      for (const [name, property] of [
        ["border-radius", "borderTopLeftRadius"],
        ["background", "backgroundColor"],
        ["box-shadow", "boxShadow"],
        ["filter", "filter"],
      ]) {
        if (values[name] === undefined) continue;
        probe.style[property] = values[name];
        const wanted = getComputedStyle(probe)[property];
        // A shadow that nobody sees is as good as none, and can be listed beside another.
        const seen = (shadow) => (/^rgba\(0, 0, 0, 0\)( 0px){4}$/.test(shadow) ? "none" : shadow);
        if (seen(drawn[property]) !== seen(wanted))
          bad.push(`${name} ${drawn[property]}, not ${wanted}`);
      }
      if (values["border-width"]) {
        const line = getComputedStyle(card, "::after").boxShadow;
        if (!line.includes(` ${values["border-width"]} inset`)) bad.push(`border ${line}`);
      }
      probe.remove();
      return bad;
    }, names);
  /** The same once it has changed over, which is not at once. */
  const wrong = async (names) => {
    let bad = await now(names);
    for (let tries = 0; tries < 20 && bad.length; tries++) {
      await settle(page, 150);
      bad = await now(names);
    }
    return bad;
  };
  const all = await page.evaluate(() =>
    Object.entries(window.useAll("tangram-studio-app")[0].snapshot.themes)
      .filter(([, { origin }]) => origin === "shipped")
      .map(([id, { definition }]) => ({ id, name: definition.name, addOn: definition.add_on })),
  );
  const pick = async (name) => {
    // One press each: the panel stays open from one to the next.
    await page.getByRole("radio", { name, exact: true }).click({ timeout: 4000 });
    await settle(page, 200);
  };
  const looks = all.filter(({ addOn }) => !addOn);
  const addOns = all.filter(({ addOn }) => addOn);
  say(looks.length > 4 && addOns.length > 2, `saving: the shipped themes: ${all.length}`);
  for (const { id, name } of looks) {
    await pick(name);
    const bad = await wrong([id]);
    say(!bad.length, `saving: ${name}, picked, is drawn: ${bad}`);
  }
  for (const { id, name } of addOns) {
    await putOn(page, name);
    const bad = await wrong([looks.at(-1).id, id]);
    say(!bad.length, `saving: ${name} is drawn over ${looks.at(-1).name}: ${bad}`);
    await page.getByRole("button", { name: `Take off ${name}` }).click();
    await settle(page, 200);
  }
  await page.evaluate(() => {
    const editor = window.useEditor();
    editor.edit({ ...editor.draft, render: { ...editor.draft.render, theme: "glass" } });
  });
  await settle(page);
  const kept = await wrong(["glass"]);
  const told = page.locator(".own-theme");
  const text = (await told.count()) === 1 ? (await told.innerText()).trim() : "nothing";
  say(
    !kept.length && /has its own theme: Glass$/.test(text),
    `saving: a look of its own is kept, and the menu says so: ${text} ${kept}`,
  );
  await told.click();
  await settle(page);
  const chosen = await page.locator('.look-tile[aria-pressed="true"]').allInnerTexts();
  say(/^Glass/.test(chosen[0] ?? ""), `saving: from there one comes to that look: ${chosen}`);
  // Drawn again right after the press, as by any change of state: the box is not closed by it.
  const pressed = await page.evaluate(async () => {
    const editor = window.useEditor();
    const box = () =>
      window.useAll("details", editor.shadowRoot).find((one) => /^\s*Theme/.test(one.innerText));
    const were = box().open;
    box().querySelector("summary").click();
    editor.requestUpdate();
    await new Promise((resolve) => setTimeout(resolve, 400));
    return [were, box().open];
  });
  say(same(pressed, [true, false]), `saving: a box takes every press: ${pressed}`);
  await page.close();
};

/** The Theme panel stays open while one look after another is tried, with the card in view. */
const lookMenu = async () => {
  const page = await open("/tangram-studio/fan", editorReady);
  await page.setViewportSize({ width: 1440, height: 640 });
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  await settle(page);
  const cut = await page.evaluate(() => {
    const card = window
      .useAll("ha-card", window.useAll(".frame", window.useEditor().shadowRoot)[0])[0]
      .getBoundingClientRect();
    const canvas = window.useAll(".canvas")[0].getBoundingClientRect();
    const panel = window.useAll(".look-panel")[0].getBoundingClientRect();
    return [
      card.top >= panel.bottom ? "" : "under the panel",
      card.bottom <= canvas.bottom ? "" : "below the canvas",
    ].filter(Boolean);
  });
  say(!cut.length, `saving: with the Theme panel open the card is ${cut}`);
  for (const name of ["Glass", "Dusk"])
    await page.getByRole("radio", { name, exact: true }).click({ timeout: 4000 });
  // The arrow keys go through them too.
  await page.keyboard.press("ArrowUp");
  const other = await becomes(page, () => window.useEditor().look.tangram !== "dusk");
  say(other, "saving: an arrow key shows the next look");
  await page.getByRole("radio", { name: "Pill", exact: true }).click({ timeout: 4000 });
  const shown = await becomes(page, () => window.useEditor().look.tangram === "pill");
  say(shown, "saving: a look picked in the Theme panel is shown");
  // An add-on is put on beside the looks, is not one of them, and leaves the look as it was.
  const listed = await page.evaluate(() => {
    const { snapshot } = window.useAll("tangram-studio-app")[0];
    return window
      .useAll(".look-panel .radios label")
      .some((one) => one.textContent.trim() === snapshot.themes.paper.definition.name);
  });
  say(!listed, "saving: the Theme panel's looks have no add-on among them");
  const style = () =>
    page.evaluate(() => {
      const vars = window.useEditor().lookStyle();
      return [vars["--tangram-border-width"], vars["--tangram-border-radius"]];
    });
  await putOn(page, "Paper");
  say(same(await style(), ["2px", "28px"]), `saving: an add-on over Pill: ${await style()}`);
  await page.getByRole("button", { name: "Take off Paper" }).click();
  await settle(page);
  say(same(await style(), ["0px", "28px"]), `saving: Pill without it: ${await style()}`);
  await page.keyboard.press("Escape");
  const closed = await becomes(page, () => !window.useAll(".look-panel").length);
  say(closed, "saving: Escape closes the Theme panel");
  await page.close();
};

/** A button's style is the Themes page's own settings: what it sets over the theme it is drawn in. */
const partStyle = async () => {
  const page = await open("/tangram-studio/light", editorReady);
  const node = () => page.evaluate(() => window.useEditor().draft.render);
  await page.evaluate(() => {
    const editor = window.useEditor();
    Object.assign(editor, { selection: { kind: "node", path: [] }, tab: "look" });
  });
  await settle(page);
  // A slow machine draws the box's options later; without them the check below says so.
  await page
    .locator(`${ASIDE} .option.row > .name`, { hasText: "Long text" })
    .first()
    .waitFor({ timeout: 6000 })
    .catch(() => {});
  const titles = (await page.locator(`${ASIDE} summary:visible`).allInnerTexts())
    .slice(0, 4)
    .map((title) => title.trim().split("\n")[0].trim());
  const names = await page.locator(`${ASIDE} .option.row > .name`).allInnerTexts();
  say(
    same(titles, ["Theme", "Color", "Layout", "Movement"]) &&
      ["Tint", "Long text", "Layout"].every((name) => names.includes(name)),
    `saving: looks are in boxes: ${titles}: ${names}`,
  );
  const list = page.locator("tgs-settings");
  await list.locator("summary", { hasText: "Icon" }).click();
  const row = list.locator(".row", { hasText: /^\s*Icon size/ });
  const type = async (text) => {
    await row.getByRole("combobox").click();
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Delete");
    await page.keyboard.type(text);
    await page.keyboard.press("Tab");
    await settle(page);
  };
  await type("31px");
  const set = [(await node()).style, await row.getAttribute("class")];
  say(
    same(set[0], { icon_size: 31 }) && /\bset\b/.test(set[1]),
    `saving: style is set: ${JSON.stringify(set)}`,
  );
  await type("2em");
  const wrong = await row.locator(".wrong").count();
  say(wrong === 1, "saving: a style says why a value cannot be used");
  await type("");
  say(!(await node()).style, "saving: a style emptied leaves nothing");
  await page.evaluate(() => (window.useEditor().finding = "radius"));
  await settle(page);
  await page.evaluate(() => (window.useEditor().finding = ""));
  await settle(page);
  say(await row.isVisible(), "saving: a group of the style stays open after a search");
  const line = page.locator(`${ASIDE} summary`, { hasText: "Theme" });
  const folded = [await line.innerText(), await page.locator(".look-tile").count()];
  say(
    /As the dashboard/.test(folded[0]) && folded[1] === 0,
    `saving: a theme is one line until it is pressed: ${JSON.stringify(folded)}`,
  );
  await line.click();
  await page.locator(".look-tile", { hasText: "Glass" }).click();
  await settle(page);
  await putOn(page, "Paper");
  const { theme } = await node();
  say(
    same(theme, ["glass", "paper"]),
    `saving: a look and an add-on are picked: ${JSON.stringify(theme)}`,
  );
  say(
    /Glass \+ Paper/.test(await line.innerText()),
    "saving: the line says the theme and what is on top",
  );
  await page.evaluate(() => {
    const editor = window.useEditor();
    const when = [{ if: { condition: "width", below: 160 }, set: {} }];
    editor.edit({
      ...editor.draft,
      render: { ...editor.draft.render, style: { icon_size: 30 }, when },
    });
    editor.ruled = { path: [], index: 0 };
  });
  await settle(page);
  await type("20px");
  const ruled = await node();
  say(
    same(ruled.when[0].set, { style: { icon_size: 20 } }) && ruled.style.icon_size === 30,
    `saving: a rule changes a style, only while it applies: ${JSON.stringify(ruled.when)}`,
  );
  // Every part has them, a tangram used in another too: its own groups first.
  const groupsOf = async (part) => {
    await page.evaluate((part) => {
      const editor = window.useEditor();
      editor.edit({ ...editor.draft, render: { type: "stack", parts: [part] } });
    }, part);
    await settle(page);
    await page.evaluate(() => {
      const selection = { kind: "node", path: ["parts", 0] };
      Object.assign(window.useEditor(), { selection, tab: "look", unfolded: [] });
    });
    await settle(page);
    return (await list.locator("summary > span:first-child").allInnerTexts()).map((text) =>
      text.trim(),
    );
  };
  const inRow = await groupsOf({ type: "row", entity: "light.bed_light" });
  say(inRow[0] === "Rows and badges" && inRow.length === 3, `saving: a row's style: ${inRow}`);
  const params = { entity: "light.bed_light" };
  const used = await groupsOf({ type: "tangram", tangram: "light", params });
  say(used[0] === "Card" && used.length === 6, `saving: the style of a tangram used: ${used}`);
  // The groups that are open stay so from part to part.
  await type("26px");
  const [use] = (await node()).parts;
  say(same(use.style, { icon_size: 26 }), `saving: is set on the use: ${JSON.stringify(use)}`);
  // One menu says what sets an option: a value, the state, a template or a parameter.
  await groupsOf({ type: "button", name: "Lamp" });
  await page.evaluate(() => (window.useEditor().tab = "general"));
  await settle(page);
  await choose(page, "What sets Name", "A template");
  const written = (await node()).parts[0].name;
  await choose(page, "What sets Name", "One value");
  const emptied = (await node()).parts[0];
  say(
    same(written, { template: "Lamp" }) && !("name" in emptied),
    `saving: one menu for what sets an option: ${JSON.stringify([written, emptied])}`,
  );
  await page.close();
};

/** What a person does on the card: where a part is, a drag, a press on a +, what is selected. */
const builder = (page) => {
  const middle = async (find) => {
    const box = await page.evaluate((find) => {
      const [frame] = window.useAll(".frame.building");
      const part =
        find === "Zed" || find === "Own"
          ? window.useAll("*", frame).find((e) => e.config?.$at && e.textOf?.() === find)
          : undefined;
      const text = window
        .useAll("*", frame)
        .find((e) => !e.children.length && e.textContent.trim() === find);
      const { x, y, width, height } = (part ?? text).getBoundingClientRect();
      return { x, y, width, height };
    }, find);
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const drag = async ([x0, y0], [x1, y1]) => {
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 5 });
    await page.mouse.move(x1, y1, { steps: 5 });
    await page.mouse.up();
    await settle(page);
  };
  const selected = () => page.evaluate(() => window.useEditor().selection.path);
  /** Presses the + over or under the part that says this, and picks what to add there. */
  const plus = async (name, after, what) => {
    const [x, y] = await middle(name);
    await page.mouse.move(x, y);
    await page.mouse.move(x, y + (after ? 14 : -14), { steps: 3 });
    await settle(page, 200);
    const at = await page.evaluate(() => {
      const one = window.useAll(".tgs-builder-plus").find((plus) => plus.getClientRects().length);
      const { x, y, width, height } = one.getBoundingClientRect();
      return [x + width / 2, y + height / 2];
    });
    await page.mouse.click(...at);
    await settle(page);
    await fromList(page, what);
  };
  return { middle, drag, plus, selected };
};

/** In a list where some items stand for others, each is selected and moved, and parts dropped. */
const buildingSpread = async () => {
  const page = await open("/tangram-studio/zz_use_spread", editorReady);
  await page.setViewportSize({ width: 1440, height: 1600 });
  await settle(page, 1000);
  const { middle, drag, plus, selected } = builder(page);
  const cards = () =>
    page.evaluate(() =>
      window
        .useEditor()
        .draft.render.cards.map(
          (card) => card.$each ?? card.$if ?? card.$slot ?? card.name ?? "new",
        )
        .join(" "),
    );
  for (const [name, at] of [
    ["First", 0],
    ["Ann", 1, "render"],
    ["Bob", 1, "render"],
    ["Some", 3, "render"],
    ["Slotted", 4],
    ["Last", 5],
  ].map(([name, ...at]) => [name, at])) {
    await page.mouse.click(...(await middle(name)));
    await settle(page);
    say(
      same(await selected(), ["cards", ...at]),
      `saving: building among repeats, a press selects ${name}: ${await selected()}`,
    );
  }
  const moves = [
    ["Last", "First", "Last First names none some extra"],
    ["Bob", "Last", "names Last First none some extra"],
    ["Slotted", "Some", "names Last First none extra some"],
    ["Some", "First", "names Last some First none extra"],
  ];
  for (const [name, to, expected] of moves) {
    await drag(await middle(name), await middle(to));
    say(
      (await cards()) === expected,
      `saving: building among repeats, ${name} goes before ${to}: ${await cards()}`,
    );
  }
  await plus("Last", false, "Button");
  say(
    (await cards()) === "names new Last some First none extra",
    `saving: building among repeats, a + adds a part there: ${await cards()}`,
  );

  // In a window too low for all of it, a drag held at the lower edge scrolls to the rest.
  await page.setViewportSize({ width: 1440, height: 520 });
  await settle(page);
  const view = await page.evaluate(() => {
    const box = window.useAll(".canvas")[0];
    box.scrollTop = 0;
    const { left, bottom, width } = box.getBoundingClientRect();
    return { x: left + width / 2, y: bottom - 4, longer: box.scrollHeight > box.clientHeight };
  });
  await settle(page);
  const [x, y] = await middle("Ann");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(view.x, view.y, { steps: 8 });
  // As long as it takes: a slow computer draws fewer steps of it in the same time.
  await becomes(page, () => {
    const box = window.useAll(".canvas")[0];
    return box.scrollTop + box.clientHeight > box.scrollHeight - 2;
  });
  await settle(page);
  await page.mouse.up();
  await settle(page);
  say(
    view.longer && (await cards()) === "new Last some First none extra names",
    `saving: building, a drag to the edge scrolls: ${await cards()}`,
  );
  await page.close();
};

/** A repeat and a condition are filled in as forms, and the part in each has its own options. */
const repeats = async () => {
  const page = await open("/tangram-studio/zz_use_spread", editorReady);
  await settle(page, 1000);
  const card = (at) => page.evaluate((at) => window.useEditor().draft.render.cards[at], at);
  const select = async (...path) => {
    await page.evaluate((path) => {
      window.useEditor().selection = { kind: "node", path };
    }, path);
    await settle(page);
  };
  const is = async (at, expected, what) => {
    const now = await card(at);
    say(same(now, expected), `saving: repeats, ${what}: ${JSON.stringify(now)}`);
  };
  const drawn = (text) =>
    page.evaluate(
      (text) =>
        window
          .useAll("*", window.useAll("tgs-studio-preview")[0].shadowRoot)
          .filter((one) => !one.children.length && one.textContent.trim() === text).length,
      text,
    );
  const options = page.locator('aside[aria-label="Options"]');

  await select("cards", 1, "render");
  say(
    (await options.getByTitle("Name: set by each one").count()) > 0,
    "saving: repeats, an option says that each item sets it",
  );
  await choose(page, "What sets Name", "One value");
  await is(1, { $each: "names", as: "one", render: { type: "button", name: "Ann" } }, "own value");
  await choose(page, "What sets Name", "Set by each one");
  const item = { type: "button", name: { $item: "one" } };
  await is(1, { $each: "names", as: "one", render: item }, "the item's");

  await into(page, "Call each one", "person");
  await page.keyboard.press("Tab");
  await settle(page);
  const person = { type: "button", name: { $item: "person" } };
  await is(1, { $each: "names", as: "person", render: person }, "the item has another name");
  await fromSelect(options, "Drawn", "Once");
  await is(1, { type: "button", name: "Ann" }, "the part is left when it is not repeated");

  await select("cards", 5);
  await unfold(page, /^\s*Repeat/);
  const line = options.locator(".option.row", { hasText: /^\s*Drawn/ }).first();
  // In the middle: a line at the edge of the window is scrolled to by the press itself.
  await line.evaluate((one) => one.scrollIntoView({ block: "center" }));
  const top = async () => (await line.boundingBox())?.y ?? NaN;
  const pressed = await top();
  await fromSelect(options, "Drawn", "For each of a new list");
  const opened = await top();
  say(
    Math.abs(opened - pressed) < 2,
    `saving: repeats, the line stays where it was pressed: ${pressed}, ${opened}`,
  );
  const last = { type: "button", name: "Last" };
  await is(5, { $each: "items", as: "item", render: last }, "over a new list");
  say((await drawn("Last")) === 2, `saving: repeats, drawn for each: ${await drawn("Last")}`);
  await select("cards", 0);
  await unfold(page, /^\s*Shown when/);
  await fromSelect(options, "Show if", "none is given");
  await is(0, { $if: "none", render: { type: "button", name: "First" } }, "shown only if");
  say(
    (await options.getByText("it is not drawn").count()) > 0 && (await drawn("First")) === 0,
    "saving: repeats, one that is not shown in the preview says so",
  );
  await select("cards", 0, "render");
  await swap(page, "Replace with…", "Heading");
  say((await card(0)).render.type === "heading", "saving: repeats, another part takes its place");
  const row = page.locator('nav[aria-label="Parts"] .movable', { hasText: "if none is given" });
  await select("cards", 5);
  await row.first().locator(".tag").click();
  await settle(page);
  say(
    (await options.getByText("it is not drawn").count()) > 0,
    "saving: repeats, the label on a part opens its condition",
  );

  const { middle, selected } = builder(page);
  await page.mouse.click(...(await middle("Some")));
  await settle(page);
  say(
    same(await selected(), ["cards", 3, "render"]),
    `saving: repeats, a press selects the part in one: ${await selected()}`,
  );
  const rows = page.locator('nav[aria-label="Parts"] .movable');
  const count = await rows.count();
  await rows.filter({ hasText: "Ann" }).hover();
  await rows
    .filter({ hasText: "Ann" })
    .getByRole("button", { name: /^Remove/ })
    .click();
  await settle(page);
  say(
    (await rows.count()) === count - 1 && same(await selected(), ["cards", 2, "render"]),
    `saving: repeats, a part is removed from the list and the selected one stays: ${await selected()}`,
  );
  await page.close();
};

/**
 * A repeat is a part that holds others: added from "Add", with parts put in and dragged in and out,
 * taken away again, and made a tangram of its own. A condition goes wherever its part does.
 */
const holders = async () => {
  const page = await open("/tangram-studio/zz_use_room", editorReady);
  await settle(page, 1000);
  await page.evaluate(() => {
    const editor = window.useEditor();
    editor.draft = {
      tangram: "zz_use_room",
      render: { type: "section", cards: [{ type: "heading", title: { text: "Top" } }] },
    };
    editor.selection = { kind: "node", path: [] };
  });
  await settle(page);
  const cards = () => page.evaluate(() => window.useEditor().draft.render.cards);
  const says = (ok, what, now) => say(ok, `saving: holders, ${what}: ${JSON.stringify(now)}`);
  const { selected } = builder(page);
  // The first is over the parts, on the left; the other is with what the repeat holds.
  const add = async (within, what) => {
    await page
      .locator(within)
      .getByRole("button", { name: /^Add (to|a part)/ })
      .first()
      .click();
    await fromList(page, what);
  };
  const parts = 'nav[aria-label="Parts"]';
  await add(parts, "Repeat by a filter");
  let now = await cards();
  says(
    now[1]?.$each?.filter?.domain === "light" && same(await selected(), ["cards", 1]),
    "Add has a filter, which is then selected",
    now,
  );
  // Its own options are there, and not still those of the section.
  await page.locator(ASIDE).getByRole("textbox", { name: "Call each one" }).waitFor();
  await page.locator(ASIDE).getByRole("textbox", { name: "Heading", exact: true }).fill("Lamps");
  const heading = await becomes(page, () =>
    window
      .useAll("*", window.useAll("tgs-studio-preview")[0].shadowRoot)
      .some((one) => !one.children.length && one.textContent.trim() === "Lamps"),
  );
  says(heading, "its heading is drawn over what it finds", (await cards())[1].heading);
  await add(ASIDE, "Slider");
  now = (await cards())[1].render;
  says(
    now.length === 2 && now[1].type === "slider" && now[1].entity.$item === "light",
    "a part added to it is about each one",
    now,
  );

  // A row by its handle, to just over another.
  const drag = async (from, to) => {
    const row = (text) => page.locator('nav[aria-label="Parts"] .movable', { hasText: text });
    await row("Section").evaluate((one) => one.scrollIntoView({ block: "start" }));
    await settle(page);
    const grip = await row(from).locator(".drag").boundingBox();
    const goal = await row(to).boundingBox();
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(goal.x + 80, goal.y + 20, { steps: 4 });
    await page.mouse.move(goal.x + 80, goal.y + 4, { steps: 4 });
    await page.mouse.up();
    await settle(page);
  };
  await drag("Heading: Top", "Slider: each light");
  now = await cards();
  says(
    now.length === 1 &&
      same(
        now[0].render.map(({ type }) => type),
        ["button", "heading", "slider"],
      ),
    "a part is dragged into it",
    now,
  );
  await page.evaluate(() => {
    const editor = window.useEditor();
    const { draft } = editor;
    const [each] = draft.render.cards;
    const render = each.render.map((one) =>
      one.type === "heading" ? { $if: "more", render: one } : one,
    );
    editor.draft = {
      ...draft,
      params: { ...draft.params, more: { type: "boolean", default: true } },
      render: { ...draft.render, cards: [{ ...each, render }] },
    };
  });
  await settle(page);
  await drag("Heading: Top", "For each light");
  now = await cards();
  says(
    now.length === 2 && now[0].$if === "more" && now[0].render.type === "heading",
    "and out of it, with its condition",
    now,
  );
  says(same(await selected(), ["cards", 0, "render"]), "and it stays selected", await selected());
  await drag("Slider: each light", "Heading: Top");
  says(same(await cards(), now), "one that needs its item stays", (await cards()).length);

  await page.evaluate(() => {
    window.useEditor().selection = { kind: "node", path: ["cards", 1] };
  });
  await settle(page);
  await part(page, "Take the repeat away");
  const apart = await cards();
  says(
    same(
      apart.map(({ type, render }) => type ?? render.type),
      ["heading", "button", "slider"],
    ) && /^light\./.test(apart[2].entity),
    "taken away, its parts are left with the first one's values",
    apart,
  );
  await press(page, "Undo");
  await settle(page);
  await page.evaluate(() => {
    window.useEditor().selection = { kind: "node", path: ["cards", 1] };
  });
  await settle(page);
  await part(page, "Make it a tangram");
  await page.keyboard.press("Control+A");
  await page.keyboard.type("zz_use_lamps", { delay: 20 });
  await page.keyboard.press("Enter");
  await settle(page, 1500);
  now = (await cards())[1];
  const kept = (await snapshot(page, "tangrams")).zz_use_lamps?.definition;
  says(
    now.tangram === "zz_use_lamps" && kept?.render.cards[0].$each !== undefined,
    "it is a tangram of its own",
    [now, kept],
  );
  await page.close();
};

/** A part drawn for the one item of a list that a parameter names, the whole tangram included. */
const finds = async () => {
  const page = await open("/tangram-studio/section_title", editorReady);
  await settle(page, 1000);
  const render = () => page.evaluate(() => window.useEditor().draft.render);
  const select = async (...path) => {
    await page.evaluate((path) => {
      window.useEditor().selection = { kind: "node", path };
    }, path);
    await settle(page);
  };
  const options = page.locator('aside[aria-label="Options"]');
  const was = await render();
  await select();
  const drawn = () =>
    page.evaluate(() =>
      window
        .useAll("*", window.useAll("tgs-studio-preview")[0].shadowRoot)
        .some((one) => !one.children.length && one.textContent.trim() === "Lights"),
    );
  say(await drawn(), "saving: finds, the item is drawn in the preview");
  await options.locator("button.tag.label").click();
  await settle(page);
  const labels = ["Drawn", "Only where", "is", "If none is found"];
  const there = await page.evaluate(() =>
    window.useAll("ha-select").map((one) => one.label ?? one.getAttribute("label")),
  );
  say(
    labels.every((one) => there.includes(one)),
    `saving: finds, its form has a field for each: ${there}`,
  );
  await fromSelect(options, "Drawn", "Once");
  await settle(page);
  const left = await render();
  say(
    left.type === "button" && left.name === "Lights",
    `saving: finds, the part is left with what the item gave: ${JSON.stringify(left)}`,
  );
  await fromSelect(options, "Drawn", "One of sections");
  const again = await render();
  say(
    again.$find === was.$find && same(again.where, was.where) && again.as === was.as,
    `saving: finds, a part is drawn for one item: ${JSON.stringify(again)}`,
  );
  say(await drawn(), "saving: finds, and the preview still draws it");
  await page.close();
};

/**
 * Nothing needs YAML: a tangram inside another, an action that a parameter gives part of, a line of
 * text, conditions, another card and made-up attributes are all edited in fields and menus.
 */
const inFields = async () => {
  const page = await open("/tangram-studio/zz_use_room", editorReady);
  await settle(page, 1000);
  await page.evaluate(() => {
    const editor = window.useEditor();
    editor.draft = {
      ...editor.draft,
      params: {
        lamp: { type: "entity", default: "sun.sun" },
        lamps: { type: "list", of: { type: "entity" }, default: ["sun.sun"] },
      },
      render: {
        type: "section",
        cards: [
          {
            type: "button",
            entity: "sun.sun",
            name: "Own",
            tap_action: {
              action: "perform-action",
              perform_action: "homeassistant.toggle",
              target: { entity_id: { $param: "lamp" } },
              confirmation: { text: "Sure?" },
            },
          },
          { type: "tangram", tangram: "zz_use_lamp", params: { light: "sun.sun", text: "Zed" } },
          { type: "ha_card", card: { type: "markdown", content: "a" } },
          {
            type: "tangram",
            tangram: "light",
            params: { entity: "light.kitchen_lights" },
            slots: {
              more: [
                { type: "tangram", tangram: "zz_use_lamp", params: { light: { $param: "lamp" } } },
              ],
            },
          },
        ],
      },
    };
  });
  const card = (at) => page.evaluate((at) => window.useEditor().draft.render.cards[at], at);
  const params = () => page.evaluate(() => window.useEditor().draft.params);
  const options = page.locator(ASIDE);
  const select = async (tab, ...path) => {
    await page.evaluate((path) => {
      window.useEditor().selection = { kind: "node", path };
    }, path);
    await settle(page);
    if (tab) await options.getByRole("tab", { name: tab }).click();
    await settle(page);
  };
  /** The YAML boxes in sight; the panel that shows a part's YAML is folded up. */
  const boxes = () =>
    page.evaluate(
      () =>
        window.useAll("ha-yaml-editor, ha-code-editor").filter((one) => one.getClientRects().length)
          .length,
    );
  const is = (now, expected, what) =>
    say(same(now, expected), `saving: in fields, ${what}: ${JSON.stringify(now)}`);

  await select("Options", "cards", 0);
  await unfold(page, /^\s*When pressed/);
  say((await boxes()) === 0, "saving: in fields, an action with a parameter in it has no YAML");
  await options.getByText("Each value").click();
  await settle(page);
  await choose(page, "What sets Text", "Let each use set it");
  const { confirmation, target } = (await card(0)).tap_action;
  const [name] = Object.keys(await params()).filter((one) => !one.startsWith("lamp"));
  is(confirmation, { text: { $param: name } }, "a text in an action is a parameter");
  is(target, { entity_id: { $param: "lamp" } }, "and its target is still the other one");

  await select("Options", "cards", 0);
  await into(page, "Subtitle", "Hello", ASIDE);
  await page.keyboard.press("Tab");
  await settle(page);
  await choose(page, "Add to subtitle", /^State/);
  is((await card(0)).subtitle, [{ text: "Hello" }, "state"], "a line of two things");

  await select("Options", "cards", 1);
  // Its own options and the Studio's lines under them are one column.
  const edges = await page.evaluate((aside) => {
    const [root] = window.useAll(aside);
    const all = [...window.useAll(".option.row", root), ...window.useAll("tgs-fold-row", root)];
    const shown = all.filter((one) => one.checkVisibility() && !one.matches(".needs"));
    return [...new Set(shown.map((one) => Math.round(one.getBoundingClientRect().right)))];
  }, ASIDE);
  say(edges.length === 1, `saving: in fields, all options end on one line: ${edges}`);
  await into(page, "Text", "Zoe", ASIDE);
  await page.keyboard.press("Tab");
  await settle(page);
  await choose(page, "What sets Light", "Set by lamp");
  is(
    (await card(1)).params,
    { light: { $param: "lamp" }, text: "Zoe" },
    "a tangram inside, one value typed and one a parameter's",
  );
  await select("Options", "cards", 3, "slots", "more", 0);
  await into(page, "Text", "Deep", ASIDE);
  await page.keyboard.press("Tab");
  await settle(page);
  is(
    (await card(3)).slots.more[0].params,
    { light: { $param: "lamp" }, text: "Deep" },
    "a tangram in the slot of another",
  );

  await select("Options", "cards", 2);
  await page.waitForFunction(() => window.useAll("hui-markdown-card-editor").length > 0);
  say((await boxes()) <= 1, "saving: in fields, another card has Home Assistant's editor for it");

  await select("Options", "cards", 3, "slots", "more", 0);
  await part(page, "Move to Section › Cards");
  await settle(page, 900);
  is(
    [(await card(3)).slots?.more ?? [], (await card(4))?.params.text],
    [[], "Deep"],
    "a part goes to another list from its menu",
  );

  await page.getByRole("button", { name: "Test", exact: true }).click();
  await settle(page);
  await page.evaluate(() => {
    const panel = window.useAll("tgs-states-panel")[0];
    const made = { "sun.sun": { state: "above_horizon", attributes: { elevation: 5 } } };
    panel.dispatchEvent(new CustomEvent("mocks-changed", { detail: made }));
  });
  await settle(page);
  await into(page, "Elevation", "12.5");
  await page.keyboard.press("Tab");
  await settle(page);
  const made = await page.evaluate(() => window.useEditor().mocks["sun.sun"]);
  is(made?.attributes, { elevation: 12.5 }, "a made-up attribute stays a number");
  await page.close();
};

/**
 * Building on the card: a press selects a part, a + adds one there and a drag moves one; every
 * variant at once is only looked at, and testing presses the card itself.
 */
const building = async () => {
  const page = await open("/tangram-studio/zz_use_room", editorReady);
  await settle(page, 1000);
  const cards = () =>
    page.evaluate(() =>
      window.useEditor().draft.render.cards.map((card) => card.name ?? card.tangram ?? card.type),
    );
  const { middle, drag, plus, selected } = builder(page);

  for (const [name, path] of [
    ["Zed", ["cards", 0]],
    ["Own", ["cards", 1]],
  ]) {
    await page.mouse.click(...(await middle(name)));
    await settle(page);
    say(
      same(await selected(), path),
      `saving: building, a press selects ${name}: ${await selected()}`,
    );
  }
  const boxed = await page.evaluate(() =>
    [...document.body.children].some(
      (e) => e.style.border.startsWith("2px solid") && e.style.display === "block",
    ),
  );
  say(boxed, "saving: building, the selected part has an outline");

  await drag(
    await middle("Own"),
    (await middle("Zed")).map((v, i) => (i ? v : v - 60)),
  );
  say(
    same((await cards()).slice(0, 2), ["Own", "zz_use_lamp"]),
    `saving: building, a drag moves a card: ${await cards()}`,
  );
  await plus("Zed", true, "Button");
  say((await cards()).length === 4, `saving: building, a + adds a part: ${await cards()}`);
  const counts = [];
  for (const key of ["Control+z", "Control+Shift+Z", "Control+z", "Control+y"]) {
    await page.keyboard.press(key);
    await settle(page);
    counts.push((await cards()).length);
  }
  say(same(counts, [3, 4, 3, 4]), `saving: Ctrl+Z undoes, Ctrl+Shift+Z and Ctrl+Y redo: ${counts}`);
  const field = await page.evaluate(() => {
    const one = window
      .useAll("tgs-editor-page input, tgs-editor-page textarea")
      .concat(window.useAll("input, textarea"))
      .find((e) => e.checkVisibility() && (e.matches("textarea") || e.type === "text"));
    one?.focus();
    return one?.matches(":focus") ?? false;
  });
  await page.keyboard.press("Control+z");
  await settle(page);
  say(field && (await cards()).length === 4, "saving: Ctrl+Z in a field leaves the draft");
  await page.close();

  // A card with variants, seen all at once.
  const card = await open("/tangram-studio/zz_use_arrange", editorReady);
  await settle(card, 1000);
  const views = () =>
    card.evaluate(() => [
      window.useAll(".frame.building").length,
      window.useAll("tgs-studio-preview").length,
    ]);
  say(same(await views(), [1, 1]), `saving: building on one card: ${await views()}`);
  const subs = () => card.evaluate(() => window.useEditor().draft.render.sub_buttons?.length ?? 0);
  await unfold(card, /^\s*Sub-buttons/);
  await settle(card);
  await card.getByRole("button", { name: "Add to sub-buttons", exact: true }).click();
  await fromList(card, "Sub-button");
  say((await subs()) === 2, `saving: building, a sub-button from the options: ${await subs()}`);
  await showVariant(card, "All");
  await settle(card);
  say(same(await views(), [0, 2]), `saving: all at once is looked at: ${await views()}`);
  await card.getByRole("button", { name: "Test", exact: true }).click();
  await settle(card);
  say(same(await views(), [0, 1]), `saving: one card is tested: ${await views()}`);
  await card.close();
};

/** A part whose tangram a parameter chooses says so, wherever the Studio names it. */
const chosenTangram = async () => {
  const page = await open("/tangram-studio/socket_gangs", editorReady);
  await settle(page, 1000);
  await unfold(page, /^\s*Sub-buttons/);
  // The repeat holds two parts, so they are listed in its own options.
  await page.locator(ASIDE).getByText("For each of gangs").first().click();
  await settle(page);
  const said = () =>
    page.evaluate(() => {
      const text = window
        .useAll("*")
        .filter((one) => !one.children.length && !one.matches("style, script"))
        .map((one) => `${one.textContent} ${one.title ?? ""}`)
        .join("\n");
      return [text.includes("Tangram set by open"), text.includes("[object")];
    });
  say(same(await said(), [true, false]), `saving: a tangram set by a parameter: ${await said()}`);
  await page.getByText("Tangram set by open").first().click();
  await settle(page);
  const options = await page.evaluate(
    () =>
      window
        .useAll("aside p")
        .find((one) => one.textContent.includes("sets which tangram this is"))
        ?.textContent.replace(/\s+/g, " ") ?? "",
  );
  say(
    options.includes("open sets which tangram") && !(await said())[1],
    `saving: its options say which parameter: ${options}`,
  );
  await page.close();
};

/** A button in a row goes by its own width: the more of them, the sooner they stand upright. */
const rowWidths = async () => {
  const page = await open("/tangram-studio", listed);
  const got = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const lights = Object.keys(hass.states).filter((id) => id.startsWith("light."));
    const out = {};
    for (const [count, width] of [
      [1, 370],
      [2, 370],
      [3, 370],
      [3, 760],
      [5, 200],
    ]) {
      const box = document.createElement("div");
      box.style.width = `${width}px`;
      const card = document.createElement("tangram-card");
      const params = { lights: lights.slice(0, count).map((entity) => ({ entity })) };
      card.setConfig({ type: "custom:tangram-card", tangram: "std_lights", params });
      card.hass = hass;
      box.append(card);
      document.body.append(box);
      await new Promise((resolve) => setTimeout(resolve, 600));
      const rows = window.useAll("tgs-button", card.shadowRoot);
      const tops = new Set(rows.map((one) => Math.round(one.getBoundingClientRect().top)));
      const layouts = new Set(rows.map((one) => one.config.layout ?? "horizontal"));
      const [one, two] = rows.map((row) => row.getBoundingClientRect());
      const space = two ? Math.round(two.left - one.right) : 0;
      out[`${count} in ${width}`] = [rows.length, tops.size, ...layouts, space].join(" ");
      box.remove();
    }
    return out;
  });
  const want = {
    "1 in 370": "1 1 horizontal 0",
    "2 in 370": "2 1 horizontal 8",
    "3 in 370": "3 1 vertical 0",
    "3 in 760": "3 1 horizontal 8",
    "5 in 200": "5 1 icon 0",
  };
  say(
    same(got, want),
    `saving: a row of lights, by each one's width, apart while horizontal: ${JSON.stringify(got)}`,
  );
  await page.close();
};

/** The button that links an option to a parameter stands on the line of what it is beside. */
const linksInLine = async () => {
  const page = await open("/tangram-studio/heading", editorReady);
  await page.evaluate(() => {
    window.useAll("tgs-editor-page")[0].selection = { kind: "node", path: [] };
  });
  await settle(page);
  const off = await page.evaluate(() => {
    const middle = (element) => {
      const { top, height } = element.getBoundingClientRect();
      return top + height / 2;
    };
    return window.useAll(".option.row").flatMap((option) => {
      const link = option.querySelector(":scope > .end [slot=trigger]");
      const beside = option.querySelector(".fold-line, .bound, .entry, .choices, ha-switch");
      return link && beside ? [Math.round(middle(link) - middle(beside))] : [];
    });
  });
  say(
    off.length >= 3 && off.every((by) => Math.abs(by) <= 1),
    `saving: links in line with what they are beside, px off: ${off}`,
  );
  await page.close();
};

/** A part's rules, in a row under its name: each shows and changes the part as it is then. */
const ruleRow = async () => {
  const page = await open("/tangram-studio", listed);
  // A copy of the one that ships: this Home Assistant may have a changed one of the plain name.
  const { definition } = structuredClone((await snapshot(page, "tangrams")).std_lights);
  // Its rules depend on an input: plain ones first, and those at the end.
  const light = definition.render.cards[0].render.parts[0].render;
  const depending = light.when;
  light.when = [
    { if: { condition: "width", below: 160 }, set: { layout: "vertical" } },
    { if: { condition: "width", below: 60 }, set: { layout: "icon" } },
  ];
  await call(page, {
    type: "tangram_studio/save",
    definition: { ...definition, tangram: "zz_use_rules" },
  });
  await page.goto(`${BASE}/tangram-studio/zz_use_rules`);
  await page.waitForFunction(editorReady);
  await page.evaluate(() => {
    const [editor] = window.useAll("tgs-editor-page");
    editor.selection = {
      kind: "node",
      path: ["cards", 0, "render", "parts", 0, "render"],
    };
  });
  await settle(page);
  const state = () =>
    page.evaluate(() => {
      const [editor] = window.useAll("tgs-editor-page");
      const [preview] = window.useAll("tgs-studio-preview");
      return {
        shown: window
          .useAll("aside .rule")
          .find((one) => one.ariaPressed === "true")
          ?.textContent.trim(),
        layout: window.useAll("tgs-button", preview.shadowRoot)[0]?.config.layout,
        marked: window.useAll("aside .option.row.set").length,
        when: editor.draft.render.cards[0].render.parts[0].render.when,
        overflow: editor.draft.render.cards[0].render.parts[0].render.overflow,
      };
    });
  const rule = async (name) => {
    await page.getByRole("button", { name, exact: true }).click();
    await settle(page);
  };
  await rule("Narrower than 60 px");
  await page.getByRole("tab", { name: "Style" }).click();
  await settle(page);
  const tiny = await state();
  say(
    tiny.layout === "icon" && tiny.marked === 1,
    `saving: a rule's options, drawn as if it held: ${tiny.shown}, ${tiny.layout}, ${tiny.marked} marked`,
  );
  await page.getByRole("radio", { name: "Wrap" }).click();
  await settle(page);
  const wrapped = await state();
  say(
    wrapped.when[1].set.overflow === "wrap" &&
      wrapped.overflow === undefined &&
      wrapped.marked === 2,
    `saving: what is changed in a rule is that rule's: ${JSON.stringify(wrapped.when[1].set)}`,
  );
  await page.getByRole("button", { name: "Do not change: Long text" }).click();
  await settle(page);
  const back = await state();
  say(
    same(back.when, tiny.when),
    `saving: an option put back leaves the rule as it was: ${JSON.stringify(back.when[1].set)}`,
  );
  await page.evaluate(() => {
    const [menu] = window.useAll(".rules ha-dropdown");
    menu.querySelector("[slot=trigger]").click();
  });
  await settle(page);
  await page.getByRole("menuitem", { name: /^Narrower than/ }).click();
  await settle(page);
  const added = await state();
  // Before the one for narrower cards still, which has to win over it.
  say(
    added.when.length === 3 && added.when[2].if.below === 60 && added.shown.startsWith("Narrower"),
    `saving: a rule for a narrower card is added in its place: ${added.when.map((one) => one.if.below)}, ${added.shown}`,
  );
  // Its only condition removed, the rule goes with it: without one it would always apply.
  await page.getByRole("tab", { name: "Options" }).click();
  await settle(page);
  await page.evaluate(() => {
    const [conditions] = window.useAll("tgs-conditions-editor");
    window.useAll("ha-dropdown > [slot=trigger]", conditions.shadowRoot)[0].click();
  });
  await settle(page);
  await page.getByRole("menuitem", { name: "Remove", exact: true }).click();
  await settle(page);
  const gone = await state();
  say(
    same(gone.when, tiny.when) && gone.shown === "Always",
    `saving: a rule goes with its last condition: ${gone.shown}, ${gone.when.length} left`,
  );
  await rule("Narrower than 60 px");
  await rule("Always");
  const always = await state();
  say(always.layout !== "icon", `saving: Always is the part as it is: ${always.layout}`);
  // Rules that hold for some values of an input say so.
  await page.evaluate((when) => {
    const [editor] = window.useAll("tgs-editor-page");
    const draft = structuredClone(editor.draft);
    draft.render.cards[0].render.parts[0].render.when = when;
    editor.draft = draft;
  }, depending);
  await settle(page);
  const names = await page.evaluate(() =>
    window.useAll("aside .rule").map((one) => one.textContent.trim()),
  );
  say(
    names.includes("Narrower than 60 px, if direction is best_fit or vertical"),
    `saving: a rule says which value of an input it is for: ${JSON.stringify(names)}`,
  );
  await page.close();
};

/** The selected part's outline goes with it while a drag scrolls the preview. */
/**
 * Use on a dashboard: from the menu of the tangram chosen in the list, a dashboard opens for editing with the card
 * ready to paste. Nothing is saved: the card is only offered.
 */
const pastes = async () => {
  const page = await open("/tangram-studio");
  // A whole dashboard and its editor are loaded beside all the other checks.
  page.setDefaultTimeout(45000);
  // A dashboard of its own, chosen as the last one used: a new Home Assistant has none to change.
  const url_path = "zz-use-paste";
  // One left by a run that was stopped.
  for (const left of await call(page, { type: "lovelace/dashboards/list" }))
    if (left.url_path === url_path)
      await call(page, { type: "lovelace/dashboards/delete", dashboard_id: left.id });
  const { id } = await call(page, {
    type: "lovelace/dashboards/create",
    url_path,
    title: "zz_use_paste",
    mode: "storage",
  });
  try {
    await call(page, {
      type: "lovelace/config/save",
      url_path,
      config: { views: [{ type: "sections", sections: [{ type: "grid", cards: [] }] }] },
    });
    await page.evaluate(
      (url) => localStorage.setItem("tangram-studio:use-on", url),
      `/${url_path}`,
    );
    await pasted(page);
  } finally {
    // Not while it is shown: Home Assistant would ask for it again.
    await page.goto(`${BASE}/tangram-studio`);
    await page.waitForFunction(listed);
    await call(page, { type: "lovelace/dashboards/delete", dashboard_id: id });
  }
  await page.close();
};
const pasted = async (page) => {
  await settle(page, 2000);
  // Pressed first: the menu is that of the chosen one.
  await page.locator('tgs-list-page button.name[data-id="zz_use_lamp"]').click();
  await choose(page, "More for zz_use_lamp", "Use on a dashboard");
  const button = page.getByRole("button", { name: "Open the dashboard" });
  await button.waitFor();
  await settle(page, 1000);
  await Promise.all([page.waitForURL(/edit=1/), button.click()]);
  const add = page.locator("hui-grid-section .add").first();
  await add.waitFor();
  await add.click();
  // Where the Studio says it is: 2026.10 has it among the cards, on the dialog's other tab.
  const old = await page.evaluate(() =>
    document.querySelector("home-assistant").hass.config.version.startsWith("2026.10."),
  );
  if (old) {
    // Its own energy card asks there for what this Home Assistant is without, and lets that through.
    await page.evaluate(() => (window.useNoEnergy = true));
    await page.getByRole("tab", { name: "By card" }).click();
  }
  const paste = old
    ? page.getByText("Paste from clipboard", { exact: true }).first()
    : page.getByRole("button", { name: "Paste card" }).first();
  const offered = await paste.waitFor({ timeout: 30000 }).then(
    () => true,
    () => false,
  );
  const kept = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem("dashboardCardClipboard") ?? "null"),
  );
  say(
    offered && kept?.type === "custom:tangram-card" && kept.tangram === "zz_use_lamp",
    `saving: a dashboard opens with the card to paste: ${offered}, ${JSON.stringify(kept)}`,
  );
};
const outlineScrolls = async () => {
  const page = await open("/tangram-studio/zz_use_spread", editorReady);
  await page.setViewportSize({ width: 1440, height: 520 });
  await settle(page);
  // With 50 px to scroll, so that the part stays in view however slow the computer is; the card has
  // 9/20 of the height.
  const longer = await page.evaluate(() => {
    const [box] = window.useAll(".canvas");
    return box.scrollHeight - box.clientHeight;
  });
  await page.setViewportSize({ width: 1440, height: Math.round(520 + ((longer - 50) * 20) / 9) });
  await settle(page);
  const { middle } = builder(page);
  const [x, y] = await middle("First");
  await page.mouse.click(x, y);
  await settle(page);
  const state = async () => {
    const at = await middle("First");
    const box = await page.evaluate(() => {
      const [one] = [...document.body.children].filter(
        (e) => e.style.border.startsWith("2px solid") && e.style.display === "block",
      );
      const { top, bottom } = one?.getBoundingClientRect() ?? {};
      return [top, bottom];
    });
    return { at: at[1], box };
  };
  const before = await state();
  const from = await middle("Ann");
  const view = await page.evaluate(() => {
    for (let at = window.useAll(".frame.building")[0]; at;) {
      if (at.scrollHeight > at.clientHeight && /auto|scroll/.test(getComputedStyle(at).overflowY))
        return at.getBoundingClientRect().bottom;
      at = at.parentElement ?? at.getRootNode().host;
    }
    return undefined;
  });
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 5 });
  await page.mouse.move(x, view - 6, { steps: 5 });
  // Read as it scrolls, while some of the part is still in view.
  let during = before;
  for (let i = 0; i < 40 && before.at - during.at < 25; i++) {
    await page.waitForTimeout(16);
    during = await state();
  }
  // Away from both edges, where it scrolls no more.
  await page.mouse.move(x, (view + 160) / 2);
  await settle(page);
  during = await state();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  const moved = before.at - during.at;
  // An edge scrolled out of view is cut off there; the other one still goes along.
  const along = [0, 1].some((edge) => Math.abs(before.box[edge] - during.box[edge] - moved) <= 1);
  say(
    moved > 10 && before.box[0] < before.at && along,
    `saving: the outline goes with what is scrolled: ${JSON.stringify([before, during])}`,
  );
  await page.close();
};

/** A gradient behind an icon is drawn, on and off; a plain colour is mixed as it was. */
const iconGradient = async () => {
  const page = await open("/tangram-studio", listed);
  const got = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const at = new Date().toISOString();
    const out = [];
    for (const background of ["linear-gradient(red, blue)", "rgb(255, 0, 0)"])
      for (const state of ["on", "off"]) {
        const card = document.createElement("tangram-button");
        const lamp = { entity_id: "switch.zz", state, attributes: {} };
        card.setConfig({
          entity: "switch.zz",
          name: "Z",
          theme: "tile",
          style: { icon_background: background },
        });
        card.hass = {
          ...hass,
          states: { ...hass.states, "switch.zz": { ...lamp, last_changed: at, last_updated: at } },
        };
        document.body.append(card);
        await new Promise((resolve) => setTimeout(resolve, 500));
        const { backgroundImage, backgroundColor } = getComputedStyle(
          window.useAll(".icon", card.shadowRoot)[0],
        );
        out.push([
          backgroundImage.includes("rgb(255, 0, 0)"),
          backgroundColor !== "rgba(0, 0, 0, 0)",
        ]);
        card.remove();
      }
    return out;
  });
  const [gradient, colour] = [
    [true, false],
    [false, true],
  ];
  say(
    same(got, [gradient, gradient, colour, colour]),
    `saving: a gradient or a colour behind an icon: ${JSON.stringify(got)}`,
  );
  await page.close();
};

/**
 * Building: a card is one thing wherever it is held, however small, also with parts inside it; a
 * press on it goes in, to a part and then to a piece of that. Nothing is saved.
 */
/** On a canvas and over a picture, a part stands where it is let go. */
const buildingCanvas = async () => {
  const page = await open("/tangram-studio/zz_use_room", editorReady);
  await page.setViewportSize({ width: 1440, height: 1600 });
  await settle(page, 1000);
  await page.evaluate(() => {
    const editor = window.useEditor();
    const text = (name, more) => ({ type: "text", title: { text: name }, ...more });
    const picture = "<svg xmlns='http://www.w3.org/2000/svg' width='16' height='9'/>";
    const cards = [
      {
        type: "canvas",
        min_height: 200,
        elements: [text("Lone"), text("Low", { place: "bottom" })],
      },
      {
        type: "picture",
        image: `data:image/svg+xml,${encodeURIComponent(picture)}`,
        aspect_ratio: "2:1",
        elements: [text("Over"), text("Band", { place: "band" })],
      },
      { type: "stack", parts: [text("Stacked"), text("Stays")] },
      {
        type: "picture",
        image: `data:image/svg+xml,${encodeURIComponent(picture)}`,
        aspect_ratio: "2:1",
      },
    ];
    editor.edit({ ...editor.draft, render: { type: "section", cards } });
  });
  await settle(page);
  const { middle, drag, selected } = builder(page);
  const render = () => page.evaluate(() => window.useEditor().draft.render.cards);
  const box = (tag, which = 0) =>
    page.evaluate(
      ([tag, which]) => {
        const { x, y, width, height } = window.useAll(tag)[which].getBoundingClientRect();
        return { x, y, width, height };
      },
      [tag, which],
    );
  const press = async (name) => {
    await page.mouse.click(...(await middle(name)));
    await settle(page);
  };
  await press("Lone");
  await press("Lone");
  say(same(await selected(), ["cards", 0, "elements", 0]), "saving: canvas, a part is selected");
  const canvas = await box("tgs-canvas");
  const [x, y] = await middle("Lone");
  const half = [x - canvas.x - canvas.width / 2, y - canvas.y - canvas.height / 2];
  await drag([x, y], [canvas.x + canvas.width - 60, canvas.y + 40]);
  const [now] = (await render())[0].elements;
  const at = await middle("Lone");
  say(
    now.place?.at === "top_right" &&
      now.place.x % 4 === 0 &&
      Math.abs(at[0] - half[0] - (canvas.x + canvas.width - 60)) <= 4 &&
      Math.abs(at[1] - half[1] - (canvas.y + 40)) <= 4,
    `saving: canvas, a part stands where it is let go: ${JSON.stringify([now.place, at])}`,
  );
  await page.keyboard.press("Control+z");
  await settle(page);
  say(!(await render())[0].elements[0].place, "saving: canvas, a drag is undone in one step");

  await page.evaluate(() => (window.useEditor().tab = "look"));
  await settle(page);
  const points = page.locator("tgs-place-editor .points");
  await points.getByRole("radio", { name: "Middle" }).focus();
  await page.keyboard.press("ArrowUp");
  await settle(page);
  await page.keyboard.press("ArrowLeft");
  await settle(page);
  const field = page.getByRole("textbox", { name: "From the left" });
  await field.click();
  await page.keyboard.type("0.5%");
  await settle(page);
  say(
    same((await render())[0].elements[0].place, { at: "top_left", x: "0.5%" }),
    `saving: canvas, the keys and the fields do the same: ${JSON.stringify((await render())[0].elements[0].place)}`,
  );

  await press("Over");
  await press("Over");
  const over = await box("tgs-picture");
  await drag(await middle("Over"), [over.x + over.width * 0.2, over.y + over.height * 0.2]);
  const { place } = (await render())[1].elements[0];
  say(
    place?.at === "top_left" && /%$/.test(place.x) && /%$/.test(place.y),
    `saving: canvas, over a picture it is in percent: ${JSON.stringify(place)}`,
  );

  await press("Band");
  await drag(await middle("Band"), [over.x + over.width / 2, over.y + over.height / 2]);
  say(
    (await render())[1].elements[1].place === "band",
    "saving: canvas, a part stays in a picture's band",
  );

  await press("Stacked");
  await press("Stacked");
  await drag(await middle("Stacked"), [canvas.x + canvas.width - 40, canvas.y + canvas.height / 2]);
  const put = (await render())[0].elements.at(-1);
  say(
    put.title.text === "Stacked" && put.place?.at === "right",
    `saving: canvas, a part comes to it from elsewhere: ${JSON.stringify(put)}`,
  );
  await drag(await middle("Stacked"), await middle("Stays"));
  const back = (await render())[2].parts;
  say(
    back.length === 2 && back.every((part) => !part.place),
    `saving: canvas, and leaves its place there: ${JSON.stringify(back)}`,
  );

  // Nothing is over this one yet: the first part goes where it is let go too, not in the middle.
  const bare = await box("tgs-picture", 1);
  await drag(await middle("Stacked"), [bare.x + bare.width * 0.2, bare.y + bare.height * 0.2]);
  const first = (await render())[3].elements;
  say(
    first?.length === 1 && first[0].place?.at === "top_left",
    `saving: canvas, the first part over a picture stands where it is let go: ${JSON.stringify(first)}`,
  );
  await page.close();
};

const buildingCards = async () => {
  const page = await open("/tangram-studio/zz_use_room", editorReady);
  await page.setViewportSize({ width: 1440, height: 1600 });
  await settle(page, 1000);
  await page.evaluate(() => {
    const editor = window.useEditor();
    const button = (name, more) => ({
      type: "button",
      title: { text: name },
      icon: "mdi:sofa",
      ...more,
    });
    const picture = "<svg xmlns='http://www.w3.org/2000/svg' width='16' height='9'/>";
    const cards = [
      button("One", { grid_options: { columns: 8 }, sub_buttons: [{ title: { text: "In" } }] }),
      button("Two"),
      {
        type: "picture",
        image: `data:image/svg+xml,${encodeURIComponent(picture)}`,
        aspect_ratio: "16:9",
        elements: [button("Over", { place: "band" })],
      },
      { type: "group", cards: [button("Grouped")] },
    ];
    editor.edit({ ...editor.draft, render: { type: "section", cards } });
  });
  await settle(page);
  const { middle, drag, selected } = builder(page);
  const cards = () =>
    page.evaluate(() =>
      window
        .useEditor()
        .draft.render.cards.map((card) => card.title?.text ?? card.type)
        .join(" "),
    );
  await page.mouse.click(...(await middle("Over")));
  await settle(page);
  say(
    same(await selected(), ["cards", 2]),
    `saving: building, a picture is one: ${await selected()}`,
  );
  // Its handle, from its right edge to a third of the section.
  const handle = await page.evaluate(() => {
    const one = [...document.body.children].find((e) => e.title === "Drag to set the width");
    const { x, y, width, height } = one.getBoundingClientRect();
    return [x + width / 2, y + height / 2];
  });
  await drag(handle, [handle[0] - 246, handle[1]]);
  const columns = () =>
    page.evaluate(
      () =>
        window.useEditor().draft.render.cards.find((c) => c.type === "picture").grid_options
          ?.columns,
    );
  say((await columns()) === 4, `saving: building, the handle makes it narrow: ${await columns()}`);
  const [x, y] = await middle("In");
  await drag(await middle("Over"), [x + 100, y]);
  say(
    (await cards()) === "One picture Two group",
    `saving: building, the narrow picture goes beside a card: ${await cards()}`,
  );
  const [left, top] = await middle("Two");
  await drag(await middle("Over"), [left, top + 22]);
  say(
    (await cards()) === "One Two picture group",
    `saving: building, and below the next, over its lower half: ${await cards()}`,
  );
  const [low, first] = [await middle("Grouped"), await middle("One")];
  await drag(low, [first[0], first[1] - 12]);
  say(
    (await cards()) === "group One Two picture",
    `saving: building, a group moves by a card in it: ${await cards()}`,
  );
  await page.mouse.click(...(await middle("In")));
  await settle(page);
  const card = await selected();
  await page.mouse.click(...(await middle("In")));
  await settle(page);
  say(
    same(card, ["cards", 1]) && same(await selected(), ["cards", 1, "sub_buttons", 0]),
    `saving: building, another press goes in: ${card}, then ${await selected()}`,
  );
  await page.evaluate(() => (window.useEditor().tab = "look"));
  await page.mouse.click(...(await middle("One")));
  await page.mouse.click(...(await middle("One")));
  await becomes(page, () => window.useEditor().shaping);
  await settle(page);
  const piece = () => page.evaluate(() => window.useEditor().selection.piece?.name);
  const listed = await page.locator("tgs-settings .row code").allInnerTexts();
  say(
    (await piece()) === "Title" &&
      same(
        listed.sort(),
        ["color", "size", "style", "weight"].map((n) => `--tangram-title-${n}`),
      ),
    `saving: building, then to its title, with what shapes it: ${await piece()}: ${listed}`,
  );
  await page.locator(".pieces button", { hasText: "Icon" }).first().click();
  await becomes(page, () => window.useEditor().shaping?.names.includes("icon-size"));
  const color = page.locator(`${ASIDE} .option.row > .name`, { hasText: /^\s*Color/ });
  say(
    (await piece()) === "Icon" && (await color.count()) === 1,
    `saving: building, a piece is chosen beside the card too: ${await piece()}`,
  );
  await page.locator(".pieces button", { hasText: "Whole part" }).click();
  await settle(page);
  say((await piece()) === undefined, "saving: building, and the whole part again");
  await page.close();
};

/** An import says what is wrong before it is stored. */
const imports = async () => {
  const page = await open("/tangram-studio/_import", () => window.useAll("tgs-import-page")[0]);
  const paste = async (text) => {
    await page.evaluate((text) => window.useAll("tgs-import-page")[0].read(text), text);
    await settle(page, 600);
    return page.evaluate(() => {
      const root = window.useAll("tgs-import-page")[0].shadowRoot;
      return [...root.querySelectorAll("ha-alert")].map((one) => one.textContent.trim()).join(" ");
    });
  };
  const card = await paste("type: custom:tangram-card\ntangram: light\n");
  say(/card that uses a tangram/.test(card), `saving: importing a card says it is one: "${card}"`);
  const broken = await paste(
    "tangram: zz_use_broken\nrender: { type: button, icon_size: big, nmae: a }\n",
  );
  say(/nmae/.test(broken), `saving: importing a broken tangram says what is wrong: "${broken}"`);
  await paste(
    `tangram: zz_use_reach
render:
  type: button
  title: { template: "{{ now() }}" }
  tap_action: { action: perform-action, perform_action: lock.unlock }
  hold_action: { action: url, url_path: "https://elsewhere.example/x" }
`,
  );
  const told = await page.evaluate(
    () => window.useAll("tgs-import-page")[0].shadowRoot.querySelector(".reach")?.textContent ?? "",
  );
  say(
    ["lock.unlock", "https://elsewhere.example/x", "{{ now() }}"].every((one) =>
      told.includes(one),
    ),
    `saving: an import says first what it does: "${told.replace(/\s+/g, " ").trim()}"`,
  );
  const previews = () => page.evaluate(() => window.useAll(".previews tgs-studio-preview").length);
  const held = await previews();
  await page.getByRole("button", { name: "Show it", exact: true }).click();
  await settle(page);
  say(
    held === 0 && (await previews()) === 1,
    `saving: one with a template is drawn only when asked: ${held}, ${await previews()}`,
  );
  const fine = await paste("tangram: zz_use_pasted\nrender: { type: button, name: a }\n");
  const rest = await page.evaluate(() => {
    const scroll = window.useAll("tgs-import-page")[0].shadowRoot.querySelector("aside .scroll");
    const editor = scroll.querySelector("ha-code-editor").getBoundingClientRect();
    return Math.round(scroll.getBoundingClientRect().bottom - editor.bottom);
  });
  say(
    !fine && rest <= 32,
    `saving: a good one says nothing, and its text has the height: "${fine}", ${rest}px left`,
  );
  // Called something else, where its name stands.
  await page
    .getByRole("textbox", { name: "Name of the tangram", exact: true })
    .fill("Zz use import");
  await page.keyboard.press("Enter");
  await settle(page);
  await page.getByRole("button", { name: "Import it", exact: true }).click();
  await becomes(
    page,
    () => window.useAll("tangram-studio-app")[0]?.snapshot.tangrams.zz_use_import,
  );
  const kept = (await snapshot(page, "tangrams")).zz_use_import?.definition;
  say(
    same(kept?.render, { type: "button", name: "a" }),
    `saving: an import is what was pasted: ${JSON.stringify(kept)}`,
  );
  // As the documentation's "Add to my Studio" sends one: packed in the address.
  const yaml = "tangram: zz_use_link\nrender: { type: button, name: b }\n";
  const packed = deflateRawSync(yaml).toString("base64url");
  await page.goto(`${BASE}/tangram-studio/_import?yaml=${packed}`);
  await page.waitForFunction(() => window.useAll("tgs-import-page")[0]?.shadowRoot);
  await page.getByRole("button", { name: "Import it", exact: true }).click();
  await becomes(page, () => window.useAll("tangram-studio-app")[0]?.snapshot.tangrams.zz_use_link);
  const linked = (await snapshot(page, "tangrams")).zz_use_link?.definition;
  say(
    same(linked?.render, { type: "button", name: "b" }) && !page.url().includes(packed),
    `saving: a link to import brings its tangram: ${JSON.stringify(linked)}`,
  );

  // A theme: imported, opened on its page, exported as it was, and imported again beside itself.
  const theme = `theme: zz_use_shared
name: Zz use shared
values:
  border-radius: 3px
modes:
  dark:
    tint-opacity: 40%
`;
  await page.goto(`${BASE}/tangram-studio/_import`);
  await page.waitForFunction(() => window.useAll("tgs-import-page")[0]?.shadowRoot);
  const bad = await paste(theme.replace("border-radius", "border-radios"));
  say(/border-radios/.test(bad), `saving: importing a broken theme says what is wrong: "${bad}"`);
  const good = await paste(theme);
  const drawn = await page.evaluate(() => window.useAll(".previews tgs-studio-preview").length);
  say(
    !good && drawn > 5,
    `saving: a theme to import is shown on every kind of part: "${good}", ${drawn}`,
  );
  await page.getByRole("button", { name: "Import it", exact: true }).click();
  await becomes(page, () => window.useAll("tgs-themes-page")[0]?.chosen === "zz_use_shared");
  await settle(page);
  const exported = async () => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await becomes(page, () => window.useAll("pre")[0]?.textContent);
    await settle(page);
    return page.evaluate(() => window.useAll("pre")[0].textContent);
  };
  const closed = async () => {
    await page.getByRole("button", { name: "Close", exact: true }).last().click();
    await settle(page);
  };
  const text = await exported();
  say(text === theme, `saving: a theme is exported as it was imported: ${JSON.stringify(text)}`);
  await closed();
  // One that ships, and changes to it that are not saved: on their own, and with what is under them.
  await pressTheme(page, "pill");
  await settle(page);
  const pill = await exported();
  say(/^theme: pill\n/.test(pill), `saving: a theme that ships is exported: ${pill.slice(0, 40)}`);
  await closed();
  await press(page, /^Edit$/);
  await into(page, "--tangram-title-size", "19px");
  await page.keyboard.press("Tab");
  await settle(page);
  const changed = await exported();
  say(
    /add_on: true/.test(changed) && /title-size: 19px/.test(changed) && changed.length < 200,
    `saving: changes are exported before they are saved: ${JSON.stringify(changed)}`,
  );
  await page.getByText("As a full look", { exact: true }).click();
  await settle(page);
  const both = await page.evaluate(() => window.useAll("pre")[0].textContent);
  say(
    /name: Pill with my changes/.test(both) &&
      /title-size: 19px/.test(both) &&
      !/add_on/.test(both),
    `saving: and as a look, with the one under them: ${both.slice(0, 80)}`,
  );
  await closed();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Leave", exact: true }).click();
  await settle(page);
  // The Import page goes back to where it was opened.
  await themesTab(page, "Themes");
  await press(page, /^Import$/);
  await page.getByRole("button", { name: "Back to Themes", exact: true }).click();
  say(
    await becomes(page, () => location.pathname.endsWith("/_themes")),
    `saving: the Import page goes back to the Themes page: ${page.url()}`,
  );
  await page.goto(`${BASE}/tangram-studio/_import`);
  await page.waitForFunction(() => window.useAll("tgs-import-page")[0]?.shadowRoot);
  await paste(text);
  const again = await page.evaluate(
    () => window.useAll("tgs-import-page")[0].shadowRoot.querySelector(".about").textContent,
  );
  say(/have it already/.test(again), `saving: a theme that is here already says so: ${again}`);
  await paste(
    `tangram: zz_use_themed
render: { type: button, name: c, theme: zz_use_shared }
---
${theme.replace("3px", "5px")}`,
  );
  await page.getByText("Keep both", { exact: true }).click();
  await settle(page);
  // A name that is taken is said so, and another is taken with its tangram.
  const called = page.getByRole("textbox", { name: "Name of the theme", exact: true });
  const offered = await called.inputValue();
  await called.fill("Zz use shared");
  await settle(page);
  const taken = await page.evaluate(() =>
    window.useAll("tgs-import-page")[0].shadowRoot.textContent.includes("There already is a theme"),
  );
  await called.fill("Zz use renamed");
  await page.keyboard.press("Enter");
  await settle(page);
  say(
    taken && offered === "Zz use shared 2",
    `saving: a taken name is said so: ${offered}, ${taken}`,
  );
  await page.getByRole("button", { name: "Import 2", exact: true }).click();
  await becomes(
    page,
    () => window.useAll("tangram-studio-app")[0]?.snapshot.tangrams.zz_use_themed,
  );
  const themed = (await snapshot(page, "tangrams")).zz_use_themed?.definition.render.theme;
  const beside = (await snapshot(page, "themes"))[themed]?.definition;
  say(
    themed === "zz_use_renamed" &&
      beside?.name === "Zz use renamed" &&
      beside.values["border-radius"] === "5px",
    `saving: a theme goes beside another, and its tangram with it: ${themed}, ${beside?.name}`,
  );
  await page.close();
};

/** Any card on a dashboard made a tangram: from the Studio, and in the editor of one of ours. */
const fromCards = async () => {
  const page = await open("/tangram-studio/_from", () => window.useAll("button.kind")[0]);
  await page.evaluate(() => {
    const tile = { type: "tile", entity: "light.bed_light", name: "Reading", vertical: true };
    const cards = [{ ...tile, grid_options: { columns: 6 } }];
    window.useAll("tangram-studio-app")[0].dashboards = [
      { title: "Made up", url: "/made-up", config: { views: [{ title: "One", cards }] } },
    ];
  });
  await settle(page, 800);
  await page.locator("tgs-from-page button.kind", { hasText: "Reading" }).click();
  await page.waitForFunction(editorReady);
  await settle(page, 1200);
  const [definition, samples] = await page.evaluate(() => {
    const { draft, samples } = window.useEditor();
    return [draft, samples];
  });
  say(
    same(definition.render, {
      type: "ha_card",
      card: {
        type: "tile",
        entity: { $param: "entity" },
        name: { $param: "name" },
        vertical: true,
      },
    }) && same(samples, { entity: "light.bed_light", name: "Reading" }),
    `saving: a card on a dashboard opens as a tangram: ${JSON.stringify([definition.render, samples])}`,
  );
  const drawn = await page
    .locator("tgs-studio-preview hui-tile-card")
    .getByText("Reading")
    .first()
    .isVisible();
  say(drawn, "saving: and is drawn as it was, in the entity and the name it had");
  const save = page.locator("ha-button:visible", { hasText: /^\s*Save…?\s*$/ }).last();
  await save.click();
  await settle(page, 700);
  await page.locator("tgs-editor-page ha-dialog input:visible").first().fill("zz_use_from");
  await save.click();
  await becomes(page, () => window.useAll("tangram-studio-app")[0]?.snapshot.tangrams.zz_use_from);
  say(
    Boolean((await snapshot(page, "tangrams")).zz_use_from),
    "saving: a card from a dashboard is saved as a tangram",
  );

  // In the editor of a card of ours, on a dashboard: the card becomes the tangram's first use.
  await page.goto(`${BASE}/tangram-dev`);
  await page.waitForFunction(() => customElements.get("tangram-heading"));
  await page.evaluate(async () => {
    const editor = await customElements.get("tangram-heading").getConfigElement();
    editor.hass = document.querySelector("home-assistant").hass;
    editor.setConfig({
      type: "custom:tangram-heading",
      title: { text: "Upstairs" },
      grid_options: { columns: 12 },
    });
    editor.addEventListener("config-changed", (event) => (window.useMade = event.detail.config));
    editor.id = "use-made";
    editor.style.cssText = "position:fixed;inset:0;z-index:99;background:white;overflow:auto";
    document.body.append(editor);
  });
  const editor = page.locator("#use-made");
  await editor.getByRole("button", { name: "Make it a tangram" }).click();
  await editor.locator("ha-dialog ha-input input").fill("zz use made");
  await editor.getByRole("button", { name: "Create" }).click();
  await page.waitForFunction(() => window.useMade);
  const made = await page.evaluate(() => window.useMade);
  say(
    same(made, {
      type: "custom:tangram-card",
      tangram: "zz_use_made",
      params: { title: "Upstairs" },
      grid_options: { columns: 12 },
    }),
    `saving: a heading on a dashboard is made a tangram, and stays in its place: ${JSON.stringify(made)}`,
  );

  // A title takes a text input there is, and a new one.
  await page.goto(`${BASE}/tangram-studio/zz_use_made`);
  await page.waitForFunction(editorReady);
  await settle(page, 1200);
  const title = () => page.evaluate(() => window.useEditor().draft.render.title);
  await choose(page, "What sets Title", "The same in every use");
  const own = await title();
  await choose(page, "What sets Title", "Set by title");
  say(
    !same(own, { text: { $param: "title" } }) && same(await title(), { text: { $param: "title" } }),
    `saving: a title is set by a text input: ${JSON.stringify([own, await title()])}`,
  );
  await page.close();
};

/**
 * A standard tangram changed in the Studio: only the change is stored, what uses it follows (here
 * `room`, which holds `heading`), a copy that extends it follows too, and with the change put back
 * it is the library's again, and still one of yours.
 */
const standards = async () => {
  const page = await open("/tangram-studio/heading", editorReady);
  await settle(page, 1200);
  const entry = () => page.evaluate(() => window.useEditor().snapshot.tangrams.heading);
  const reset = async () => {
    const { origin, revision } = await entry();
    if (origin === "studio")
      await call(page, { type: "tangram_studio/delete", tangram: "heading", revision });
  };
  const origin = (is) =>
    becomes(page, (is) => window.useEditor().snapshot.tangrams.heading.origin === is, is);
  const save = async () => {
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await settle(page, 900);
  };
  const sizeOf = () =>
    page.evaluate(() => {
      const preview = window.useAll("tgs-studio-preview")[0];
      const texts = window.useAll("*", preview.shadowRoot);
      return texts.some((one) => !one.children.length && getComputedStyle(one).fontSize === "37px");
    });
  try {
    await reset();
    await origin("standard");
    await page.evaluate(() => {
      const editor = window.useEditor();
      const { draft } = editor;
      editor.edit({ ...draft, render: { ...draft.render, style: { heading_title_size: 37 } } });
    });
    await settle(page);
    // What it extends changes meanwhile, as with a new release: the edit goes over it, and stays
    // the only change.
    const met = await page.evaluate(async () => {
      const editor = window.useEditor();
      const { snapshot } = editor;
      const newer = (entry) => ({
        ...entry,
        definition: {
          ...entry.definition,
          render: { ...entry.definition.render, line: true },
        },
      });
      const { heading, std_heading } = snapshot.tangrams;
      editor.snapshot = {
        ...snapshot,
        tangrams: {
          ...snapshot.tangrams,
          heading: newer(heading),
          std_heading: newer(std_heading),
        },
      };
      await editor.updateComplete;
      const { line, style } = editor.draft.render;
      const kept = JSON.stringify([line, style, editor.changes.length]);
      editor.snapshot = snapshot;
      await editor.updateComplete;
      return kept;
    });
    say(
      met === '[true,{"heading_title_size":37},1]',
      `saving: an unsaved change meets a new release: ${met}`,
    );
    await page.reload();
    await page.waitForFunction(editorReady);
    await settle(page, 1200);
    const rows = await page.locator(".change").allInnerTexts();
    say(rows.length === 1, `saving: a changed standard one lists its change: ${rows}`);
    await save();
    say(await origin("studio"), "saving: a changed standard one is stored");
    const sent = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const { connection } = document.querySelector("home-assistant").hass;
          connection.subscribeMessage((message) => resolve(message.tangrams?.heading), {
            type: "tangram_studio/subscribe",
          });
        }),
    );
    say(
      same(sent?.definition, {
        tangram: "heading",
        extends: "std_heading",
        render: { style: { heading_title_size: 37 } },
      }),
      `saving: only what differs from the standard one is stored: ${JSON.stringify(sent?.definition)}`,
    );
    // A copy that extends it.
    await choose(page, "More actions", "Duplicate").catch(() => press(page, "Duplicate"));
    await page.keyboard.press("Control+A");
    await page.keyboard.type("zz_use_heading", { delay: 20 });
    await page.keyboard.press("Enter");
    const copied = await becomes(
      page,
      () =>
        window.useAll("tangram-studio-app")[0].snapshot.tangrams.zz_use_heading?.definition
          .extends === "heading" && window.useEditor()?.draft?.tangram === "zz_use_heading",
    );
    say(copied, "saving: a copy of a standard one extends it");
    await settle(page, 1200);
    say(await sizeOf(), "saving: a copy has the change of what it extends");

    await page.goto(`${BASE}/tangram-studio/room`);
    await page.waitForFunction(editorReady);
    await settle(page, 2000);
    say(await sizeOf(), "saving: a changed standard one is changed in the room that holds it");

    await page.goto(`${BASE}/tangram-studio/heading`);
    await page.waitForFunction(editorReady);
    await settle(page, 1200);
    await page.locator(".change ha-icon-button, .change button:not(.item)").first().click();
    await settle(page);
    await save();
    const back = await becomes(page, () => {
      const editor = window.useEditor();
      return editor.base.origin === "studio" && !editor.dirty && !editor.changes.length;
    });
    say(back, "saving: with its change put back it is the library's again, and still yours");
  } finally {
    await reset();
    await clear(page);
  }
  await page.close();
};

/**
 * The library is picked from, and yours are what was picked: one is added, renamed and deleted, and
 * the library's is there as before. With none of yours the library is listed.
 */
const picked = async () => {
  const id = "valve";
  const page = await open("/tangram-studio");
  const names = ["valve", "zz_use_valve"];
  const kept = () =>
    page.evaluate(
      (names) =>
        names.map((name) => {
          const [app] = window.useAll("tangram-studio-app");
          return app.snapshot.tangrams[name];
        }),
      names,
    );
  const reset = async () => {
    for (const [index, entry] of (await kept()).entries())
      if (entry?.origin === "studio")
        await call(page, {
          type: "tangram_studio/delete",
          tangram: names[index],
          revision: entry.revision,
        });
  };
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).filter({ visible: true });
  const tile = (name) => page.locator(`tgs-list-page button.name[data-id="${name}"]`);
  const counts = () =>
    page.locator("tgs-list-page .rail button", { hasText: "All of" }).allInnerTexts();
  try {
    await settle(page, 1500);
    if ((await kept())[0].origin !== "standard")
      return say(false, "saving: valve was added already, so adding it was not tried");
    await page.getByRole("button", { name: /^All of the library/ }).click();
    await tile(`std_${id}`).click();
    const before = await counts();
    // It is changed as it stands, and is yours once that is saved.
    await page.locator("tgs-list-page ha-button.edit", { hasText: /^\s*Edit\s*$/ }).click();
    await page.waitForFunction(editorReady);
    say(
      (await kept())[0].origin === "standard",
      "saving: one of the library opens, and none is kept",
    );
    await page.evaluate(() => {
      const editor = window.useEditor();
      editor.edit({ ...editor.draft, description: "Mine" });
    });
    await settle(page);
    await button("Save").click();
    await becomes(
      page,
      () => window.useAll("tangram-studio-app")[0].snapshot.tangrams.valve.origin === "studio",
    );
    await page.goto(`${BASE}/tangram-studio`);
    await page.waitForFunction(listed);
    await settle(page, 1500);
    await page.getByRole("button", { name: /^All of the library/ }).click();
    await tile(`std_${id}`).click();
    const edit = await page
      .locator("tgs-list-page ha-button.edit")
      .evaluate((button) => [
        button.textContent.trim(),
        button.href ?? button.getAttribute("href"),
      ]);
    say(
      edit[0] === "Edit" && edit[1].endsWith(`/tangram-studio/${id}`),
      `saving: Edit on one of the library opens yours, once there is one: ${edit}`,
    );
    const after = await counts();
    const many = (texts) => texts.map((text) => Number(text.match(/\d+/)[0]));
    const [[yours, library], [now, still]] = [many(before), many(after)];
    say(
      now >= yours && now <= yours + 1 && still === library,
      `saving: the library stays whole: ${before} ${after}`,
    );
    // So does the one that a new tangram is begun from.
    const shelves = await page.evaluate(async () => {
      const [list] = window.useAll("tgs-list-page");
      const made = document.createElement("tgs-new-page");
      if (!customElements.get("tgs-new-page")) return undefined;
      Object.assign(made, { hass: list.hass, snapshot: list.snapshot, roots: list.roots });
      document.body.append(made);
      await made.updateComplete;
      const names = made.sides("card").library.flatMap(({ of }) => of.map(({ id }) => id));
      made.remove();
      return names;
    });
    say(
      shelves?.length === library && shelves.includes(`std_${id}`),
      `saving: a new one can begin from any of the library: ${shelves?.length} of ${library}`,
    );
    await page.getByRole("button", { name: /^All of yours/ }).click();
    await tile(id).click();
    await choose(page, "More for valve", "Rename");
    await page.keyboard.press("Control+A");
    await page.keyboard.type("zz_use_valve", { delay: 20 });
    await page.keyboard.press("Enter");
    const renamed = await becomes(
      page,
      () => window.useEditor()?.draft?.tangram === "zz_use_valve",
    );
    say(renamed, "saving: one that was added takes another name");
    await settle(page, 900);
    await choose(page, "More actions", "Delete");
    await button("Delete").last().click();
    const gone = await becomes(page, () => {
      const [app] = window.useAll("tangram-studio-app");
      return !app.snapshot.tangrams.zz_use_valve && app.snapshot.tangrams.std_valve;
    });
    say(gone, "saving: one deleted leaves the library as it was");
    const empty = await page.goto(`${BASE}/tangram-studio`).then(async () => {
      await page.waitForFunction(() => window.useAll("tgs-list-page")[0]?.roots);
      return page.evaluate(async () => {
        const [list] = window.useAll("tgs-list-page");
        const { tangrams } = list.snapshot;
        const shipped = Object.entries(tangrams).filter(([, { origin }]) =>
          ["shipped", "standard"].includes(origin),
        );
        list.roots = [];
        list.snapshot = { ...list.snapshot, tangrams: Object.fromEntries(shipped) };
        list.side = "yours";
        await list.updateComplete;
        await list.updateComplete;
        const shown = list.side;
        list.side = list.picked = undefined;
        await list.updateComplete;
        return [shown, list.side];
      });
    });
    say(
      same(empty, ["library", "library"]),
      `saving: with none of yours the library is shown: ${empty}`,
    );
  } finally {
    await reset();
    await page.close();
  }
};

/**
 * What is missing or replaced is told: a theme in use that is gone, the standard tangram
 * that takes a deleted one's place; and `contrast` text is read on any card background.
 */
const told = async () => {
  const page = await open("/tangram-studio/_themes");
  await settle(page, 1500);
  const gone = await page.evaluate(async () => {
    const themes = window.useAll("tgs-themes-page")[0];
    themes.snapshot = { ...themes.snapshot, missing_themes: ["zz_gone"] };
    await themes.updateComplete;
    return window.useAll("ha-alert").some((one) => one.textContent.includes("zz_gone"));
  });
  say(gone, "saving: a theme in use that is gone is told");
  const colours = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const last = "2026-12-01T00:00:00Z";
    const on = { state: "on", attributes: {}, last_changed: last, last_updated: last };
    const states = { ...hass.states, "switch.zz": { ...on, entity_id: "switch.zz" } };
    const made = [];
    for (const background of ["linear-gradient(red, blue)", "#111", "#fff"]) {
      const box = document.createElement("div");
      box.style.cssText = `--tangram-tint-opacity: 20%; --tangram-background: ${background}`;
      const card = document.createElement("tgs-button");
      const config = { type: "button", entity: "switch.zz", name: "Contrast" };
      Object.assign(card, {
        hass: { ...hass, states },
        config: { ...config, tint: true, contrast: "always" },
      });
      box.append(card);
      document.body.append(box);
      await new Promise((resolve) => setTimeout(resolve, 500));
      const text = window
        .useAll("*", card.shadowRoot)
        .find((one) => !one.children.length && one.textContent.trim() === "Contrast");
      made.push(text && getComputedStyle(text).color);
      box.remove();
    }
    return made;
  });
  const [dark, light] = ["color(srgb 0 0 0 / 0.87)", "color(srgb 1 1 1)"];
  say(same(colours, [dark, light, dark]), `saving: contrast text by its background: ${colours}`);

  const id = "heading";
  const entry = () =>
    page.evaluate((id) => window.useAll("tangram-studio-app")[0].snapshot.tangrams[id], id);
  if ((await entry()).origin !== "standard") {
    say(false, "saving: heading was changed already, so its deletion was not tried");
  } else {
    try {
      const definition = { tangram: id, render: { type: "button", name: "Mine" } };
      await call(page, { type: "tangram_studio/save", definition });
      await page.goto(`${BASE}/tangram-studio/${id}`);
      await page.waitForFunction(editorReady);
      await settle(page, 1200);
      await choose(page, "More actions", "Delete");
      const standard = await becomes(page, () => window.useEditor().asking?.standard === true);
      say(standard, "saving: deleting one says that the standard one takes its place");
    } finally {
      const { origin, revision } = await entry();
      if (origin === "studio")
        await call(page, { type: "tangram_studio/delete", tangram: id, revision });
    }
  }
  await page.close();
};

/** Another card in the list's or a preview's place is drawn whole: nothing the last one hid stays. */
const reused = async () => {
  const page = await open("/tangram-studio/zz_use_lamp", editorReady);
  const lines = await page.evaluate(async () => {
    const preview = window.useAll("tgs-studio-preview")[0];
    const frame = document.createElement("tgs-frame");
    frame.hass = document.querySelector("home-assistant").hass;
    preview.shadowRoot.append(frame);
    const row = { type: "row", name: "a", value: false };
    const stack = (...parts) => ({ type: "stack", parts });
    const heights = [];
    for (const config of [stack(row, { type: "divider" }), stack(row, row)]) {
      frame.config = config;
      await new Promise((resolve) => setTimeout(resolve, 400));
      heights.push(
        window.useAll("tgs-stack-part", frame.shadowRoot).map((part) => part.offsetHeight > 0),
      );
    }
    return heights;
  });
  say(
    same(lines[1], [true, true]),
    `saving: a row in the place of a divider is shown: ${JSON.stringify(lines)}`,
  );
  const [shown] = await page.evaluate(async () => {
    // The card picker does not tell a card that it is only looked at.
    const picker = document.createElement("hui-card-picker");
    const root = picker.shadowRoot ?? picker.attachShadow({ mode: "open" });
    document.body.append(picker);
    const card = document.createElement("tangram-button");
    card.setConfig({
      type: "custom:tangram-button",
      name: "a",
      visibility: [{ condition: "state", entity: "sun.sun", state: "none" }],
    });
    card.hass = document.querySelector("home-assistant").hass;
    root.append(card);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const drawn = card.offsetHeight > 0;
    picker.remove();
    return [drawn];
  });
  say(shown, "saving: a card its visibility hides is still seen in the card picker");
  const tall = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const box = document.createElement("div");
    box.style.cssText = "position: fixed; inset: 0; width: 240px; height: 300px; z-index: 9";
    const make = async (parent) => {
      const card = document.createElement("tangram-button");
      const config = { type: "custom:tangram-button", entity: "sun.sun", name: "a" };
      card.setConfig(config);
      card.hass = hass;
      parent.append(card);
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return card;
    };
    document.body.append(box);
    const picker = document.createElement("hui-card-picker");
    const root = picker.shadowRoot ?? picker.attachShadow({ mode: "open" });
    picker.style.cssText = "display: block; height: 100%";
    box.append(picker);
    const wrap = document.createElement("div");
    wrap.style.height = "300px";
    root.append(wrap);
    const looked = (await make(wrap)).offsetHeight;
    picker.remove();
    const card = await make(box);
    const [inner] = window.useAll(".card", card.shadowRoot);
    const at = (name) => inner.querySelector(name).getBoundingClientRect();
    const given = [card.offsetHeight, at(".icon").bottom < 80, at(".text").top > 220];
    box.remove();
    return [looked, ...given];
  });
  say(
    same(tall, [56, 300, true, true]),
    `saving: as tall as it is in the card picker, and a tall place is used: ${tall}`,
  );
  await page.close();
};

/** A drawing is one row of the parts until it is opened, and a door in a preview takes its time. */
const drawings = async () => {
  const page = await open("/tangram-studio/std_sky", editorReady);
  await settle(page, 1000);
  const rows = page.locator('nav[aria-label="Parts"] button.item');
  const fold = page
    .locator('nav[aria-label="Parts"]')
    .getByRole("button", { name: "Parts of Night" });
  const before = await rows.count();
  await fold.click();
  await settle(page);
  const opened = await rows.count();
  await rows
    .nth((await rows.allInnerTexts()).findIndex((text) => text.includes("Night")) + 1)
    .click();
  await settle(page);
  await fold.click();
  await settle(page);
  const marked = await page
    .locator('nav[aria-label="Parts"] button.item[aria-current="true"]')
    .innerText();
  const closed = await rows.count();
  say(
    opened === before + 4 && closed === before && marked.includes("Night"),
    `saving: a drawing's shapes are folded: ${[before, opened, closed]}, then marked ${marked}`,
  );

  await page.goto(`${BASE}/tangram-studio/std_garage`);
  await page.waitForFunction(editorReady);
  await settle(page, 1000);
  await page.evaluate(async () => {
    const editor = window.useEditor();
    editor.testing = true;
    await editor.updateComplete;
    window.useStates = [];
    const read = () => {
      const preview = window.useAll("tgs-studio-preview")[0];
      const { state, attributes } = preview.shownHass.states["cover.demo_garage"];
      const now = `${state} ${attributes.current_position}`;
      if (window.useStates.at(-1) !== now) window.useStates.push(now);
    };
    window.useTimer = setInterval(read, 100);
    return editor.tangram;
  });
  const press = () =>
    page.evaluate(() => {
      const preview = window.useAll("tgs-studio-preview")[0];
      const button = window.useAll("tgs-sub-button", preview.shadowRoot)[0];
      window.useAll("button", button.shadowRoot)[0].click();
    });
  await press();
  await page.waitForTimeout(2100);
  // It goes on between two steps, a second apart: in this time a door that jumped would be seen at
  // three heights at most. A busy computer may draw nothing new between two looks.
  const heights = await page.evaluate(async () => {
    const preview = window.useAll("tgs-studio-preview")[0];
    const door = window
      .useAll("tgs-stack-part[shape]", preview.shadowRoot)
      .find((part) =>
        window.useAll("path", part.shadowRoot)[0]?.getAttribute("d").includes("M0 63"),
      );
    const seen = [];
    for (let at = 0; at < 8; at++) {
      seen.push(door.getBoundingClientRect().height);
      await new Promise((done) => setTimeout(done, 150));
    }
    return seen;
  });
  say(
    heights.every((height, at) => !at || height <= heights[at - 1]) && new Set(heights).size > 3,
    `saving: the door goes up without a stop: ${heights.map((one) => one.toFixed(1))}`,
  );
  await page.waitForTimeout(300);
  await press();
  await page.waitForTimeout(1500);
  const seen = await page.evaluate(() => {
    clearInterval(window.useTimer);
    return window.useStates;
  });
  say(
    // How far it came in the time depends on the computer; each step is there, and then no more.
    seen.length > 3 &&
      seen.slice(0, -1).every((one, at) => one === `opening ${at * 10}`) &&
      [`open ${seen.length * 10 - 20}`, `open ${seen.length * 10 - 10}`].includes(seen.at(-1)) &&
      seen.at(-1) !== "open 100",
    `saving: a door opens a little each second, until a press stops it: ${seen}`,
  );
  // On a phone, a tile shows its card as on a dashboard, only smaller.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/tangram-studio/_new`);
  await page.waitForFunction(() => window.useAll("tgs-new-page .fit, .fit").length > 3);
  await settle(page, 1500);
  const tiles = await page.evaluate(() =>
    window
      .useAll("tgs-tangram-drawing")
      .map((tile) => tile.renderRoot.querySelector(".fit"))
      .filter(Boolean)
      .map((fit) => {
        const [card, stage] = [fit, fit.parentElement].map((one) => one.getBoundingClientRect());
        return [fit.offsetWidth, card.left >= stage.left && card.right <= stage.right];
      }),
  );
  say(
    tiles.length > 3 && tiles.every(([width, within]) => width >= 240 && within),
    `saving: a card on a phone's tile has room for what it says: ${JSON.stringify(tiles.slice(0, 4))}`,
  );
  await page.close();
};

/** What went wrong, and what a click or a wait was for. */
const brief = (error) =>
  String(error.message)
    .split("\n")
    .filter((line, at) => !at || /waiting for|intercepts|not (stable|visible|enabled)/.test(line))
    .slice(0, 4)
    .map((line) => line.trim())
    .join(" ")
    .slice(0, 500);

const saving = async () => {
  const page = await open("/tangram-studio", listed);
  // Measured on the default look, whichever theme this instance is given; that one is put back.
  const given = (await snapshot(page, "theme")) ?? null;
  try {
    await clear(page);
    await call(page, { type: "tangram_studio/global_theme", theme: null });
    await becomes(page, () => !window.useAll("tangram-studio-app")[0].snapshot.theme);
    for (const definition of [LAMP, ARRANGED, SPREAD, ROOM])
      await call(page, { type: "tangram_studio/save", definition });
    await becomes(page, () => window.useAll("tangram-studio-app")[0].snapshot.tangrams.zz_use_room);
    const radius = String(
      (await snapshot(page, "themes")).midnight.definition.values["border-radius"],
    );
    // These change or read the theme in use, so one after the other.
    const inUse = async (radius) => {
      await themes(radius);
      await addOns();
      await forPeople();
      await everywhere();
    };
    // The longest first, so that nothing is left to wait for at the end.
    const parts = {
      flow,
      notSaved,
      levels,
      childLock,
      pieces,
      drawings,
      myCards,
      thereAndBack,
      inUse,
      variants,
      sections,
      lookMenu,
      partStyle,
      lookDrawn,
      popupLeaves,
      touched,
      catalog,
      holders,
      building,
      buildingSpread,
      chosenTangram,
      outlineScrolls,
      cardSize,
      rowWidths,
      ruleRow,
      linksInLine,
      pastes,
      iconGradient,
      repeats,
      finds,
      inFields,
      buildingCards,
      buildingCanvas,
      imports,
      fromCards,
      reused,
    };
    await some(
      Number(process.env.USE_PARTS ?? 5),
      // USE_ONLY=lookMenu,lookDrawn runs those parts of it alone, while working on them.
      Object.entries(parts)
        .filter(([name]) => !process.env.USE_ONLY || process.env.USE_ONLY.split(",").includes(name))
        .map(
          ([name, run]) =>
            () =>
              run(radius).catch((error) => say(false, `saving, ${name}: ${brief(error)}`)),
        ),
    );
  } finally {
    await clear(page);
    await call(page, { type: "tangram_studio/global_theme", theme: given });
    await page.close();
  }
};

/**
 * Home Assistant's app comes later than our module, as it may in 2026.10, which loads them side by
 * side: nothing of ours is defined before it, so every preview is still drawn.
 */
const lateApp = async () => {
  const late = await browser.newContext({ serviceWorkers: "block" });
  await late.addInitScript((tokens) => {
    localStorage.hassTokens = JSON.stringify(tokens);
  }, tokens);
  let held = 0;
  await late.route(/\/frontend_latest\/app\.[^/]*\.js/, async (route) => {
    held++;
    await settle(page, 1500);
    await route.continue();
  });
  const page = await late.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(`${error.message.slice(0, 200)} ${where(error)}`));
  await page.goto(`${BASE}/tangram-studio/_new`);
  const drawn = () => {
    const all = (root, found = []) => {
      for (const element of root.querySelectorAll("*")) {
        if (element.localName === "tgs-studio-preview") found.push(element);
        if (element.shadowRoot) all(element.shadowRoot, found);
      }
      return found;
    };
    const previews = all(document);
    return (
      previews.length > 0 &&
      previews.every(
        (one) => one.shadowRoot?.querySelector("tgs-frame")?.shadowRoot?.childElementCount,
      )
    );
  };
  const ok = await page
    .waitForFunction(drawn, null, { timeout: 30000 })
    .then(() => true)
    .catch(() => false);
  say(
    held > 0 && ok && !errors.length,
    `loading: Home Assistant's app comes last, and the previews are drawn (held ${held}): ${errors[0] ?? ""}`,
  );
  await late.close();
};

/** An entity cleared under Inputs stays so when something else changes: `room` is in use. */
const clearing = async () => {
  const page = await open("/tangram-studio/whole_room", editorReady);
  await settle(page, 1500);
  await page.evaluate(() => window.useEditor().showVariant(undefined));
  await settle(page);
  const climate = () => page.evaluate(() => window.useEditor().shown.instance.params.climate);
  const before = await climate();
  // Its options start with its inputs, as a form.
  await page.locator('nav[aria-label="Parts"] .item').first().click();
  await settle(page);
  const at = await page.evaluate(() => {
    const picker = window.useAll("ha-entity-picker").find((p) => /^climate\./.test(p.value ?? ""));
    const button = picker && window.useAll(".clear", picker.shadowRoot)[0];
    button?.scrollIntoView({ block: "center" });
    const box = button?.getBoundingClientRect();
    return box && [box.x + box.width / 2, box.y + box.height / 2];
  });
  if (at) await page.mouse.click(...at);
  await settle(page);
  const cleared = await climate();
  await into(page, "Name", "Other", ASIDE);
  await settle(page);
  const [after, name] = [
    await climate(),
    await page.evaluate(() => window.useEditor().shown.instance.params.name),
  ];
  say(
    before && at && !cleared && !after && name === "Other",
    `typing, Inputs: ${before} is cleared and stays so: ${cleared}, then ${after} (${name})`,
  );
  await page.close();
};

/** Every switch under Inputs changes the card when it goes on, and back when it goes off. */
const switching = async () => {
  const page = await open("/tangram-studio/badge_bar", editorReady);
  await settle(page, 1500);
  await page.evaluate(() => window.useEditor().showVariant(undefined));
  await settle(page);
  await page.evaluate(() => {
    window.useSwitches = () =>
      window
        .useAll("tgs-params-editor")
        .flatMap((one) => window.useAll("ha-switch", one.shadowRoot));
  });
  const drawn = () =>
    page.evaluate(() => {
      const list = window.useAll("tgs-badges")[0]?.shadowRoot;
      const bar = list?.querySelector(".bar");
      const badges = list?.querySelectorAll("tgs-badge").length;
      return `${bar?.className.trim() ?? "no bar"}, ${badges} badges`;
    });
  await page.locator('nav[aria-label="Parts"] .item').first().click();
  await settle(page);
  const count = await page.evaluate(() => window.useSwitches().length);
  say(count === 3, `typing, switches: ${count} of 3 shown`);
  for (let index = 0; index < count; index++) {
    const seen = [await drawn()];
    for (let press = 0; press < 2; press++) {
      const at = await page.evaluate((index) => {
        const button = window.useSwitches()[index];
        button.scrollIntoView({ block: "center" });
        const box = button.getBoundingClientRect();
        return [box.x + box.width / 2, box.y + box.height / 2];
      }, index);
      await page.mouse.click(...at);
      await settle(page);
      seen.push(await drawn());
    }
    say(
      seen[0] !== seen[1] && seen[0] === seen[2],
      `typing, switch ${index + 1}: ${seen.join(" / ")}`,
    );
  }
  await page.close();
};

/** Slider stops: a tap picks one, a drag goes from one to the next, a double tap frees the slider. */
const stops = async () => {
  const page = await open("/tangram-studio");
  await page.evaluate(() => {
    const app = document.querySelector("home-assistant");
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:100px;left:100px;width:400px;z-index:9999";
    app.shadowRoot.append(box);
    window.useCalls = [];
    window.useGo = (config, type) => {
      box.replaceChildren();
      window.useCalls.length = 0;
      const entity = "light.zz_use";
      const card = document.createElement(type ? `tangram-${type}` : "tangram-stack");
      card.setConfig(
        type
          ? { type: `custom:tangram-${type}`, entity, ...config }
          : { type: "custom:tangram-stack", parts: [{ type: "slider", entity, ...config }] },
      );
      const made = {
        entity_id: "light.zz_use",
        state: "on",
        attributes: {
          brightness: 64,
          color_mode: "hs",
          hs_color: [0, 100],
          supported_color_modes: ["hs"],
        },
        context: { id: "" },
        last_changed: "2026-01-01T00:00:00Z",
        last_updated: "2026-01-01T00:00:00Z",
      };
      card.hass = {
        ...app.hass,
        states: { ...app.hass.states, "light.zz_use": made },
        callService: async (_domain, _service, data) => void window.useCalls.push(data),
      };
      card.addEventListener("hass-action", (event) => {
        event.stopPropagation();
        window.useCalls.push(event.detail.action);
      });
      box.append(card);
    };
    window.useTrack = () => {
      const visit = (root) => {
        for (const one of root.querySelectorAll("*")) {
          const found =
            one.localName === "tgs-slider" ? one : one.shadowRoot && visit(one.shadowRoot);
          if (found) return found;
        }
      };
      return visit(box);
    };
  });
  const four = [1, 25, 60, 100];
  const go = async (config, type) => {
    await page.evaluate(([config, type]) => window.useGo(config, type), [config, type]);
    await settle(page, 300);
    const box = await page.evaluate(() => {
      const { x, y, width, height } = window.useTrack().getBoundingClientRect();
      return { x, y, width, height };
    });
    return (part) => [box.x + box.width * part, box.y + box.height / 2];
  };
  const drag = async (from, to) => {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 6 });
    await page.mouse.up();
  };
  const twice = async (at) => {
    await page.mouse.click(...at);
    await page.mouse.click(...at);
  };
  const calls = async (ms = 400) => {
    await settle(page, ms);
    return page.evaluate(() =>
      window.useCalls.splice(0).map((one) => one.brightness_pct ?? one.hs_color ?? one),
    );
  };
  /** As `calls`, where there is something to wait for: a busy computer may take longer. */
  const set = async () => {
    await becomes(page, () => window.useCalls.length > 0);
    return calls(100);
  };
  const expect = (what, got, wanted) =>
    say(
      JSON.stringify(got) === JSON.stringify(wanted),
      `stops, ${what}: ${JSON.stringify(got)} for ${JSON.stringify(wanted)}`,
    );

  let at = await go({ stops: four });
  await page.mouse.click(...at(0.7));
  expect("a tap waits for a second", await calls(100), []);
  expect("then picks the stop under it", await set(), [60]);
  await drag(at(0.3), at(0.95));
  expect("a drag ends on a stop", await set(), [100]);
  await twice(at(0.7));
  expect("a double tap sets nothing", await calls(), []);
  await drag(at(0.1), at(0.43));
  expect("and frees the slider", await set(), [43]);
  // Five seconds, or a little longer on a busy computer.
  const slider = (is) => window.useAll("tgs-slider").some((one) => one.freed) === is;
  say(await page.evaluate(slider, true), "stops, the slider is free after a double tap");
  await page.waitForFunction(slider, false, { timeout: 12000 }).catch(() => {});
  await page.mouse.click(...at(0.43));
  expect("for a moment only", await calls(), []);
  await page.mouse.click(...at(0.1));
  expect("before its stops are back", await set(), [1]);

  at = await go({ stops: four, free: false });
  await page.mouse.click(...at(0.7));
  expect("free: false does not wait", await calls(100), [60]);

  await go({ stops: four });
  await page.evaluate(() => window.useTrack().shadowRoot.querySelector(".track").focus());
  await page.keyboard.press("ArrowRight");
  expect("the keyboard goes to the next", await set(), [60]);
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  expect("and Enter frees it", await set(), [26]);

  at = await go({ control: "color", stops: ["red", "white", "#3366ff"] });
  await page.mouse.click(...at(0.9));
  expect("a colour is set", await set(), [[225, 80]]);

  const button = { slider: { stops: four }, tap_action: { action: "toggle" } };
  at = await go(button, "button");
  await page.mouse.click(...at(0.9));
  expect("a tap on a button is still its own", await set(), ["tap"]);
  await drag(at(0.3), at(0.65));
  expect("where a swipe picks", await set(), [60]);
  // The page stands still between the press and the move, longer than a hold takes, and than a busy
  // computer takes to send the move.
  const [from, to] = [at(0.3), at(0.95)];
  await page.mouse.move(...from);
  await page.evaluate(() =>
    window.addEventListener(
      "pointerdown",
      () =>
        setTimeout(() => {
          const end = performance.now() + 2000;
          while (performance.now() < end);
        }),
      { once: true },
    ),
  );
  await Promise.all([page.mouse.down(), page.mouse.move(...to, { steps: 6 })]);
  await page.mouse.up();
  expect("a swipe that the page hears of late is no hold", await set(), [100]);
  await twice(at(0.9));
  expect("and a double tap frees", await calls(), []);
  await drag(at(0.3), at(0.43));
  expect("it too", await set(), [43]);
  at = await go({ ...button, double_tap_action: { action: "more-info" } }, "button");
  await twice(at(0.9));
  expect("unless that has an action", await set(), ["double_tap"]);
  await page.close();
};

/** A list to pick from is whole when it can be, and never covers what opened it. */
const menus = async () => {
  const page = await open("/tangram-studio");
  for (const [items, top, height, scrolls, side] of [
    [9, 20, 900, false, "below"],
    [9, 800, 900, false, "above"],
    [12, 20, 900, true, "below"],
    [9, 200, 500, true, "below"],
    [9, 260, 500, true, "above"],
  ]) {
    await page.setViewportSize({ width: 800, height });
    const at = await page.evaluate(
      async ([items, top]) => {
        const { hass } = document.querySelector("home-assistant");
        const entity = "input_select.zz_use";
        const options = Array.from({ length: items }, (_, i) => `Room ${i + 1}`);
        const made = {
          entity_id: entity,
          state: options[3],
          attributes: { options, friendly_name: "Rooms" },
          context: { id: "" },
          last_changed: new Date().toISOString(),
          last_updated: new Date().toISOString(),
        };
        window.useMenuBox?.remove();
        const box = (window.useMenuBox = document.createElement("div"));
        box.style.cssText = `position:fixed;top:${top}px;left:100px;width:400px;z-index:9999`;
        const card = document.createElement("tangram-button");
        card.setConfig({ type: "custom:tangram-button", entity, menu: {} });
        card.hass = { ...hass, states: { ...hass.states, [entity]: made } };
        box.append(card);
        document.body.append(box);
        await new Promise((resolve) => setTimeout(resolve, 500));
        const { x, y, width, height } = card.getBoundingClientRect();
        return [x + width / 2, y + height / 2];
      },
      [items, top],
    );
    await page.mouse.click(...at);
    await settle(page);
    const got = await page.evaluate(() => {
      const [list] = window.useAll("[popover]:popover-open", window.useMenuBox);
      if (!list) return undefined;
      const [a, b] = [list, window.useMenuBox].map((element) => element.getBoundingClientRect());
      return {
        height: a.height,
        scrolls: list.scrollHeight > list.clientHeight,
        side: a.top >= b.bottom ? "below" : a.bottom <= b.top ? "above" : "over it",
        whole: a.top >= 0 && a.bottom <= window.innerHeight,
      };
    });
    say(
      got && got.scrolls === scrolls && got.side === side && got.whole && got.height <= 440,
      `taps: a list of ${items}, opened at ${top} of ${height}: ${JSON.stringify(got)}`,
    );
  }
  await page.close();
};

/**
 * Without a pointer: a click with no press before it, as a screen reader sends, is one tap; a list
 * takes letters and closes with Tab; and an item moved in an editor's list keeps the focus.
 */
const byKeys = async () => {
  const page = await open("/tangram-studio");
  await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const entity = "input_select.zz_use";
    const attributes = {
      options: ["Kitchen", "Bedroom", "Bathroom", "Study"],
      friendly_name: "Rooms",
    };
    const made = {
      entity_id: entity,
      state: "Kitchen",
      attributes,
      context: { id: "" },
      last_changed: new Date().toISOString(),
      last_updated: new Date().toISOString(),
    };
    const box = (window.useMenuBox = document.createElement("div"));
    box.style.cssText = "position:fixed;top:20px;left:100px;width:400px;z-index:9999";
    const card = document.createElement("tangram-button");
    card.setConfig({ type: "custom:tangram-button", entity, menu: {} });
    card.hass = { ...hass, states: { ...hass.states, [entity]: made } };
    box.append(card);
    document.body.append(box);
    await new Promise((resolve) => setTimeout(resolve, 500));
    window.useAll(".surface", box)[0].click();
  });
  await settle(page);
  const isOpen = () =>
    page.evaluate(() => window.useAll("[popover]:popover-open", window.useMenuBox).length);
  const focused = () =>
    page.evaluate(() => {
      let at = document.activeElement;
      while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
      return at?.textContent.trim();
    });
  say((await isOpen()) === 1, "taps: a click with no press before it opens the menu");
  for (const [key, wanted] of [
    ["b", "Bedroom"],
    ["b", "Bathroom"],
    ["End", "Study"],
  ]) {
    await page.keyboard.press(key);
    const got = await focused();
    say(got === wanted, `taps: ${key} in a menu goes to ${wanted}: ${got}`);
  }
  await page.keyboard.press("Tab");
  await settle(page, 200);
  say((await isOpen()) === 0, "taps: Tab closes the menu");

  // A finger that slips 13px is still a tap for the browser: every one opens or closes the menu.
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const slip = async (x, y) => {
    const touch = (type, touchPoints) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    // Sent together: on a slow computer, a wait between them makes it a hold.
    await Promise.all([
      touch("touchStart", [{ x, y }]),
      touch("touchMove", [{ x, y: y + 13 }]),
      touch("touchEnd", []),
    ]);
    await settle(page, 100);
  };
  const seen = [];
  // One right after the other, the first right after the menu was closed.
  for (let i = 0; i < 6; i++) {
    await slip(250, 35);
    seen.push(await isOpen());
  }
  say(same(seen, [1, 0, 1, 0, 1, 0]), `taps: every quick, slipping tap turns a menu: ${seen}`);
  await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const entity = "light.zz_use";
    const light = {
      ...hass.states["input_select.region"],
      entity_id: entity,
      state: "on",
      attributes: { brightness: 128, supported_color_modes: ["brightness"] },
    };
    const card = document.createElement("tangram-button");
    card.setConfig({ type: "custom:tangram-button", entity, slider: {} });
    card.hass = { ...hass, states: { ...hass.states, [entity]: light } };
    window.useMenuBox.replaceChildren(card);
    await new Promise((resolve) => setTimeout(resolve, 500));
    window.usePresses = [];
    window
      .useAll("tgs-slider", window.useMenuBox)[0]
      .addEventListener("tgs-press", (event) => window.usePresses.push(event.detail));
  });
  await slip(300, 35);
  const presses = await page.evaluate(() => window.usePresses);
  say(same(presses, ["tap"]), `taps: a finger that slips on a slider taps: ${presses}`);
  await page.evaluate(() =>
    document
      .querySelector("home-assistant")
      .shadowRoot.querySelectorAll("ha-more-info-dialog")
      .forEach((dialog) => dialog.closeDialog?.()),
  );
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });

  const at = await page.evaluate(async () => {
    window.useMenuBox.remove();
    // Loads the editors.
    await customElements.get("tangram-button").getConfigElement();
    const list = document.createElement("tgs-parts-editor");
    list.hass = document.querySelector("home-assistant").hass;
    list.path = [];
    list.accepts = ["button"];
    list.value = ["One", "Two", "Three"].map((name) => ({ type: "button", name }));
    list.addEventListener("value-changed", (event) => (list.value = event.detail.value));
    document.body.append(list);
    window.useList = list;
    await new Promise((resolve) => setTimeout(resolve, 500));
    return window.useAll('ha-icon-button[title="Actions"]', list.shadowRoot).length;
  });
  say(at === 3, `taps: a list of three has its menus: ${at}`);
  const where = () =>
    page.evaluate(() => {
      const button = window.useList.shadowRoot.activeElement;
      const card = button?.closest(".card");
      return [
        window.useList.value.map(({ name }) => name).join(" "),
        card?.querySelector(".words > span").textContent.trim(),
        button?.title,
        window.useList.shadowRoot.querySelector('[role="status"]')?.textContent,
      ].join(", ");
    });
  await page.evaluate(() =>
    window.useAll('ha-icon-button[title="Actions"]', window.useList.shadowRoot)[0].focus(),
  );
  // By keyboard, in the menu of the item that has the focus: the same item, wherever it goes.
  for (const [way, wanted] of [
    ["Move down", "Two One Three, One, Actions, Moved to 2 of 3"],
    ["Move down", "Two Three One, One, Actions, Moved to 3 of 3"],
    ["Move up", "Two One Three, One, Actions, Moved to 2 of 3"],
  ]) {
    const item = page
      .locator("tgs-parts-editor ha-dropdown-item", { hasText: way })
      .filter({ visible: true });
    // The menu of the move before closes first: a slow machine still shows it for a while.
    for (let tries = 0; tries < 30 && (await item.count()); tries++) await settle(page, 200);
    await page.keyboard.press("Enter");
    await settle(page, 400);
    await item.click();
    let got;
    for (let tries = 0; tries < 20 && got !== wanted; tries++) {
      await settle(page, 200);
      got = await where();
    }
    say(got === wanted, `taps: an item moved keeps the focus: ${got}`);
  }
  await page.close();
};

/** What the shipped tangrams do at a press or a swipe, where the wrong thing would do harm. */
const noHarm = async () => {
  const page = await open("/tangram-studio");
  const show = (tangram, params, states, width = 380) =>
    page.evaluate(
      async ([tangram, params, states, width]) => {
        const { hass } = document.querySelector("home-assistant");
        const now = new Date().toISOString();
        const made = Object.entries(states).map(([entity_id, { state, attributes = {} }]) => [
          entity_id,
          {
            entity_id,
            state,
            attributes,
            last_changed: now,
            last_updated: now,
            context: { id: "" },
          },
        ]);
        const entities = Object.entries(states).map(([entity_id, { area }]) => [
          entity_id,
          { entity_id, area_id: area },
        ]);
        window.useBox?.remove();
        window.useSent = [];
        const box = (window.useBox = document.createElement("div"));
        box.style.cssText = `position:fixed;top:20px;left:100px;width:${width}px;height:320px;z-index:9999;overflow:auto`;
        const card = document.createElement("tangram-card");
        card.setConfig({ type: "custom:tangram-card", tangram: `std_${tangram}`, params });
        card.hass = {
          ...hass,
          states: Object.fromEntries(made),
          entities: Object.fromEntries(entities),
          areas: { zz_use: { area_id: "zz_use", name: "Use" } },
          // What would go to Home Assistant, kept here.
          callService: async (domain, service, data, target) => {
            window.useSent.push({ service: `${domain}.${service}`, ...data, ...target });
          },
        };
        box.addEventListener("hass-action", (event) => {
          event.stopPropagation();
          const { config, action } = event.detail;
          window.useSent.push(config[`${action}_action`]);
        });
        const room = document.createElement("div");
        room.style.cssText = "padding: 150px 0 900px";
        room.append(card);
        box.append(room);
        document.body.append(box);
        box.scrollTop = 100;
        await new Promise((resolve) => setTimeout(resolve, 700));
      },
      [tangram, params, states, width],
    );
  const sent = () => page.evaluate(() => window.useSent);
  const press = async (name) => {
    await page.locator("tangram-card").last().getByRole("button", { name }).first().click();
    await settle(page);
    return (await sent()).at(-1);
  };
  const light = (state, area = "zz_use") => ({
    state,
    area,
    attributes: {
      brightness: 128,
      supported_color_modes: ["brightness"],
      color_mode: "brightness",
    },
  });

  await show(
    "lock",
    { entity: "lock.zz" },
    { "lock.zz": { state: "locked", attributes: { friendly_name: "Shed" } } },
  );
  const unlock = await press(/unlock/i);
  say(
    unlock?.perform_action === "lock.unlock" && unlock.confirmation?.text === "Unlock Shed?",
    `taps: a lock asks before it is unlocked: ${JSON.stringify(unlock?.confirmation)}`,
  );

  await show("run", { entity: "script.zz" }, { "script.zz": { state: "on" } });
  const script = await press(/zz/);
  say(
    script?.perform_action === "script.turn_on",
    `taps: a script that is running is not stopped: ${script?.perform_action}`,
  );

  const lights = { "light.a": light("on"), "light.b": light("on"), "light.c": light("on") };
  await show("room_card", { area: "zz_use", exclude: ["light.b"] }, lights);
  const lamp = await press(/^Lights/);
  say(
    same(lamp?.target?.entity_id, ["light.a", "light.c"]),
    `taps: a room's lamp leaves the excluded light: ${lamp?.target?.entity_id}`,
  );

  await show(
    "active",
    {},
    {
      ...lights,
      "cover.d": { state: "open" },
      "lock.e": { state: "unlocked" },
      "media_player.f": { state: "playing", attributes: { supported_features: 21437 } },
    },
  );
  const off = await press(/All off/);
  say(
    same(off?.target?.entity_id, ["light.a", "light.b", "light.c", "media_player.f"]) &&
      off.confirmation?.text === "Turn off light.a, light.b, light.c, media_player.f?",
    `taps: All off names what it turns off, and turns off what can be: ${off?.confirmation?.text}`,
  );

  const garage = {
    "cover.g": { state: "open", attributes: { device_class: "garage", friendly_name: "Garage" } },
    "binary_sensor.w": { state: "off", attributes: { device_class: "window" } },
  };
  await show("status_strip", {}, garage);
  const strip = await page.evaluate(() =>
    window
      .useAll("tgs-line", window.useBox)
      .map((one) => one.shadowRoot.textContent.replaceAll("\n", " ").trim()),
  );
  say(
    strip.some((one) => one.includes("1 open")),
    `taps: an open garage door is open: ${strip}`,
  );

  // A finger that scrolls the page over lights standing upright, at times of its own, so that a busy
  // computer cannot turn it into a hold. `late`: the page hears of it only after a while.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const swipe = async (wait, late = false) => {
    const place = await page.evaluate(() => {
      const { left, bottom, width } = window
        .useAll("tgs-button", window.useBox)[0]
        .getBoundingClientRect();
      return { x: left + width / 2, y: bottom - 12 };
    });
    const start = Date.now();
    const at = (type, y, ms) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x: place.x, y }],
        timestamp: (start + ms) / 1000,
      });
    const before = await page.evaluate(() => window.useBox.scrollTop);
    await at("touchStart", place.y, 0);
    if (late)
      await page.evaluate(() => {
        setTimeout(() => {
          const end = performance.now() + 400;
          while (performance.now() < end);
        });
      });
    await page.waitForTimeout(wait);
    for (let step = 1; step <= 10; step++) {
      await at("touchMove", place.y - step * 6, wait + step * 12);
      await page.waitForTimeout(12);
    }
    await at("touchEnd", 0, wait + 140);
    await page.waitForTimeout(500);
    return [(await page.evaluate(() => window.useBox.scrollTop)) - before, await sent()];
  };
  const row = { lights: Object.keys(lights) };
  for (const late of [false, true]) {
    await show("lights", row, lights);
    const [scrolled, set] = await swipe(0, late);
    say(
      scrolled > 20 && !set.length,
      `taps: scrolling over lights dims none${late ? ", heard of late" : ""}: ${scrolled} px, ${JSON.stringify(set)}`,
    );
  }
  await show("lights", row, lights);
  const [moved, dimmed] = await swipe(350);
  say(
    !moved && dimmed[0]?.service === "light.turn_on",
    `taps: held first, a light is dimmed: ${moved} px, ${JSON.stringify(dimmed)}`,
  );

  await show("rooms", {}, lights, 170);
  const wide = await page.evaluate(() =>
    window.useAll("tgs-button", window.useBox).map((one) => Math.round(one.offsetWidth)),
  );
  say(wide.length > 0 && wide.every((one) => one > 150), `taps: rooms in 170 px: ${wide}`);
  await page.close();
};

/** With `ask_code`, a lock that takes a code is asked for it, and only then; the code goes along. */
const lockCodes = async () => {
  const page = await open("/tangram-studio");
  const show = (config, attributes) =>
    page.evaluate(
      async ([config, attributes]) => {
        const { hass } = document.querySelector("home-assistant");
        const now = new Date().toISOString();
        const made = { entity_id: "lock.zz_use", state: "locked", attributes, context: { id: "" } };
        Object.assign(made, { last_changed: now, last_updated: now });
        window.useLockBox?.remove();
        window.useLocked = [];
        const box = (window.useLockBox = document.createElement("div"));
        box.style.cssText = "position:fixed;top:20px;left:100px;width:400px;z-index:9999";
        const card = document.createElement("tangram-button");
        card.setConfig({ type: "custom:tangram-button", entity: "lock.zz_use", ...config });
        card.hass = { ...hass, states: { ...hass.states, "lock.zz_use": made } };
        // What would go to Home Assistant, kept here.
        box.addEventListener("hass-action", (event) => {
          event.stopPropagation();
          const { config, action } = event.detail;
          window.useLocked.push(config[`${action}_action`]);
        });
        box.append(card);
        document.body.append(box);
        await new Promise((resolve) => setTimeout(resolve, 500));
      },
      [config, attributes],
    );
  const sent = () => page.evaluate(() => window.useLocked);
  const asking = () => page.evaluate(() => window.useAll("dialog[open]", window.useLockBox).length);
  /** Whether the code is asked for, once: on a busy computer that takes a while. */
  const asks = () =>
    becomes(page, () => window.useAll("dialog[open]", window.useLockBox).length === 1);
  const label = page.locator("tangram-button").getByRole("button", { name: /unlock/i });
  const four = { code_format: "^\\d{4}$", supported_features: 0 };
  const toggle = { tap_action: { action: "toggle" } };
  const card = page.locator("tangram-button .surface").first();

  await show({ ...toggle, ask_code: true }, four);
  await card.click();
  say(await asks(), "taps: a lock's toggle asks for its code");
  const keys = page.locator("tgs-alarm-code .keys button");
  say((await keys.count()) === 11, "taps: a code of digits has a keypad");
  await page.keyboard.type("12");
  await page.keyboard.press("Enter");
  await settle(page);
  say((await asking()) === 1 && !(await sent()).length, "taps: a code too short is not sent");
  await page.keyboard.type("34");
  await page.keyboard.press("Enter");
  await settle(page);
  const [call, ...more] = await sent();
  say(
    !more.length &&
      call?.perform_action === "lock.unlock" &&
      call.data?.code === "1234" &&
      call.target?.entity_id === "lock.zz_use" &&
      !(await asking()),
    `taps: a lock is unlocked with the code typed: ${JSON.stringify(call)}`,
  );

  await show({ commands: {}, ask_code: true }, four);
  await label.last().click();
  say(await asks(), "taps: a lock's own button asks for its code");
  await page.keyboard.press("Escape");
  await settle(page);
  say(!(await sent()).length && !(await asking()), "taps: a code not given sends nothing");

  for (const [what, config, attributes] of [
    ["without ask_code", toggle, four],
    ["that takes no code", { ...toggle, ask_code: true }, { supported_features: 0 }],
  ]) {
    await show(config, attributes);
    await card.click();
    await settle(page);
    say(
      !(await asking()) && (await sent()).length === 1,
      `taps: a lock ${what} is not asked for one`,
    );
  }
  await page.close();
};

/**
 * A picture beside a taller card is as tall as that card, its parts along the bottom too, and fills
 * it as `fit_mode` says; on its own it keeps its shape. Drawn here and by Home Assistant's card.
 */
const pictures = async () => {
  const page = await open("/tangram-studio");
  await page.setViewportSize({ width: 1440, height: 1600 });
  const got = await page.evaluate(async () => {
    const app = document.querySelector("home-assistant");
    const { hass } = app;
    const svg =
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 90' width='160' height='90' preserveAspectRatio='none'><rect width='160' height='90' fill='#36c'/><circle cx='80' cy='45' r='40' fill='#fc3'/></svg>";
    const image = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    const player = "media_player.zz_use";
    const camera = "camera.demo_camera";
    const states = {
      ...hass.states,
      [player]: {
        entity_id: player,
        state: "playing",
        attributes: { friendly_name: "TV", entity_picture: image },
        context: { id: "" },
        last_changed: new Date().toISOString(),
        last_updated: new Date().toISOString(),
      },
    };
    const box = document.createElement("div");
    box.style.cssText =
      "position:fixed;inset:0;z-index:9999;background:#ddd;display:grid;align-content:start;gap:8px;grid-template-columns:repeat(3,1fr)";
    // Inside the app, where a camera finds its connection.
    app.shadowRoot.append(box);
    const made = [];
    const sources = {
      image: { image },
      entity: { entity: player },
      camera: { entity: camera },
      live: { entity: camera, camera_view: "live" },
    };
    for (const [source, what] of Object.entries(sources))
      for (const [fit, beside, aspect] of [
        [undefined, true, "16:9"],
        ["contain", true, "16:9"],
        ["fill", true, "16:9"],
        [undefined, true, undefined],
        [undefined, false, "16:9"],
      ]) {
        // A camera is drawn by the same card as the entity's picture: how it fits is tried there.
        if (what.entity === camera && (fit || !beside)) continue;
        const picture = {
          type: "picture",
          ...what,
          ...(aspect && { aspect_ratio: aspect }),
          ...(fit && { fit_mode: fit }),
          grid_options: { columns: 4 },
          elements: [{ type: "button", title: { text: "Low" }, place: "band" }],
        };
        const rows = Array.from({ length: 4 }, (_, i) => ({ name: `Row ${i}`, icon: "mdi:sofa" }));
        const tall = { type: "list", rows, grid_options: { columns: 8 } };
        const group = document.createElement("tangram-group");
        group.setConfig({
          type: "custom:tangram-group",
          cards: beside ? [picture, tall] : [picture],
        });
        group.hass = { ...hass, states };
        box.append(group);
        made.push({
          name: `${source}, ${fit ?? "no fit_mode"}, ${aspect ?? "no shape"}`,
          beside,
          group,
        });
      }
    // Beside a taller part of the same card.
    const stack = document.createElement("tangram-stack");
    stack.setConfig({
      type: "custom:tangram-stack",
      direction: "horizontal",
      parts: [
        { type: "picture", entity: player, aspect_ratio: "16:9" },
        { type: "list", rows: Array.from({ length: 8 }, (_, i) => ({ name: `Row ${i}` })) },
      ],
    });
    stack.hass = { ...hass, states };
    box.append(stack);
    // A neighbour that is taller for a while only.
    const rows = (length) => ({
      type: "custom:tangram-group",
      cards: [
        { type: "picture", entity: player, aspect_ratio: "16:9", grid_options: { columns: 4 } },
        {
          type: "list",
          rows: Array.from({ length }, (_, i) => ({ name: `Row ${i}` })),
          grid_options: { columns: 8 },
        },
      ],
    });
    const passing = document.createElement("tangram-group");
    passing.setConfig(rows(6));
    passing.hass = { ...hass, states };
    box.append(passing);
    const heights = (root) =>
      ["tgs-picture", "hui-image"].map((selector) =>
        Math.round(
          window
            .useAll(selector === "hui-image" ? ".container" : selector, root.shadowRoot)[0]
            .getBoundingClientRect().height,
        ),
      );
    // Until every picture is drawn, and two looks a second apart are the same.
    const groups = [...made.map(({ group }) => group), stack, passing];
    const look = () =>
      groups
        .map((group) => window.useAll(".container, img:not(#image)", group.shadowRoot)[0])
        .map((drawn) => drawn?.getBoundingClientRect().height ?? "none")
        .join(" ");
    const drawnAll = async () => {
      for (let tries = 0, last = ""; tries < 45; tries++) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const now = look();
        const loading = window.useAll(".progress-container", box).length > 0;
        if (now === last && !loading && !now.includes("none")) break;
        last = now;
      }
    };
    await drawnAll();
    const list = window.useAll("tgs-list", stack.shadowRoot)[0].getBoundingClientRect().height;
    const before = heights(passing);
    passing.setConfig(rows(1));
    await drawnAll();
    const others = {
      stack: [...heights(stack), Math.round(list)],
      before,
      after: heights(passing),
      own: Math.round(
        (window.useAll("tgs-picture", passing.shadowRoot)[0].getBoundingClientRect().width * 9) /
          16,
      ),
    };
    const cards = made.map(({ name, beside, group }) => {
      const one = (selector, root) => window.useAll(selector, root)[0];
      const picture = one("tgs-picture", group.shadowRoot);
      const frame = one("ha-card.picture", group.shadowRoot).getBoundingClientRect();
      const other = one("ha-card:not(.picture)", group.shadowRoot)?.getBoundingClientRect();
      const theirs = one("hui-image", picture.shadowRoot);
      const drawn = theirs ? one(".container", theirs.shadowRoot) : one("img", picture.shadowRoot);
      const seen = drawn.getBoundingClientRect();
      const band = one(".bottom", picture.shadowRoot).getBoundingClientRect();
      return {
        name,
        beside,
        width: frame.width,
        card: frame.height,
        other: other?.height,
        drawn: seen.height,
        band: frame.bottom - band.bottom,
        fit: theirs
          ? (["contain", "fill"].find((mode) => drawn.classList.contains(mode)) ?? "cover")
          : getComputedStyle(drawn).objectFit,
      };
    });
    return { cards, others };
  });
  for (const { name, beside, width, card, other, drawn, band, fit } of got.cards) {
    const near = (a, b) => Math.abs(a - b) <= 1.5;
    const height = beside ? other : (width * 9) / 16;
    const wanted = /contain|fill/.exec(name)?.[0] ?? "cover";
    say(
      near(card, height) && near(drawn, card) && near(band, 0) && fit === wanted,
      `loading: a picture (${name}) ${beside ? "beside a taller card" : "on its own"}: ` +
        JSON.stringify({ width, card, other, drawn, band, fit }),
    );
  }
  const { stack, before, after, own } = got.others;
  const close = (heights, to) => heights.every((height) => Math.abs(height - to) <= 1.5);
  say(close(stack, stack[2]), `loading: a picture beside a taller part of its card: ${stack}`);
  say(before[0] > own * 1.5 && close(before, before[0]), `loading: a picture grows: ${before}`);
  say(close(after, own), `loading: a picture goes back to its shape: ${after}, own ${own}`);
  await page.close();
};

/** How parts move: when a state changes, as they come and go, all the time, and not at all. */
const moving = async () => {
  const page = await open("/tangram-studio");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const got = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const box = document.createElement("div");
    box.style.cssText =
      "position:fixed;inset:0;z-index:9999;background:#ddd;display:grid;align-content:start";
    document.querySelector("home-assistant").shadowRoot.append(box);
    const id = "sensor.zz_use_moving";
    const at = (state) => ({
      ...hass,
      states: { ...hass.states, [id]: { entity_id: id, state, attributes: {}, context: {} } },
    });
    const draw = (type, config) => {
      const card = document.createElement(`tangram-${type}`);
      card.setConfig({ type: `custom:tangram-${type}`, ...config });
      card.hass = at("20");
      box.append(card);
      return card;
    };
    // What plays in it, wherever: how, and how long one turn takes.
    const playing = (card) => {
      const found = [];
      const visit = (node) => {
        for (const one of [node, ...node.querySelectorAll("*")]) {
          for (const motion of (one.localName && one.getAnimations()) || []) {
            if (motion instanceof CSSTransition || motion instanceof CSSAnimation) continue;
            const [frame] = motion.effect.getKeyframes();
            const what = one.className === "tgs-sheet" ? "sheet" : one.localName;
            const how = ["transform", "boxShadow", "filter", "opacity"].find((key) => key in frame);
            const duration = motion.effect.getTiming().duration / motion.playbackRate;
            found.push(`${what} ${how ?? "background"} ${duration}`);
          }
          if (one.shadowRoot) visit(one.shadowRoot);
        }
      };
      visit(card);
      return [...new Set(found)].join(", ");
    };
    const button = { entity: id, name: "One", subtitle: "state" };
    const cards = {
      still: draw("button", button),
      flash: draw("button", { ...button, change_animation: "flash" }),
      bump: draw("button", { ...button, change_animation: "bump" }),
      roll: draw("button", { ...button, change_animation: "roll" }),
      glow: draw("button", { ...button, animation: "glow" }),
      flow: draw("button", { ...button, animation: "flow", style: { motion_speed: 2 } }),
      inStack: draw("stack", {
        parts: [
          { type: "button", ...button, animation: "float" },
          { type: "text", title: { text: "Words" }, animation: "glow" },
        ],
      }),
      round: draw("badge", { entity: id, animation: "glow" }),
      group: draw("group", { cards: [{ type: "button", ...button }], animation: "glow" }),
      picture: draw("button", {
        ...button,
        picture: "/static/icons/favicon-192x192.png",
        icon_animation: "shake",
      }),
      goes: draw("button", {
        ...button,
        appear_animation: "fade",
        when: [{ if: { condition: "state", entity: id, state: "21" }, set: { hidden: true } }],
      }),
    };
    const all = (what) =>
      Object.fromEntries(Object.entries(cards).map(([name, card]) => [name, what(card)]));
    // A slow machine draws them later; then what plays has begun, and nothing else has.
    const drawn = (card) => window.useAll("ha-card, img, button", card.shadowRoot).length > 0;
    for (let tries = 0; tries < 100; tries++) {
      if (Object.values(cards).every(drawn) && window.useAll("img", cards.picture.shadowRoot)[0])
        break;
      await wait(200);
    }
    await wait(1500);
    const first = all(playing);
    const outwards = window
      .useAll("tgs-frame", cards.group.shadowRoot)[0]
      ?.getAnimations()[0]
      ?.effect.getKeyframes()[0]
      .boxShadow.includes("inset");
    const picture = getComputedStyle(window.useAll("img", cards.picture.shadowRoot)[0]);
    const shakes = picture.animationName;
    const heights = all((card) => card.getBoundingClientRect().height);
    for (const card of Object.values(cards)) card.hass = at("21");
    await wait(100);
    const changed = all(playing);
    const during = cards.goes.getBoundingClientRect().height;
    await wait(1500);
    const settled = all(playing);
    const gone = window.useAll("tgs-frame", cards.goes.shadowRoot)[0].hidden;
    const after = all((card) => card.getBoundingClientRect().height);
    const sheets = window.useAll(".tgs-sheet", box).length;
    return { first, changed, settled, during, gone, heights, after, sheets, outwards, shakes };
  });
  const { first, changed, settled } = got;
  say(
    first.still === "" && first.flash === "" && first.goes === "",
    `moving: nothing plays as a page opens: ${JSON.stringify(first)}`,
  );
  say(first.glow === "ha-card boxShadow 2400", `moving: a card glows: ${first.glow}`);
  say(first.round === "button boxShadow 2400", `moving: a badge in its own shape: ${first.round}`);
  say(
    first.group === "tgs-frame boxShadow 2400" && got.outwards === false,
    `moving: a group glows around its cards: ${first.group}, ${got.outwards}`,
  );
  say(got.shakes === "tgs-shake", `moving: a picture moves as an icon does: ${got.shakes}`);
  say(first.flow === "sheet background 1300", `moving: a style says how fast: ${first.flow}`);
  say(
    first.inStack === "tgs-button transform 3000, tgs-stack-part filter 2400",
    `moving: parts in a card each move: ${first.inStack}`,
  );
  say(
    changed.still === "" &&
      changed.flash === "sheet opacity 900" &&
      changed.bump === "tgs-frame transform 350" &&
      changed.roll === "span transform 350",
    `moving: a new state is seen once: ${JSON.stringify(changed)}`,
  );
  say(
    ["flash", "bump", "roll"].every((name) => settled[name] === "") && got.sheets === 1,
    `moving: and then it is still: ${JSON.stringify(settled)}, ${got.sheets}`,
  );
  say(
    changed.goes === "tgs-frame opacity 250" && got.during > 0 && got.gone,
    `moving: a part fades before it goes: ${changed.goes}, ${got.during}, ${got.gone}`,
  );
  say(
    Object.keys(got.after).every(
      (name) => name === "goes" || got.after[name] === got.heights[name],
    ),
    `moving: nothing else changes its size: ${JSON.stringify([got.heights, got.after])}`,
  );
  // Read one by one: the document's own list leaves out what is in shadow roots.
  const loops = () =>
    page.evaluate(
      () =>
        window
          .useAll("*")
          .flatMap((one) => one.getAnimations())
          .filter(
            (motion) =>
              !(motion instanceof CSSAnimation) &&
              motion.effect.getTiming().iterations === Infinity,
          ).length,
    );
  const before = await loops();
  await page.emulateMedia({ reducedMotion: "reduce" });
  // The page hears of it with its next frame, which a busy one takes its time for.
  let less = await loops();
  for (let i = 0; less && i < 20; i++) {
    await settle(page, 100);
    less = await loops();
  }
  say(
    before >= 4 && less === 0,
    `moving: less motion asked for, it stops: ${before}, then ${less}`,
  );
  await page.close();
};

/** Shapes: each is drawn as large as it says, and a press on one is for the card it is on. */
const shapes = async () => {
  const page = await open("/tangram-studio");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const got = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;z-index:9999;background:#ddd;padding:20px";
    document.querySelector("home-assistant").shadowRoot.append(box);
    const card = document.createElement("tangram-canvas");
    const path = "M0 0H20V10H0Z";
    const elements = {
      circle: { place: { at: "top_left", x: 200, y: 0 } },
      ring: { shape: "ring", size: 60, dash: 7, place: "top" },
      line: { shape: "line", place: "bottom" },
      upright: { shape: "line", size: 80, rotate: 90, place: "left" },
      corner: { shape: "line", rotate: 45, place: { at: "right", width: 90, height: 50 } },
      blob: { shape: "blob", size: 70, animation: "glow", place: "right" },
      path: { shape: "path", path, size: 40, place: { at: "bottom_left", x: 60, y: 20 } },
      wide: {
        shape: "path",
        path,
        entity: "light.zz_use_shape",
        place: { at: "bottom", width: "100%", height: 30 },
      },
      tall: { shape: "path", path, place: { at: "top_right", height: 30 } },
    };
    card.setConfig({
      type: "custom:tangram-canvas",
      min_height: 240,
      tap_action: { action: "navigate", navigation_path: "#zz-shape" },
      elements: Object.values(elements).map((one) => ({ type: "shape", ...one })),
    });
    const lamp = {
      entity_id: "light.zz_use_shape",
      state: "on",
      attributes: { rgb_color: [200, 10, 20] },
    };
    card.hass = { ...hass, states: { ...hass.states, [lamp.entity_id]: lamp } };
    card.style.cssText = "display:block;width:400px";
    box.append(card);
    let drawn = [];
    for (let tries = 0; tries < 100 && drawn.length < 9; tries++) {
      await wait(100);
      drawn = window.useAll("ellipse, line, path", card.shadowRoot);
    }
    await wait(500);
    const sizes = Object.fromEntries(
      drawn.map((one, at) => {
        const { width, height } = one.getBoundingClientRect();
        return [Object.keys(elements)[at], [Math.round(width), Math.round(height)]];
      }),
    );
    const glows = window
      .useAll("tgs-shape", card.shadowRoot)
      .flatMap((one) => one.getAnimations())
      .map((motion) => Object.keys(motion.effect.getKeyframes()[0]).includes("filter"));
    const { left, top } = drawn[0].getBoundingClientRect();
    // Of no colour of its own, it has its entity's; of no entity either, the primary one.
    const [lit, plain] = ["wide", "tall"].map(
      (name) => getComputedStyle(drawn[Object.keys(elements).indexOf(name)]).color,
    );
    return { sizes, glows, lit, plain, at: [left + 24, top + 24] };
  });
  // A line's own box has no thickness, nor has a ring's.
  const wanted = {
    circle: [48, 48],
    ring: [56, 56],
    line: [396, 0],
    upright: [0, 76],
    corner: [86, 46],
    blob: got.sizes.blob,
    path: [40, 20],
    wide: [400, 30],
    tall: [60, 30],
  };
  const off = Object.entries(wanted).filter(([name, [width, height]]) => {
    const [is, high] = got.sizes[name] ?? [];
    // The card's border takes a pixel or two.
    return !(Math.abs(is - width) <= 3 && Math.abs(high - height) <= 1);
  });
  say(!off.length, `shapes: each is as large as asked: ${JSON.stringify([off, got.sizes])}`);
  say(
    got.sizes.blob?.every((side) => side > 50 && side < 76),
    `shapes: a blob is about as large as asked: ${got.sizes.blob}`,
  );
  say(got.lit !== got.plain, `shapes: it has the colour of its light: ${got.lit}, ${got.plain}`);
  say(got.glows.join() === "true", `shapes: it shines in its own outline: ${got.glows}`);
  await page.mouse.click(...got.at);
  await settle(page);
  const hash = await page.evaluate(() => location.hash);
  say(hash === "#zz-shape", `shapes: a press goes through to the card: ${hash}`);

  // How each is drawn: its dashes, its outline, right to left, and as its conditions change it.
  const more = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;z-index:9999;background:#ddd;padding:20px";
    document.querySelector("home-assistant").shadowRoot.append(box);
    const id = "sensor.zz_use_shape";
    const at = (state) => ({
      ...hass,
      states: { ...hass.states, [id]: { entity_id: id, state, attributes: {}, context: {} } },
    });
    const elements = {
      running: { shape: "line", dash: 6, animation: "flow", place: "top" },
      still: { shape: "line", dash: 6, size: 80 },
      round: { shape: "ring", size: 60, thickness: 10, dash: 7, animation: "flow", place: "left" },
      outline: { shape: "path", path: "M12 2v20", thickness: 6, place: { at: "top_left", y: 20 } },
      corner: { shape: "line", rotate: 45, place: { at: "right", width: 90, height: 50 } },
      turned: {
        entity: id,
        change_animation: "flash",
        place: "bottom",
        when: [{ if: { condition: "state", state: "2" }, set: { shape: "line" } }],
      },
    };
    const card = document.createElement("tangram-canvas");
    card.setConfig({
      type: "custom:tangram-canvas",
      min_height: 240,
      elements: Object.values(elements).map((one) => ({ type: "shape", ...one })),
    });
    card.hass = at("1");
    card.style.cssText = "display:block;width:400px";
    box.append(card);
    const shapes = () => {
      const found = window.useAll("tgs-shape", card.shadowRoot);
      return Object.fromEntries(Object.keys(elements).map((name, at) => [name, found[at]]));
    };
    const line = (name) => shapes()[name]?.shadowRoot?.querySelector("ellipse, line, path");
    for (let tries = 0; tries < 100 && !line("turned"); tries++) await wait(100);
    await wait(300);
    const size = (one) => {
      const { width, height } = one.getBoundingClientRect();
      return [Math.round(width), Math.round(height)];
    };
    const runs = (name) => line(name).getAnimations().length;
    const got = {
      runs: ["running", "still", "round"].map(runs),
      sheets: window.useAll(".tgs-sheet", card.shadowRoot).length,
      thick: ["round", "outline"].map((name) => getComputedStyle(line(name)).strokeWidth),
      outline: size(shapes().outline),
      turns: getComputedStyle(shapes().corner.shadowRoot.querySelector("svg")).transform,
    };
    card.hass = at("2");
    await wait(300);
    got.turned = [line("turned").localName, size(shapes().turned)[0]];
    got.flash = shapes()
      .turned.getAnimations()
      .map((motion) => Object.keys(motion.effect.getKeyframes()[0]).includes("filter"));
    got.flashSheets = window.useAll(".tgs-sheet", card.shadowRoot).length;
    box.dir = "rtl";
    await wait(200);
    got.mirrored = getComputedStyle(shapes().corner.shadowRoot.querySelector("svg")).transform;
    return got;
  });
  say(more.runs.join() === "1,0,1", `shapes: dashes run where they flow: ${more.runs}`);
  say(!more.sheets, `shapes: no light runs over the box of one that flows: ${more.sheets}`);
  say(more.thick.join() === "10px,6px", `shapes: drawn as thick as asked: ${more.thick}`);
  say(
    more.outline.every((side) => side > 0 && side <= 50),
    `shapes: a path with one side is no larger than asked: ${more.outline}`,
  );
  say(
    more.turned[0] === "line" && more.turned[1] > 380,
    `shapes: one that a condition makes a line takes the width there is: ${more.turned}`,
  );
  say(
    more.flash.includes(true) && !more.flashSheets,
    `shapes: a flash is of its outline: ${more.flash}, ${more.flashSheets}`,
  );
  say(
    !more.turns.includes("-1") && more.mirrored.includes("-1"),
    `shapes: a turned line is mirrored right to left: ${more.turns}, ${more.mirrored}`,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  const calm = await page.evaluate(() =>
    window
      .useAll("tgs-shape", document.querySelector("home-assistant").shadowRoot)
      .flatMap((one) => [...one.shadowRoot.querySelectorAll(".flow")])
      .map((one) => one.getAnimations().length),
  );
  say(
    calm.length >= 2 && !calm.some(Boolean),
    `shapes: no dashes run with reduced motion: ${calm}`,
  );
  await page.close();
};

/**
 * Text over a button's tint (HA-79): the theme's own colour, to the last digit, where it reads, and
 * dark or white where it does not; always the better with `contrast`, and never with it off.
 */
const overTint = async () => {
  const page = await open("/tangram-studio");
  const got = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;z-index:9999;width:400px";
    document.querySelector("home-assistant").shadowRoot.append(box);
    const id = "switch.zz_use_tint";
    const heater = "climate.zz_use_tint";
    const draw = (text, card, color, tint_opacity, more = {}, state = "on", theme = {}) => {
      const button = document.createElement("tangram-button");
      button.setConfig({
        type: "custom:tangram-button",
        entity: id,
        name: "One",
        color,
        style: { tint_opacity },
        ...more,
      });
      button.hass = {
        ...hass,
        states: {
          ...hass.states,
          [id]: { entity_id: id, state, attributes: {}, context: {} },
          [heater]: {
            entity_id: heater,
            state: "heat",
            attributes: {
              hvac_action: "heating",
              temperature: 21,
              min_temp: 7,
              max_temp: 35,
              supported_features: 1,
            },
            context: {},
          },
        },
      };
      const names = ["--ha-card-background", "--card-background-color", "--tangram-background"];
      for (const name of names) button.style.setProperty(name, card);
      button.style.setProperty("--primary-text-color", text);
      for (const [name, value] of Object.entries(theme)) button.style.setProperty(name, value);
      box.append(button);
      return button;
    };
    const [light, dark] = ["rgb(220, 221, 222)", "rgb(20, 21, 22)"];
    const [black, white] = ["rgb(28, 28, 28)", "rgb(255, 255, 255)"];
    // What a theme may set itself: the second line as Glass and Dusk do, the first as well.
    const lines = {
      "--tangram-title-color": "rgb(240, 241, 242)",
      "--tangram-subtitle-color": "color-mix(in srgb, rgb(240, 241, 242) 70%, transparent)",
    };
    const cards = {
      amber: draw(light, black, "amber", 100),
      weak: draw(light, black, "amber", 20),
      blue: draw(light, black, "blue", 100),
      off: draw(light, black, "amber", 100, {}, "off"),
      kept: draw(light, black, "amber", 100, { contrast: "never" }),
      better: draw(light, black, "blue", 100, { contrast: "always" }),
      day: draw(dark, white, "amber", 100),
      purple: draw(dark, white, "deep-purple", 100),
      clear: draw("rgba(20, 21, 22, 0.5)", white, "amber", 20),
      themed: draw(light, black, "amber", 100, {}, "on", lines),
      themedWeak: draw(light, black, "amber", 20, {}, "on", lines),
      themedBetter: draw(light, black, "amber", 100, { contrast: "always" }, "on", lines),
      themedKept: draw(light, black, "amber", 100, { contrast: "never" }, "on", lines),
      // See-through, as in a section: what is under it says how bright it is.
      none: draw(dark, white, "amber", 0, {}, "on", { "--tangram-background": "transparent" }),
      noneDark: draw(light, black, "blue", 20, {}, "on", { "--tangram-background": "transparent" }),
      faint: draw(dark, white, "blue", 0, {}, "on", { "--tangram-background": "rgb(0 0 0 / 5%)" }),
      // A second line that is see-through, over a fill that is neither bright nor dark (HA-82).
      firm: draw(dark, white, "green", 100, {}, "on", {
        "--tangram-subtitle-color": "color-mix(in srgb, rgb(20, 21, 22) 70%, transparent)",
      }),
    };
    // Sub-buttons with a colour of their own behind them, as Bubble's (HA-81): none has an entity.
    const inside = { sub_buttons: [{ icon: "mdi:sleep", name: "Sleep", title: "name" }] };
    const solid = { "--tangram-sub-background": black };
    const listed = {
      sub_buttons: [
        {
          entity: id,
          tint: true,
          menu: { items: [{ name: "Eco", action: { action: "none" } }] },
        },
      ],
    };
    Object.assign(cards, {
      subs: draw(light, black, "amber", 100, inside, "on", solid),
      subsClear: draw(light, black, "amber", 100, inside),
      subsOff: draw(light, black, "amber", 100, inside, "off", solid),
      subsDay: draw(dark, white, "deep-purple", 100, inside, "on", {
        "--tangram-sub-background": white,
      }),
      // Plus and minus, which have the same behind them; and a list, which has the page's card.
      steps: draw(
        light,
        black,
        "amber",
        100,
        { entity: heater, tint: true, stepper: {} },
        "on",
        solid,
      ),
      stepsClear: draw(light, black, "amber", 100, { entity: heater, tint: true, stepper: {} }),
      lists: draw(light, black, "amber", 100, listed),
    });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const canvas = new OffscreenCanvas(1, 1).getContext("2d");
    const drawn = (button, line = ".title") => {
      const title = window.useAll(line).find((one) => {
        for (let at = one; at; at = at.parentNode ?? at.host) if (at === button) return true;
        return false;
      });
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = getComputedStyle(title).color;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    return Object.fromEntries(
      Object.entries(cards).flatMap(([name, card]) => [
        [name, drawn(card)],
        [`${name} second`, drawn(card, ".subtitle")],
        ...(name.startsWith("subs")
          ? ["#line", "tgs-icon"].map((part) => [
              `${name} ${part}`,
              drawn(
                window.useAll("tgs-sub-button", card.shadowRoot ?? card)[0],
                part === "#line" ? "#line" : "ha-icon",
              ),
            ])
          : []),
        ...(name.startsWith("steps") ? [[`${name} value`, drawn(card, "output")]] : []),
        ...(name === "lists" ? [["lists list", drawn(card, "[popover]")]] : []),
      ]),
    );
  });
  // A step of rounding, and the little that is left of the theme's in another.
  const near = (name, to) => got[name].every((value, i) => Math.abs(value - to[i]) <= 4);
  const [light, dark] = [
    [220, 221, 222, 255],
    [20, 21, 22, 255],
  ];
  for (const [name, to] of Object.entries({
    amber: [0, 0, 0, 255],
    weak: light,
    // 2.4:1 if it stayed light (HA-82).
    blue: [0, 0, 0, 255],
    "firm second": [33, 33, 33, 255],
    "subs #line": light,
    "subs tgs-icon": light,
    "subsClear #line": [0, 0, 0, 255],
    "subsClear tgs-icon": [0, 0, 0, 255],
    "subsOff #line": light,
    "subsOff tgs-icon": light,
    "subsDay #line": dark,
    "subsDay tgs-icon": dark,
    steps: [0, 0, 0, 255],
    "steps value": light,
    "stepsClear value": [0, 0, 0, 255],
    lists: [0, 0, 0, 255],
    "lists list": light,
    off: light,
    kept: light,
    day: dark,
    purple: [255, 255, 255, 255],
    clear: [20, 21, 22, 128],
    none: dark,
    noneDark: light,
    faint: dark,
    themed: [0, 0, 0, 255],
    themedWeak: [240, 241, 242, 255],
    themedKept: [240, 241, 242, 255],
    "amber second": [0, 0, 0, 255],
    "themed second": [0, 0, 0, 255],
    "themedWeak second": [240, 241, 242, 179],
    "themedKept second": [240, 241, 242, 179],
  }))
    say(near(name, to), `over a tint: ${name} is ${got[name]}, not ${to}`);
  for (const name of ["themedBetter", "themedBetter second"])
    say(got[name][0] < 60, `over a tint: contrast wins over the theme: ${name} is ${got[name]}`);
  say(!near("better", light), `over a tint: contrast takes the better one: ${got.better}`);
  await page.close();
};

/** Another card among small buttons and rows: how wide it is, without a frame, and with its own presses. */
const cardsInside = async () => {
  const page = await open("/tangram-studio");
  const got = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    window.zzPressed = [];
    // As custom cards are made: Home Assistant's own frame, with what it draws in it.
    if (!customElements.get("zz-use-card"))
      customElements.define(
        "zz-use-card",
        class extends HTMLElement {
          setConfig() {
            this.innerHTML = `<ha-card><div style="height:70px">Card</div></ha-card>`;
            this.onclick = () => window.zzPressed.push("card");
          }
        },
      );
    const box = document.createElement("div");
    box.style.cssText =
      "position:fixed;inset:0;z-index:9999;background:#ddd;display:grid;gap:8px;align-content:start";
    document.querySelector("home-assistant").shadowRoot.append(box);
    const id = "sensor.zz_use_inside";
    const at = (state) => ({
      ...hass,
      states: { ...hass.states, [id]: { entity_id: id, state, attributes: {}, context: {} } },
    });
    const draw = (type, config, width = 400) => {
      const card = document.createElement(`tangram-${type}`);
      card.setConfig({ type: `custom:tangram-${type}`, ...config });
      card.hass = at("1");
      card.style.cssText = `display:block;width:${width}px`;
      box.append(card);
      return card;
    };
    const inside = (more = {}) => ({
      type: "ha_card",
      card: { type: "custom:zz-use-card" },
      ...more,
    });
    const small = { icon: "mdi:fan" };
    const press = { action: "navigate", navigation_path: "#zz-inside" };
    const button = { entity: id, name: "One", tap_action: press };
    const later = [{ condition: "state", entity: id, state: "2" }];
    const cards = {
      beside: draw("button", { ...button, sub_buttons: [small, { type: "divider" }, inside()] }),
      below: draw("button", { ...button, bottom: [inside()] }),
      sized: draw("button", { ...button, bottom: [inside({ width: 150 }), small] }),
      crowded: draw("button", { ...button, sub_buttons: [inside({ width: 200 })] }, 260),
      row: draw("list", { rows: [{ entity: id, sub_buttons: [inside({ width: 90 })] }, inside()] }),
      off: draw("list", { disabled: true, rows: [inside()] }),
      heading: draw("heading", { title: { text: "One" }, sub_buttons: [small, inside()] }),
      greyed: draw("button", { ...button, disabled: true, bottom: [inside()] }),
      // Its width is known before it shows, so it does not move the group when it comes.
      coming: draw(
        "button",
        { ...button, sub_buttons: [small, inside({ width: 200, visibility: later })] },
        360,
      ),
      // One small button that is not there now is not taken to be as wide as the card.
      roomy: draw("button", {
        ...button,
        sub_buttons: [inside({ width: 200 }), { ...small, visibility: later }],
      }),
      hidden: draw("button", {
        ...button,
        bottom: [inside({ visibility: [{ condition: "state", entity: id, state: "2" }] })],
      }),
    };
    const all = (what, card) => window.useAll(what, card.shadowRoot);
    for (let tries = 0; tries < 100 && all("zz-use-card", cards.heading).length < 1; tries++)
      await wait(100);
    await wait(400);
    const wide = (card) => all("zz-use-card", card).map((one) => Math.round(one.offsetWidth));
    const middle = (one) => {
      const { top, height } = one.getBoundingClientRect();
      return Math.round(top + height / 2);
    };
    const widths = Object.fromEntries(
      Object.entries(cards).map(([name, card]) => [name, wide(card).join()]),
    );
    const frame = getComputedStyle(all("ha-card", cards.below).at(-1));
    const middles = ["beside", "heading"].map((name) =>
      all("tgs-divider, tgs-sub-button, zz-use-card", cards[name]).map(middle),
    );
    const below = (card) => all(".subs.bottom tgs-sub-button, .subs.bottom tgs-frame", card).length;
    const moved = [below(cards.coming), below(cards.roomy)];
    cards.coming.hass = at("2");
    const before = cards.hidden.offsetHeight;
    cards.hidden.hass = at("2");
    await wait(400);
    const after = cards.hidden.offsetHeight;
    moved.push(below(cards.coming));
    const faded = getComputedStyle(all("tgs-frame.held", cards.greyed)[0]);
    const point = (one) => {
      const { left, top } = one.getBoundingClientRect();
      return [left + 20, top + 20];
    };
    return {
      widths,
      middles,
      grows: [before, after],
      moved,
      faded: [Number(faded.opacity) < 1, faded.filter],
      drawn: [frame.backgroundColor, frame.borderTopWidth],
      small: all("tgs-sub-button", cards.heading)[0].offsetHeight,
      inert: all("tgs-frame", cards.off).some((one) => one.inert),
      card: point(all("zz-use-card", cards.below)[0]),
      button: point(cards.below),
    };
  });
  const wanted = { beside: 110, below: 384, sized: 150, crowded: 200, heading: 110, row: "90,382" };
  const off = Object.entries(wanted).filter(([name, width]) => {
    const is = got.widths[name].split(",").map(Number);
    return !String(width)
      .split(",")
      .every((one, at) => Math.abs(one - is[at]) <= 4);
  });
  say(!off.length, `inside: as wide as asked: ${JSON.stringify([off, got.widths])}`);
  say(
    got.drawn.join() === "rgba(0, 0, 0, 0),0px",
    `inside: no card is drawn around it: ${got.drawn}`,
  );
  say(
    got.middles.every((all) => Math.max(...all) - Math.min(...all) <= 1),
    `inside: small buttons and lines stand in the middle beside it: ${JSON.stringify(got.middles)}`,
  );
  say(got.small === 36, `inside: a small button beside it keeps its height: ${got.small}`);
  say(
    got.grows[0] === 56 && got.grows[1] > 120,
    `inside: a hidden one takes no room: ${got.grows}`,
  );
  say(
    got.moved[0] === 2 && got.moved[1] === 0 && got.moved[2] === 2,
    `inside: one that comes with a state does not move the others: ${got.moved}`,
  );
  say(
    got.faded.join() === "true,grayscale(1)",
    `inside: one in a disabled button greys with it: ${got.faded}`,
  );
  say(got.inert, "inside: one in a disabled list cannot be used");
  await page.evaluate(() => (window.zzPressed = []));
  await page.mouse.click(...got.card);
  await settle(page);
  const pressed = () => page.evaluate(() => [window.zzPressed.join(), location.hash].join("|"));
  const first = await pressed();
  say(first === "card|", `inside: a press on it is for it alone: ${first}`);
  await page.mouse.click(...got.button);
  await settle(page);
  const second = await pressed();
  say(second === "card|#zz-inside", `inside: a press beside it is for the button: ${second}`);
  await page.close();
};

/** In the Studio: a card is put in a button from the same dialog, and stands under it in the list. */
const cardsInsideStudio = async () => {
  const page = await open("/tangram-studio/cards_inside", editorReady);
  const part = (text) => page.locator("nav.parts button.item", { hasText: text });
  await part("Button:").first().click();
  const under = await part("Other card").count();
  await page.locator("nav.parts .list-head").locator("ha-button, button").first().click();
  const picker = page.locator("tgs-part-picker");
  await picker.locator(".search input:focus").waitFor();
  await page.keyboard.type("ring");
  const cells = picker.locator(".grid button");
  const found = (await cells.allTextContents()).map((text) => text.trim());
  say(found.join() === "Shape", `cards inside: a shape is found by what it draws: ${found}`);
  await picker
    .locator("button, ha-button", { hasText: /^\s*Inside Button/ })
    .first()
    .click();
  await picker.locator(".search input").fill("");
  await cells.filter({ hasText: "Other card" }).click();
  await page.locator("hui-card-picker").waitFor();
  await settle(page);
  const now = await part("Other card").count();
  say(now === under + 1, `cards inside: it stands under its button: ${under}, then ${now}`);
  await page.close();
};

/** A part's own CSS: every piece that the docs name is one, and the part itself is what one sees of it. */
const customCss = async () => {
  const docs = readFileSync(new URL("../docs/common.md", import.meta.url), "utf8");
  const pieces = Object.fromEntries(
    [...docs.matchAll(/^\| `(\w+)` \| ((?:`\.\w+`(?:, )?)+) \|$/gm)].map(([, type, names]) => [
      type,
      [...names.matchAll(/\.(\w+)/g)].map(([, name]) => name),
    ]),
  );
  const page = await open("/tangram-studio");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const got = await page.evaluate(async (pieces) => {
    const { hass } = document.querySelector("home-assistant");
    const box = document.createElement("div");
    box.style.cssText =
      "position:fixed;inset:0;z-index:9999;background:#ddd;display:grid;align-content:start;overflow:auto";
    document.querySelector("home-assistant").shadowRoot.append(box);
    const id = "media_player.zz_use_css";
    const attributes = {
      friendly_name: "One",
      entity_picture: "/static/icons/favicon-192x192.png",
    };
    const here = {
      ...hass,
      states: {
        ...hass.states,
        [id]: { entity_id: id, state: "playing", attributes, context: {} },
        "input_text.zz": { entity_id: "input_text.zz", state: "a", attributes: {}, context: {} },
        "button.zz": { entity_id: "button.zz", state: "unknown", attributes: {}, context: {} },
        "light.zz": {
          entity_id: "light.zz",
          state: "on",
          attributes: { brightness: 100, supported_color_modes: ["brightness"] },
          context: {},
        },
      },
    };
    const css = (type) =>
      pieces[type]
        .map((name, at) => `.${name} { scroll-margin-top: ${at + 1}px }`)
        .concat("scroll-margin-top: 99px;")
        .join("\n");
    const menu = { options: ["A", "B"], show_arrow: true };
    const sub = { type: "sub_button", icon: "mdi:star" };
    const list = (rows) => ["list", { rows: rows.map((row) => ({ ...row, css: css("row") })) }];
    const row = { type: "row", entity: id, subtitle: "state", sub_buttons: [sub] };
    // Enough of each type for every piece to be drawn once.
    const drawn = {
      button: [
        ["button", { entity: id, subtitle: "state", artwork: true, sub_buttons: [sub] }],
        ["button", { entity: "light.zz", menu, css: css("button") }],
        ["button", { entity: "light.zz", slider: { show_value: "always" } }],
      ],
      row: [
        list([
          row,
          { ...row, bullet: true },
          { type: "row", entity: "input_text.zz", input: true },
          { type: "row", entity: "button.zz", input: true },
        ]),
      ],
      badge: [["badge", { entity: id, title: "name", subtitle: "state", menu }]],
      sub_button: [
        [
          "button",
          {
            entity: id,
            sub_buttons: [{ ...sub, title: "name", entity: id, menu, css: css("sub_button") }],
          },
        ],
      ],
      heading: [
        ["heading", { title: { text: "A" }, icon: "mdi:star", line: true, sub_buttons: [sub] }],
      ],
      text: [
        [
          "stack",
          {
            parts: [
              { type: "text", title: { text: "A" }, subtitle: { text: "B" }, css: css("text") },
            ],
          },
        ],
      ],
      icon: [["stack", { parts: [{ type: "icon", icon: "mdi:star", css: css("icon") }] }]],
      slider: [["slider", { entity: "light.zz", show_value: "always" }]],
    };
    const margins = (card) => {
      const found = {};
      for (const one of window.useAll("*", card.shadowRoot)) {
        const { scrollMarginTop: is } = getComputedStyle(one);
        if (is !== "0px") (found[parseInt(is)] ??= []).push(one.localName);
      }
      return found;
    };
    // As a card's frame draws it: not every type is a dashboard card of its own.
    const draw = (type, config) => {
      const card = document.createElement("div");
      const frame = document.createElement("tgs-frame");
      frame.hass = here;
      frame.config = { type, ...config };
      card.attachShadow({ mode: "open" }).append(frame);
      box.append(card);
      return card;
    };
    const cards = Object.fromEntries(
      Object.entries(drawn).map(([type, some]) => [
        type,
        some.map(([outer, config]) =>
          draw(outer, outer === type ? { ...config, css: css(type) } : config),
        ),
      ]),
    );
    const wrong = draw("button", { entity: id, css: "ha-card { color: red }" });
    const over = draw("picture", {
      image: attributes.entity_picture,
      elements: [
        { type: "text", title: { text: "Here" }, css: ".title { scroll-margin-top: 7px }" },
        { type: "text", title: { text: "Gone" }, hidden: true },
      ],
    });
    const runs = draw("button", {
      entity: id,
      css: "@keyframes zz { to { opacity: 0.5 } } animation: zz 1s infinite;",
    });
    // In a stack among others, on a badge and on a card, whose border stays.
    const before = '&::before { content: ""; position: absolute; inset: 0 0 auto; height: 6px }';
    const placed = {
      stack: draw("stack", {
        parts: [
          { type: "text", title: { text: "Above" } },
          { type: "button", entity: id, css: before },
          { type: "text", title: { text: "Below" }, css: before },
        ],
      }),
      heading: draw("heading", { title: { text: "A" }, css: before }),
      badge: draw("badge", { entity: id, css: before }),
      card: draw("button", { entity: id, css: before.replace("before", "after") }),
    };
    const plain = draw("button", { entity: id });
    // A slow machine draws them later.
    for (let tries = 0; tries < 100; tries++) {
      if ([...box.children].every((card) => card.getBoundingClientRect().height > 0)) break;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
    // Each stripe is as wide as what it is on, which holds it: what it is placed in is positioned.
    const loose = Object.entries(placed).flatMap(([name, card]) =>
      window
        .useAll("*", card.shadowRoot)
        .filter((one) =>
          ["::before", "::after"].some((made) => getComputedStyle(one, made).height === "6px"),
        )
        .map((one) => `${name} ${one.localName} ${getComputedStyle(one).position}`),
    );
    const border = (card) => {
      const face = window.useAll("ha-card", card.shadowRoot)[0];
      const edge = face.querySelector(".edge");
      return (edge ? getComputedStyle(edge) : getComputedStyle(face, "::after")).boxShadow;
    };
    const borders = [border(plain), border(placed.card)];
    const missing = [];
    const faces = {};
    for (const [type, some] of Object.entries(cards)) {
      const found = some.map(margins);
      pieces[type].forEach((name, at) => {
        if (!found.some((one) => one[at + 1])) missing.push(`${type} .${name}`);
      });
      faces[type] = [...new Set(found.flatMap((one) => one[99] ?? []))].join(" ");
    }
    window.zzRuns = window.useAll("ha-card", runs.shadowRoot)[0];
    return {
      missing,
      loose,
      borders,
      faces,
      wrong: wrong.shadowRoot.querySelector("tgs-frame").shadowRoot.textContent,
      deep: window
        .useAll("[role=alert]", wrong.shadowRoot)
        .map((one) => one.textContent)
        .join(),
      over: margins(over),
      shown: window
        .useAll("tgs-stack-part", over.shadowRoot)
        .map((one) => one.getBoundingClientRect().height > 0),
      runs: getComputedStyle(window.zzRuns).animationName,
    };
  }, pieces);
  say(Object.keys(pieces).length === 8, `css: the docs' table is read: ${Object.keys(pieces)}`);
  say(!got.missing.length, `css: a piece the docs name is not there: ${got.missing.join(", ")}`);
  const faces = {
    button: "ha-card",
    row: "tgs-row",
    badge: "button",
    sub_button: "button",
    heading: "tgs-frame",
    text: "tgs-stack-part",
    icon: "tgs-icon",
    slider: "ha-card",
  };
  say(
    Object.entries(faces).every(([type, face]) => got.faces[type] === face),
    `css: what stands alone is about the part, once: ${JSON.stringify(got.faces)}`,
  );
  say(
    JSON.stringify(got.loose) ===
      JSON.stringify([
        "stack tgs-button relative",
        "stack tgs-stack-part relative",
        "heading tgs-frame relative",
        "badge button relative",
        "card ha-card relative",
      ]),
    `css: what is drawn before a part is placed in it: ${got.loose.join(", ")}`,
  );
  say(
    got.borders[0] !== "none" && got.borders[0] === got.borders[1],
    `css: a card keeps its border when something is drawn after it: ${got.borders.join(" and ")}`,
  );
  say(/"ha-card" cannot be used/.test(got.deep), `css: a wrong name is said: ${got.deep}`);
  say(
    got.over[7]?.length === 1 && JSON.stringify(got.shown) === "[true,false]",
    `css: a text over a picture has its own, and can hide: ${JSON.stringify([got.over, got.shown])}`,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await settle(page);
  const less = await page.evaluate(() => getComputedStyle(window.zzRuns).animationName);
  say(got.runs === "zz" && less === "none", `css: less motion stops it: ${got.runs}, then ${less}`);
  await page.close();
};

/**
 * The list and a tangram's page draw each preview once: while the dashboards are read, held back
 * here, there is no preview, only something that says so; and what comes then does not change.
 */
const once = async () => {
  for (const [path, waiting, there] of [
    ["/tangram-studio", ".waiting", "tgs-list-page"],
    ["/tangram-studio/whole_room", ".loading", ".loading, tgs-editor-page"],
  ]) {
    // Of its own, so that the socket is held back before there is a page.
    const own = await loggedIn();
    let page;
    await own.routeWebSocket(/\/api\/websocket/, (socket) => {
      const server = socket.connectToServer();
      const asked = new Set();
      socket.onMessage((message) => {
        for (const one of [JSON.parse(message)].flat())
          if (one.type === "lovelace/dashboards/list") asked.add(one.id);
        server.send(message);
      });
      server.onMessage((message) => {
        // The answer is held until the page has been there for a while without it.
        const all = [JSON.parse(message)].flat();
        const held = all.filter(({ id, type }) => type === "result" && asked.has(id));
        const rest = all.filter((one) => !held.includes(one));
        if (rest.length) socket.send(held.length ? JSON.stringify(rest) : message);
        if (!held.length) return;
        page
          .waitForFunction((there) => window.useAll(there)[0], there)
          .then(() => settle(page, 2500))
          .then(() => socket.send(JSON.stringify(held)))
          .catch(() => {});
      });
    });
    page = await own.newPage();
    page.setDefaultTimeout(15000);
    await page.addInitScript(() => {
      window.useSeen = new Map();
      window.useWaited = {};
      const look = () => {
        for (const selector of [".waiting", ".loading"])
          if (window.useAll(selector).length) window.useWaited[selector] = true;
        for (const preview of window.useAll("tgs-studio-preview")) {
          const at = preview.instance?.tangram;
          // Those of the checks that run beside this one do change.
          if (!at || at.startsWith("zz_use_")) continue;
          const drawn = JSON.stringify(preview.instance);
          const seen = window.useSeen.get(at) ?? window.useSeen.set(at, new Set()).get(at);
          if (drawn) seen.add(drawn);
        }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.goto(BASE + path);
    await page.waitForFunction(() => window.useSeen.size > 0, null, { timeout: 30000 });
    // A tile is drawn once it is in sight.
    if (there === "tgs-list-page")
      await page.locator('tgs-list-page button.name[data-id="machine"]').scrollIntoViewIfNeeded();
    // Longer than the dashboards are held back, so a second drawing would be seen.
    await settle(page, 5000);
    const { waited, twice, count, used } = await page.evaluate(() => ({
      waited: window.useWaited,
      used: [...(window.useSeen.get("machine") ?? [])].join(),
      count: window.useSeen.size,
      twice: [...window.useSeen.values()].filter((seen) => seen.size > 1).map((seen) => [...seen]),
    }));
    say(waited[waiting], `loading: ${path} says it is loading: ${JSON.stringify(waited)}`);
    // The development dashboard has one, whose entities are there, so its variant is not shown.
    if (there === "tgs-list-page")
      say(used.includes("washer_running"), `loading: ${path} shows one's own use of it: ${used}`);
    say(
      count > 0 && !twice.length,
      `loading: ${path} draws its ${count} previews once: ${JSON.stringify(twice[0] ?? "").slice(0, 1200)}`,
    );
    await own.close();
  }
};

/**
 * A `badges` card as a bar: it marks the badge of the view the page is on and follows the page, puts
 * the latest change first, scrolls rather than wraps, and is not there with every badge hidden.
 */
const badgeBar = async () => {
  const page = await open("/tangram-studio");
  const got = await page.evaluate(async () => {
    const app = document.querySelector("home-assistant");
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:0;left:0;width:300px;z-index:9999";
    app.shadowRoot.append(box);
    const at = (minute) => new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
    const state = (entity_id, minute) => ({
      entity_id,
      state: "on",
      attributes: {},
      context: { id: "" },
      last_changed: at(minute),
      last_updated: at(minute),
    });
    const [a, b] = ["binary_sensor.zz_use_a", "binary_sensor.zz_use_b"];
    const hass = {
      ...app.hass,
      states: { ...app.hass.states, [a]: state(a, 1), [b]: state(b, 2) },
    };
    const go = (text, navigation_path) => ({
      title: { text },
      tap_action: { action: "navigate", navigation_path },
    });
    const make = (config) => {
      const card = document.createElement("tangram-badges");
      card.setConfig({ type: "custom:tangram-badges", bar: true, ...config });
      card.hass = hass;
      box.append(card);
      return card;
    };
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const marked = make({
      highlight: "current",
      badges: [go("Here", "/tangram-studio"), go("There", "/tangram-studio#there")],
    });
    const sorted = make({
      sort: "last_changed",
      badges: [
        { entity: a, title: { text: "A" } },
        { entity: b, title: { text: "B" } },
      ],
    });
    const long = make({ badges: Array.from({ length: 9 }, (_, i) => go(`Room ${i}`, "/x")) });
    const gone = make({ badges: [{ ...go("Gone", "/x"), hidden: true }] });
    await wait(1000);
    const words = (card, selector) =>
      window.useAll(selector, card.shadowRoot).map((badge) => badge.config.title.text);
    const bar = (card) => window.useAll(".bar", card.shadowRoot)[0];
    const before = words(marked, ".current tgs-badge");
    history.replaceState(null, "", "/tangram-studio#there");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await wait(300);
    const after = words(marked, ".current tgs-badge");
    const result = {
      before,
      after,
      landmark: window.useAll("nav [role=list] > [role=listitem]", marked.shadowRoot).length,
      sorted: words(sorted, "tgs-badge"),
      wraps: bar(long).clientHeight > bar(sorted).clientHeight + 20,
      scrolls: bar(long).scrollWidth > bar(long).clientWidth,
      wide: bar(long).getBoundingClientRect().right <= 301,
      gone: bar(gone).getBoundingClientRect().height,
    };
    box.remove();
    return result;
  });
  const wanted = {
    before: ["Here"],
    after: ["Here", "There"],
    landmark: 2,
    sorted: ["B", "A"],
    wraps: false,
    scrolls: true,
    wide: true,
    gone: 0,
  };
  for (const [what, value] of Object.entries(wanted))
    say(same(got[what], value), `loading: a bar of badges, ${what}: ${JSON.stringify(got[what])}`);
  await page.close();
};

/** How long ago something changed counts on by itself, with nothing changing in Home Assistant. */
const counting = async () => {
  const page = await open("/tangram-studio");
  const got = await page.evaluate(async () => {
    const app = document.querySelector("home-assistant");
    const lines = [10, 118.5].map((ago) => {
      const then = new Date(Date.now() - ago * 1000).toISOString();
      const line = document.createElement("tgs-line");
      line.config = { entity: "light.zz_use", line: "last_changed" };
      line.hass = {
        ...app.hass,
        // A time from before Home Assistant started is left out, and it may have just started.
        madeUp: () => true,
        states: {
          "light.zz_use": {
            entity_id: "light.zz_use",
            state: "on",
            attributes: {},
            last_changed: then,
            last_updated: then,
          },
        },
      };
      document.body.append(line);
      return line;
    });
    const read = () => lines.map((line) => line.renderRoot.textContent.trim());
    await Promise.all(lines.map((line) => line.updateComplete));
    const before = read();
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const after = read();
    for (const line of lines) line.remove();
    return { before, after };
  });
  say(
    got.before.every((text, at) => text && text !== got.after[at]),
    `loading: how long ago counts on: ${JSON.stringify(got)}`,
  );
  await page.close();
};

/** The dashboard's "Add to dashboard" suggests the standard card for an entity picked in it. */
const picker = async () => {
  const page = await open(
    "/tangram-studio",
    () => window.useAll("tangram-studio-app")[0]?.snapshot,
  );
  // One entry for everything, and one for each tangram that is not the library's.
  const entries = await page.evaluate(async () => {
    while (!window.customCards?.some(({ type }) => type.startsWith("tangram-pick-")))
      await new Promise((resolve) => setTimeout(resolve, 200));
    const { tangrams } = window.useAll("tangram-studio-app")[0].snapshot;
    const types = window.customCards.map(({ type }) => type).filter((t) => t.startsWith("tangram"));
    const library = types.filter((type) => tangrams[type.slice(13)]?.origin === "standard");
    return [types.filter((type) => !type.startsWith("tangram-pick-")), library];
  });
  say(
    same(entries, [["tangram-card"], []]),
    `loading: in the card picker, beside people's own: ${JSON.stringify(entries)}`,
  );
  await page.evaluate(() => {
    const app = document.querySelector("home-assistant");
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:0;left:0;width:400px;z-index:9999";
    const card = document.createElement("tangram-card");
    card.setConfig({ type: "custom:tangram-card", tangram: "" });
    card.hass = app.hass;
    box.append(card);
    app.shadowRoot.append(box);
    return customElements
      .get("tangram-card")
      .getConfigElement()
      .then((editor) => {
        editor.hass = app.hass;
        editor.setConfig({
          type: "custom:tangram-card",
          tangram: "",
          grid_options: { columns: 6 },
        });
        editor.addEventListener("config-changed", ({ detail }) => {
          window.useChosen = detail.config;
          editor.setConfig(detail.config);
        });
        box.append(editor);
        window.usePlace = card.shadowRoot.textContent.trim();
      });
  });
  const tiles = page.locator("tgs-part-picker .tile");
  await tiles.first().waitFor();
  const place = await page.evaluate(() => window.usePlace);
  say(place === "Choose a tangram", `loading: a card with no tangram yet says: ${place}`);
  const chosen = async (press) => {
    await press();
    await page.waitForFunction(() => window.useChosen);
    return page.evaluate(() => {
      const { useChosen } = window;
      delete window.useChosen;
      return useChosen;
    });
  };
  const named = (name) =>
    page.locator("tgs-part-picker button.name", { hasText: new RegExp(`^\\s*${name}\\s*$`) });
  // Found by its name, so that few pictures are drawn while it is pressed.
  const pick = async (name) => {
    await page.locator("tgs-part-picker input").first().fill(name);
    // Yours is before the library's of the same name.
    await named(name).first().click();
  };
  const light = await chosen(() => pick("light"));
  say(
    light.tangram === "light" &&
      light.params?.entity?.startsWith("light.") &&
      light.grid_options?.columns === 6,
    `loading: light, chosen for a new card, starts with one: ${JSON.stringify(light)}`,
  );
  await page.locator("button.chosen").click();
  const other = await chosen(() => pick("color_light"));
  say(
    other.tangram === "color_light" && other.params?.entity === light.params?.entity,
    `loading: another in its place keeps the light: ${JSON.stringify(other)}`,
  );
  await page.locator("button.chosen").click();
  const part = await chosen(() =>
    page.locator("tgs-part-picker .grid button", { hasText: "Nav bar" }).click(),
  );
  say(
    part.type === "custom:tangram-nav-bar" && !part.tangram && !part.params && part.badges,
    `loading: a plain part in its place: ${JSON.stringify(part)}`,
  );
  const { id } = await call(page, {
    type: "lovelace/dashboards/create",
    url_path: "zz-use",
    title: "zz_use",
    mode: "storage",
  });
  try {
    await call(page, {
      type: "lovelace/config/save",
      url_path: "zz-use",
      config: { views: [{ type: "sections", sections: [{ type: "grid", cards: [] }] }] },
    });
    await page.goto(`${BASE}/zz-use?edit=1`);
    await page.waitForFunction(
      () =>
        window.useAll("button.add").length &&
        window.customCards?.some(({ type }) => type.startsWith("tangram-pick-")),
    );
    await settle(page, 1000);
    await page.locator("hui-grid-section button.add").first().click();
    await page.locator("hui-suggestion-picker").first().waitFor();
    await settle(page, 800);
    const lamp = await page.evaluate(() => {
      const { states } = document.querySelector("home-assistant").hass;
      return Object.values(states).find(({ entity_id }) => entity_id.startsWith("light."))
        .attributes.friendly_name;
    });
    await page.keyboard.type(lamp, { delay: 20 });
    const suggestions = page.locator("hui-suggestion-picker");
    await suggestions.getByText(lamp, { exact: true }).first().click();
    const offered = suggestions.getByText("Tangram - light", { exact: true });
    const there = await offered.waitFor({ timeout: 6000, state: "attached" }).then(
      () => true,
      () => false,
    );
    say(there, "loading: a light picked in Add to dashboard is offered the card light");
  } finally {
    // Not while it is shown: Home Assistant would ask for it again.
    await page.goto(`${BASE}/tangram-studio`);
    await page.waitForFunction(listed);
    await call(page, { type: "lovelace/dashboards/delete", dashboard_id: id });
  }
  await page.close();
};

/** A number's value stays beside its name, however narrow the card: it has no buttons to make room for. */
const narrowNumber = async () => {
  const page = await open("/tangram-studio");
  const heights = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const entity = "number.zz_use";
    const [some] = Object.values(hass.states);
    const attributes = { friendly_name: "Volume", min: 0, max: 100, unit_of_measurement: "%" };
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:0;left:0;z-index:9999";
    const card = document.createElement("tangram-card");
    card.setConfig({ type: "custom:tangram-card", tangram: "std_number", params: { entity } });
    card.hass = {
      ...hass,
      states: { ...hass.states, [entity]: { ...some, entity_id: entity, state: "42", attributes } },
    };
    box.append(card);
    document.body.append(box);
    const found = [];
    for (const width of [400, 220, 180]) {
      box.style.width = `${width}px`;
      await new Promise((resolve) => setTimeout(resolve, 300));
      found.push(card.getBoundingClientRect().height);
    }
    box.remove();
    return found;
  });
  say(
    heights[0] > 0 && heights.every((one) => one === heights[0]),
    `taps: a number on a narrow card is one line high: ${heights}`,
  );
  await page.close();
};

/** A card that becomes another one keeps nothing of where the first one's buttons had to go. */
const becomesAnother = async () => {
  const page = await open("/tangram-studio");
  const heights = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const [some] = Object.values(hass.states);
    const made = (entity_id, state, supported_features) => ({
      ...some,
      entity_id,
      state,
      attributes: { friendly_name: "Garden", supported_features },
    });
    const states = {
      ...hass.states,
      "lawn_mower.zz_use": made("lawn_mower.zz_use", "docked", 7),
      "vacuum.zz_use": made("vacuum.zz_use", "docked", 16383),
    };
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:0;left:0;z-index:9999;width:370px";
    const card = document.createElement("tangram-card");
    box.append(card);
    document.body.append(box);
    const found = [];
    for (const [kind, buttons] of [
      ["lawn_mower"],
      ["vacuum"],
      ["lawn_mower"],
      // The same one, with fewer buttons.
      ["vacuum"],
      ["vacuum", ["start", "return_to_base"]],
    ]) {
      const params = { entity: `${kind}.zz_use`, ...(buttons && { commands: { buttons } }) };
      card.setConfig({ type: "custom:tangram-card", tangram: `std_${kind}`, params });
      card.hass = { ...hass, states };
      await new Promise((resolve) => setTimeout(resolve, 400));
      found.push(Math.round(card.getBoundingClientRect().height));
    }
    box.remove();
    return found;
  });
  const [low, high] = heights;
  say(
    high > low && same(heights, [low, high, low, high, low]),
    `taps: a card that becomes another one has its own height: ${heights}`,
  );
  await page.close();
};

/** The sub-buttons of a heading end where those of the cards under it do, whatever the padding. */
const headingEnds = async () => {
  const page = await open("/tangram-studio");
  const got = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const sub_buttons = [{ icon: "mdi:power", tap_action: { action: "more-info" } }];
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:0;left:0;z-index:9999;width:400px";
    document.body.append(box);
    const found = [];
    for (const [heading_style, dir, style] of [
      ["title", "ltr", ""],
      ["subtitle", "ltr", ""],
      ["title", "rtl", ""],
      ["title", "ltr", "--tangram-padding: 14px; --tangram-border-width: 0px"],
    ]) {
      const card = document.createElement("tangram-group");
      card.setConfig({
        type: "custom:tangram-group",
        cards: [
          { type: "heading", heading_style, title: { text: "Hall" }, sub_buttons },
          { type: "button", name: "Lamp", icon: "mdi:lamp", sub_buttons },
        ],
      });
      card.hass = hass;
      const around = document.createElement("div");
      around.dir = dir;
      around.style.cssText = style;
      around.append(card);
      box.replaceChildren(around);
      await new Promise((resolve) => setTimeout(resolve, 400));
      const [over, under] = window.useAll("tgs-sub-button", box).map((one) => {
        const { left, right } = one.getBoundingClientRect();
        return dir === "rtl" ? left : right;
      });
      found.push([over, under]);
    }
    box.remove();
    return found;
  });
  say(
    got.every(([over, under]) => Math.abs(over - under) < 0.5),
    `taps: a heading's sub-buttons end where a card's do: ${got.map((one) => one.join("/"))}`,
  );
  await page.close();
};

/** A stepper that finds its own place is beside the text where there is room, whatever the mode. */
const stepperPlace = async () => {
  const page = await open("/tangram-studio");
  const got = await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const entity = "climate.zz_use";
    const RANGE = 2;
    const SHORT = { friendly_name: "Hall", hvac_modes: ["off", "heat"], preset_modes: ["eco"] };
    const made = (state, features, targets) => ({
      ...hass,
      states: {
        ...hass.states,
        [entity]: {
          ...Object.values(hass.states)[0],
          entity_id: entity,
          state,
          attributes: {
            hvac_modes: ["off", "heat", "heat_cool"],
            current_temperature: 19.5,
            min_temp: 7,
            max_temp: 30,
            supported_features: features,
            ...targets,
          },
        },
      },
    });
    const heat = ["heat", 1, { temperature: 21 }];
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:0;left:0;z-index:9999";
    const card = document.createElement("tangram-card");
    card.setConfig({ type: "custom:tangram-card", tangram: "std_climate", params: { entity } });
    box.append(card);
    document.body.append(box);
    const places = [];
    for (const [width, state] of [
      [300, heat],
      [400, heat],
      [300, heat],
      [400, ["heat", 1 + RANGE, { temperature: 21 }]],
      [400, ["heat_cool", 1 + RANGE, { target_temp_low: 20, target_temp_high: 24 }]],
      [500, ["heat_cool", 1 + RANGE, { target_temp_low: 20, target_temp_high: 24 }]],
      // Two buttons more, and still all of its name and state in full.
      [384, ["heat", 17, { ...SHORT, temperature: 21 }]],
      [384, ["off", 17, { ...SHORT, temperature: 21 }]],
    ]) {
      box.style.width = `${width}px`;
      card.hass = made(...state);
      await new Promise((resolve) => setTimeout(resolve, 300));
      const [stepper] = window.useAll("tgs-stepper", box);
      places.push(stepper.parentElement.matches(".row") ? "beside" : "below");
    }
    box.remove();
    return places;
  });
  const wanted = ["below", "beside", "below", "below", "below", "beside", "beside", "beside"];
  say(same(got, wanted), `taps: a stepper that finds its own place: ${got}`);
  await page.close();
};

/**
 * What a new version of the library does to what people have: a tangram and an input renamed, one
 * retired, and one that is not there at all. The history is put into what this page is sent.
 */
const newVersion = async () => {
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => say(false, `new version: ${error.message} ${where(error)}`));
  const history = {
    tangrams: { zz_use_old: "fan" },
    retired: { cover: "curtain" },
    params: { fan: { zz_fan: "entity" } },
  };
  await page.routeWebSocket(/\/api\/websocket/, (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      const all = [JSON.parse(message)].flat();
      const sent = all.filter((one) => one.type === "event" && one.event?.tangrams);
      for (const one of sent) one.event.history = history;
      socket.send(sent.length ? JSON.stringify(all) : message);
    });
  });
  await page.goto(`${BASE}/tangram-studio`);
  await page.waitForFunction(listed, null, { timeout: 60000 });
  const cover = { type: "entity", required: true };
  for (const definition of [
    { tangram: "zz_use_renamed", extends: "std_zz_use_old", render: { theme: "pill" } },
    { tangram: "zz_use_retired", extends: "std_cover", params: { entity: cover } },
    { tangram: "zz_use_orphan", extends: "std_zz_use_gone" },
  ])
    await call(page, { type: "tangram_studio/save", definition });
  const has = (id) => window.useAll("tangram-studio-app")[0].snapshot.tangrams[id];
  await becomes(page, has, "zz_use_orphan");
  await cardEditor(page, {
    type: "custom:tangram-card",
    tangram: "zz_use_old",
    params: { zz_fan: "sun.sun" },
  });
  const got = await page.evaluate(() => {
    const { tangrams } = window.useAll("tangram-studio-app")[0].snapshot;
    const [editor] = window.useGiven;
    const root = editor.shadowRoot ?? editor;
    const found = {
      renamed: tangrams.zz_use_renamed.problem ?? "",
      orphan: tangrams.zz_use_orphan.problem ?? "",
      said: window
        .useAll("[role=status]", root)
        .map((one) => one.textContent.trim().replace(/\s+/g, " "))
        .join(" "),
      tangram: window.useAll(".chosen .words > span", root)[0]?.textContent.trim(),
    };
    editor.parentElement.remove();
    window.useGiven = [];
    return found;
  });
  say(!got.renamed, `saving: what extends an old name follows it: ${got.renamed}`);
  say(Boolean(got.orphan), "saving: what extends nothing is said to");
  say(
    got.tangram === "fan" && got.said.includes("zz_fan is now entity"),
    `saving: a card's editor shows the names of now: ${got.tangram}, ${got.said}`,
  );
  const list = page.locator("tgs-list-page");
  const search = list.locator("input[type=search]");
  const choose = async (id) => {
    await search.fill(id.replaceAll("_", " "));
    await list.locator(`button.name[data-id="${id}"]`).click();
    await settle(page, 300);
  };
  await choose("zz_use_retired");
  await list.getByRole("button", { name: "Keep as my own" }).click();
  await page.waitForFunction(editorReady);
  const alone = await becomes(
    page,
    (id) => {
      const { definition } = window.useAll("tangram-studio-app")[0].snapshot.tangrams[id];
      return !definition.extends && definition.render?.type;
    },
    "zz_use_retired",
  );
  say(alone, "saving: a retired one kept is whole, and extends nothing");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kept.png` });
  await page.goto(`${BASE}/tangram-studio`);
  await page.waitForFunction(listed, null, { timeout: 60000 });
  await choose("zz_use_orphan");
  await list.getByRole("button", { name: "Base it on" }).click();
  await list
    .locator("ha-dropdown-item", { hasText: /^\s*fan\s*$/ })
    .first()
    .click();
  const based = await becomes(
    page,
    (id) => {
      const { definition, problem } = window.useAll("tangram-studio-app")[0].snapshot.tangrams[id];
      return definition.extends?.endsWith("fan") && !problem;
    },
    "zz_use_orphan",
  );
  say(based, "saving: one whose original is gone can be based on another");
  await clear(page);
  await page.close();
};

/** From a card's own editor: another tangram made from its own, and the original left for `light`. */
const fromCard = async () => {
  const page = await open("/tangram-studio", listed);
  const given = () => page.evaluate(() => window.useSaved);
  const edit = async (tangram) => {
    await cardEditor(page, {
      type: "custom:tangram-card",
      tangram,
      params: { entity: "sun.sun", name: "a" },
    });
    await page.evaluate(() => {
      window.useSaved = undefined;
      window.useGiven[0].addEventListener("config-changed", (event) => {
        window.useSaved = event.detail.config;
      });
    });
  };
  await edit("light");
  const button = (name) => page.getByRole("button", { name });
  say(await button(/^Change light everywhere/).isVisible(), "card editor: light can be changed");
  await button("Make another from it").click();
  const name = page.locator("tangram-card-editor ha-dialog ha-input input");
  await name.fill("light");
  say(await button("Create").isDisabled(), "card editor: a name that is taken makes nothing");
  await name.fill("zz use hall");
  await name.press("Enter");
  await button("Change zz_use_hall everywhere").waitFor();
  const made = await given();
  say(
    made?.tangram === "zz_use_hall" && made.params.name === "a",
    `card editor: the card takes the one made, with its inputs: ${JSON.stringify(made)}`,
  );
  const base = await page.evaluate(
    () => window.useAll("tangram-studio-app")[0].snapshot.tangrams.zz_use_hall?.definition.extends,
  );
  say(base === "light", `card editor: the one made follows light: ${base}`);
  await page.evaluate(() => window.useGiven[0].parentElement.remove());
  await edit("std_light");
  await button(/^Use light/).click();
  const followed = await given();
  say(followed?.tangram === "light", "card editor: a card with the original can take light");
  await clear(page);
  await page.close();
};

const jobs = [
  ["taps menus", menus],
  ["taps stepper's place", stepperPlace],
  ["taps narrow number", narrowNumber],
  ["taps heading ends", headingEnds],
  ["taps becomes another", becomesAnother],
  ["taps menus by keys", byKeys],
  ["taps lock codes", lockCodes],
  ["saving", saving],
  ["loading", lateApp],
  ["loading pictures", pictures],
  ["loading once", once],
  ["moving", moving],
  ["shapes", shapes],
  ["cards inside", cardsInside],
  ["cards inside in the Studio", cardsInsideStudio],
  ["over a tint", overTint],
  ["css", customCss],
  ["loading badges", badgeBar],
  ["loading counting", counting],
  ["loading picker", picker],
  ["stops", stops],
  ["typing", clearing],
  ["typing switches", switching],
  ...typing,
  ...(!only || "taps".includes(only)
    ? (await untapped()).map(([id, variants]) => ["taps", () => tapped(id, variants)])
    : []),
];

const todo = jobs.filter(([name]) => !only || name.includes(only));
// On its own and first: it changes a tangram that the others look at.
if (!only || "saving standard".includes(only)) {
  try {
    await standards();
    await picked();
    await told();
  } catch (error) {
    say(false, `saving standard: ${brief(error)}`);
  }
}
// On its own too: it takes away what the others save, and they take away what it saves.
if (!only || "new version, card editor".includes(only)) {
  try {
    await newVersion();
    await fromCard();
  } catch (error) {
    say(false, `new version, card editor: ${brief(error)}`);
  }
}
// On its own too: a hold is a matter of time, which other pages at work would take from it.
if (!only || "taps no harm".includes(only)) {
  try {
    await noHarm();
  } catch (error) {
    say(false, `taps no harm: ${brief(error)}`);
  }
}
await some(
  Number(process.env.USE_TABS ?? 5),
  todo.map(([name, run]) => async () => {
    try {
      await run();
    } catch (error) {
      say(false, `${name}: ${brief(error)}`);
    }
  }),
);
await browser.close();
console.log(`${done} things tried, ${wrong.length} wrong`);
if (wrong.length || !done) process.exitCode = 1;
