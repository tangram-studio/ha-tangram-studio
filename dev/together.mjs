#!/usr/bin/env node
// The "Using them together" examples of the comparison pages, drawn from the pages themselves with
// the other library's real card, into site/public/together/. Look at each picture that changed.
//
//   node dev/together.mjs             every page
//   node dev/together.mjs mushroom    only this one
//
// It needs what dev/screens.mjs needs, and the network once: each card is fetched from its GitHub
// release, at the version the page is about, and kept in dev/config/www/together/ (git-ignored).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { parse } from "yaml";
import { BASE, login, withoutGlobalTheme } from "./login.mjs";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const PAGES = at("../site/src/content/docs/compare");
const OUT = at("../site/public/together");
const KEPT = at("config/www/together");
/** Each page's card: its repository, the release drawn with, and the element it defines. */
const CARDS = {
  "bubble-card": ["Clooos/Bubble-Card", "v3.4.3", "bubble-card"],
  "button-card": ["custom-cards/button-card", "v7.1.1", "button-card"],
  mushroom: ["piitaya/lovelace-mushroom", "v5.5.1", "mushroom-light-card"],
  "streamline-card": ["brunosabot/streamline-card", "v0.2.2", "streamline-card"],
  "decluttering-card": ["custom-cards/decluttering-card", "v1.0.0", "decluttering-card"],
};

async function source(page) {
  const [repo, version] = CARDS[page];
  const file = join(KEPT, `${page}-${version}.js`);
  try {
    return await readFile(file, "utf8");
  } catch {
    const from = `https://github.com/${repo}/releases/download/${version}/${page}.js`;
    const answer = await fetch(from);
    if (!answer.ok) throw new Error(`${from}: ${answer.status}`);
    const text = await answer.text();
    await mkdir(KEPT, { recursive: true });
    await writeFile(file, text);
    return text;
  }
}

/** A page's example: the tangram, the card that uses it, its states, and the page's templates. */
async function example(page) {
  const text = await readFile(join(PAGES, `${page}.md`), "utf8");
  const section = text.split("\n## Using them together\n")[1]?.split("\n## ")[0];
  if (!section) throw new Error(`${page}.md has no "Using them together"`);
  const blocks = [...section.matchAll(/```yaml\n([\s\S]*?)```/g)].map(([, yaml]) => parse(yaml));
  return {
    tangram: blocks.find((one) => one.render),
    use: blocks.find((one) => one.type === "custom:tangram-card"),
    templates: blocks.find((one) => Object.keys(one).some((key) => key.endsWith("_templates"))),
    states: parse(/<!-- together: ([\s\S]*?) -->/.exec(section)[1]),
  };
}

/** In the page: draws the example on it; what is wrong with it, if anything. */
async function draw({ tangram, use, templates, states, element }) {
  await customElements.whenDefined(element);
  const ha = document.querySelector("home-assistant");
  const deep = (root) =>
    [...root.querySelectorAll("*")].flatMap((e) => [
      e,
      ...(e.shadowRoot ? deep(e.shadowRoot) : []),
    ]);
  const send = (message) => ha.hass.connection.sendMessagePromise(message);
  await send({ type: "tangram_studio/save", definition: tangram });
  if (templates) {
    const root = deep(ha.shadowRoot).find((e) => e.localName === "hui-root");
    root.lovelace = { ...root.lovelace, config: { ...root.lovelace.config, ...templates } };
  }
  const now = new Date().toISOString();
  const made = Object.fromEntries(
    Object.entries(states).map(([entity_id, state]) => [
      entity_id,
      { entity_id, last_changed: now, last_updated: now, context: {}, ...state },
    ]),
  );
  const box = document.createElement("div");
  box.id = "together";
  box.style.cssText =
    "position:fixed;top:0;left:0;z-index:9999;width:440px;box-sizing:border-box;padding:16px;" +
    "background:var(--primary-background-color);color:var(--primary-text-color)";
  // Under Home Assistant's page, where the other cards look for the dashboard they are on.
  ha.shadowRoot.append(box);
  const card = document.createElement(use.type.replace("custom:", ""));
  card.setConfig(use);
  card.hass = { ...ha.hass, states: { ...ha.hass.states, ...made } };
  box.append(card);
  await new Promise((resolve) => setTimeout(resolve, 3500));
  const drawn = deep(box);
  const wrong = drawn
    .filter((e) => /^hui-error|^ha-alert$/.test(e.localName) || e.matches(".error"))
    .map((e) => (e.shadowRoot ?? e).textContent.trim().slice(0, 300));
  if (!drawn.some((e) => e.localName === element)) wrong.push(`no ${element} drawn`);
  return wrong;
}

/** In the page: takes the example's tangram out of the Studio again. */
async function remove(tangram) {
  const { connection } = document.querySelector("home-assistant").hass;
  let snapshot;
  const stop = await connection.subscribeMessage((one) => (snapshot ??= one), {
    type: "tangram_studio/subscribe",
  });
  while (!snapshot) await new Promise((resolve) => setTimeout(resolve, 50));
  await stop();
  const { revision } = snapshot.tangrams[tangram] ?? {};
  if (revision)
    await connection.sendMessagePromise({ type: "tangram_studio/delete", tangram, revision });
}

const only = process.argv.slice(2);
const tokens = await login();
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});
try {
  for (const page of Object.keys(CARDS).filter((one) => !only.length || only.includes(one))) {
    const context = await browser.newContext({
      viewport: { width: 1000, height: 900 },
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
    });
    await context.addInitScript((t) => (localStorage.hassTokens = JSON.stringify(t)), tokens);
    await context.addInitScript(withoutGlobalTheme);
    const tab = await context.newPage();
    const { tangram, ...rest } = await example(page);
    try {
      await tab.goto(`${BASE}/tangram-dev`);
      await tab.waitForFunction(
        () =>
          document.querySelector("home-assistant")?.hass?.states &&
          customElements.get("tangram-card") &&
          customElements.get("hui-view"),
        null,
        { timeout: 30000 },
      );
      await tab.addScriptTag({ content: await source(page), type: "module" });
      // One left by a run that was stopped would be in the way.
      await tab.evaluate(remove, tangram.tangram);
      const wrong = await tab.evaluate(draw, { tangram, ...rest, element: CARDS[page][2] });
      await tab.locator("#together").screenshot({ path: join(OUT, `${page}.png`) });
      for (const one of wrong) console.log(`FAIL ${page}: ${one}`);
      if (wrong.length) process.exitCode = 1;
      else console.log(`ok   ${page}`);
    } finally {
      await tab.evaluate(remove, tangram.tangram);
      await context.close();
    }
  }
} finally {
  await browser.close();
}
