#!/usr/bin/env node
// Checks that the Themes page's preview shows every theme variable: each one, set to a value of
// its own on the preview, changes what is painted, with the parts as drawn or with a menu, the
// volume panel or the pop-up opened, the Press button pointed at, or the focus on a part (src/studio/theme-gallery.ts says which).
//
// It needs what dev/screens.mjs needs: the dev Home Assistant running with a fresh build, the login
// in dev/config/.dev-login, and a Chromium for playwright-core (`CHROMIUM=/path/to/chrome`).
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { BASE, login } from "./login.mjs";
import { alike } from "./png.mjs";
import { once } from "./unchanged.mjs";

const passed = await once("theme-gallery", {
  draws: ["src/studio/theme-sample.ts", "src/studio/pieces.ts", "src/tangram/themes.ts"],
});

// Not to be seen in a picture: a theme sets the first for its other variables to refer to and no part
// reads it (theming.test.ts); the others say how parts move, which dev/use.mjs checks (`moving`).
const FOR_THEMES = ["accent-color", "motion-speed", "motion-strength"];

const source = readFileSync(new URL("../src/tangram/themes.ts", import.meta.url), "utf8");
const groups = source.slice(
  source.indexOf("THEME_GROUPS"),
  source.indexOf("export const THEME_VARIABLES"),
);
const variables = [...groups.matchAll(/"([a-z0-9-]+)"/g)]
  .map((m) => m[1])
  .filter((name) => !FOR_THEMES.includes(name));

/** Two values unlike any default, by what the variable takes (as variableKind in themes.ts). */
function valuesOf(name) {
  if (name.endsWith("color") || name.endsWith("background") || name === "picture-overlay")
    return ["rgb(255, 0, 255)", "rgb(0, 255, 0)"];
  if (name === "nav-bar-shadow") return ["0 0 0 9px rgb(255, 0, 255)", "none"];
  if (name === "box-shadow" || name === "on-shadow") return ["0 0 0 9px rgb(255, 0, 255)", "none"];
  if (name.endsWith("filter")) return ["invert(1)", "none"];
  if (name.endsWith("-opacity")) return ["13%", "100%"];
  if (name.endsWith("-weight")) return ["100", "900"];
  if (name.endsWith("-factor")) return ["0.3", "1.5"];
  if (name.endsWith("-style")) return ["italic", "normal"];
  return ["37px", "3px"];
}

// What opens the rest, each found in the preview's parts and pressed.
const OPENS = ["menu", "volume panel", "pop-up", "Press button", "focus"];

/** In the page: the element to press to open `what`. */
function opener(previews, what) {
  const found = [];
  const walk = (node) => {
    for (const element of node.querySelectorAll("*")) {
      found.push(element);
      if (element.shadowRoot) walk(element.shadowRoot);
    }
  };
  walk(previews);
  if (what === "menu") {
    const sub = found.find(
      (e) => e.localName === "tgs-sub-button" && e.shadowRoot?.querySelector("ha-icon.arrow"),
    );
    return sub?.shadowRoot.querySelector("button") ?? null;
  }
  if (what === "volume panel") {
    const sub = found.find(
      (e) => e.localName === "tgs-sub-button" && /volume/.test(e.config?.icon ?? ""),
    );
    return sub?.shadowRoot.querySelector("button") ?? null;
  }
  if (what === "focus") {
    return found.find((e) => e.matches?.(".surface[role=button]")) ?? null;
  }
  if (what === "Press button") {
    return found.find((e) => e.matches?.("button.press")) ?? null;
  }
  const popup = found.find((e) => e.localName === "tgs-popup");
  return popup?.shadowRoot.querySelector(".bar button") ?? null;
}

/** Tabs at once; each keeps a tall page in memory, so GALLERY_TABS=1 where there is little. */
const TABS = Number(process.env.GALLERY_TABS) || 2;

const tokens = await login();
const browser = await chromium.launch({
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});
let failed = 0;
try {
  const context = await browser.newContext({
    viewport: { width: 1400, height: 9000 },
    reducedMotion: "reduce",
    colorScheme: "light",
  });
  await context.addInitScript((t) => (localStorage.hassTokens = JSON.stringify(t)), tokens);
  // A media player's progress follows the clock; a fixed clock keeps the pictures still. Set once,
  // before the tabs: it is the context's, and two tabs setting it at once can find it half made.
  await context.clock.setFixedTime(new Date("2026-12-01T12:00:00Z"));
  /** A tab of its own: which of some variables change what is painted, with `what` open. */
  const tab = async () => {
    const page = await context.newPage();
    const fresh = async () => {
      await page.goto(`${BASE}/tangram-studio/_themes`);
      await page
        .locator("tgs-themes-page button.name", { hasText: "Tile" })
        .click({ timeout: 30000 });
      await page.locator("tgs-themes-page .previews tgs-frame").first().waitFor({ timeout: 30000 });
      await page.waitForTimeout(3000);
      const handle = await page.locator("tgs-themes-page .previews").elementHandle();
      await handle.evaluate((e) => {
        e.style.maxHeight = "none";
        e.style.position = "static";
      });
      return handle;
    };
    /** The preview alone, which is all a variable is set on; the whole page once something is open. */
    let clip;
    const shot = async () => {
      await page.waitForTimeout(150);
      return page.screenshot({ animations: "disabled", ...(clip && { clip }) });
    };
    /** Every part draws itself again, which is all most of those need that a variable left changed. */
    const redrawn = (handle) =>
      handle.evaluate((e) => {
        const visit = (node) => {
          for (const one of node.querySelectorAll("*")) {
            one.requestUpdate?.();
            if (one.shadowRoot) visit(one.shadowRoot);
          }
        };
        visit(e);
      });
    /** Sets a variable on the preview; what it was, to put back (the page keeps each at its default). */
    const set = (handle, name, value) =>
      handle.evaluate(
        (e, [n, v]) => {
          const before = e.style.getPropertyValue(n);
          e.style.setProperty(n, v);
          return before;
        },
        [`--tangram-${name}`, value],
      );

    /** The page drawn afresh, with `what` opened if given; the preview's element. */
    const drawn = async (what) => {
      const handle = await fresh();
      if (!what) return handle;
      const button = await handle.evaluateHandle(opener, what);
      if (!(await button.evaluate((e) => !!e))) return undefined;
      // The Press button shows its corners only while pointed at.
      if (what === "Press button") {
        // What is still being drawn can move it from under the pointer: then once more.
        for (let i = 0; i < 5; i++) {
          await button.asElement().hover();
          await page.waitForTimeout(500);
          if (await button.evaluate((e) => e.matches(":hover"))) break;
        }
      } else if (what === "focus") {
        // The ring shows only for the keyboard: Tab moves on from a part focused by the script.
        await button.asElement().focus();
        await page.keyboard.press("Tab");
      } else await button.asElement().click();
      await page.waitForTimeout(800);
      return handle;
    };

    /**
     * The variables that change what is painted, each against a picture taken just before it. A part
     * that does not draw again when a variable goes (a sub-button's tint, stepped from its card's)
     * can leave the picture changed: then it is drawn afresh before the next, the page too if need be.
     *
     * With `few`, most of them are expected to change nothing: they are set together first, and only
     * a half that changes something is looked through. One that is found is still found on its own.
     */
    const changing = async (what, names, few = false) => {
      clip = undefined;
      let handle = await drawn(what);
      if (!handle) return undefined;
      if (!what) clip = await handle.boundingBox();
      let base = await shot();
      if (!base.equals(await shot())) throw new Error(`the preview does not keep still (${what})`);
      /** Whether these, all at their first or second value, change the picture. */
      const change = async (some, at) => {
        const before = [];
        for (const name of some) before.push(await set(handle, name, valuesOf(name)[at]));
        const differs = !base.equals(await shot());
        for (const [index, name] of some.entries()) await set(handle, name, before[index]);
        if (base.equals(await shot())) return differs;
        await redrawn(handle);
        const back = await shot();
        // Edges can come out a shade otherwise once redrawn. The next one is held against the picture
        // as it is now, so that what is left never counts as its change.
        if (base.equals(back) || (alike(base, back) && back.equals(await shot()))) {
          base = back;
          return differs;
        }
        if (process.env.VERBOSE) console.log(`drawn afresh after ${some}`);
        handle = await drawn(what);
        base = await shot();
        return differs;
      };
      const either = async (some) => (await change(some, 0)) || (await change(some, 1));
      const among = async (some) => {
        if (!some.length || !(await either(some))) return [];
        if (some.length === 1) return some;
        const half = Math.ceil(some.length / 2);
        return [...(await among(some.slice(0, half))), ...(await among(some.slice(half)))];
      };
      if (few) return among(names);
      const shown = [];
      for (const name of names) {
        // A picture can be taken before a busy browser has drawn: nothing seen is looked at again.
        const seen =
          (await either([name])) || (await page.waitForTimeout(500), await either([name]));
        if (seen) shown.push(name);
      }
      return shown;
    };
    return changing;
  };
  const tabs = await Promise.all(Array.from({ length: TABS }, tab));

  /** The settings that the page says shape the pieces it draws, by its own measure (pieces.ts). */
  const inspected = async () => {
    const page = await context.newPage();
    await page.goto(`${BASE}/tangram-studio/_themes`);
    await page
      .locator("tgs-themes-page button.name", { hasText: "Tile" })
      .click({ timeout: 30000 });
    await page.locator("tgs-themes-page .previews tgs-frame").first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(3000);
    const found = await page.locator("tgs-themes-page tgs-pieces").evaluateAll((pickers) => {
      const names = new Set();
      const heard = ({ detail }) => {
        for (const name of [...detail.shaping.theme, ...Object.keys(detail.shaping.card)])
          names.add(name);
      };
      for (const picker of pickers) {
        picker.addEventListener("piece-picked", heard);
        for (const piece of picker.look()) picker.pick(piece);
        picker.removeEventListener("piece-picked", heard);
      }
      return [...names];
    });
    await page.close();
    return found;
  };
  const said = await inspected();

  // A variable no part reads must change nothing, or the check could not say no.
  if ((await tabs[0](undefined, ["no-such-variable"])).length)
    throw new Error("a variable no part reads changed the picture");
  let left = [...variables];
  /** The answers of `ask` for each of some, as tabs come free, in order. */
  const shared = async (some, ask) => {
    const answers = [];
    let next = 0;
    await Promise.all(
      tabs.map(async (changing) => {
        while (next < some.length) {
          const at = next++;
          answers[at] = await ask(changing, some[at]);
        }
      }),
    );
    return answers;
  };
  const parts = tabs.map((_, at) => left.filter((_, index) => index % TABS === at));
  const drawnShown = (await shared(parts, (changing, names) => changing(undefined, names))).flat();
  console.log(`as drawn: ${drawnShown.length} of ${variables.length}`);
  left = left.filter((name) => !drawnShown.includes(name));
  const opened = await shared(OPENS, (changing, what) => changing(what, left, true));
  for (const [index, shown] of opened.entries()) {
    const what = OPENS[index];
    if (!shown) {
      console.log(`FAIL ${what}: nothing to press to open it`);
      failed++;
      continue;
    }
    left = left.filter((name) => !shown.includes(name));
    console.log(
      `with the ${what} ${{ "Press button": "pointed at", focus: "on a part" }[what] ?? "open"}: ${shown.join(", ") || "nothing more"}`,
    );
  }
  // What a press on a piece lists is what the pictures show: none missing, and none too many. The
  // pointer is on the piece then, so what shows on the Press button only while pointed at counts.
  const pointed = opened[OPENS.indexOf("Press button")] ?? [];
  const unsaid = drawnShown.filter((name) => !said.includes(name));
  const unseen = said.filter((name) => !drawnShown.includes(name) && !pointed.includes(name));
  if (unsaid.length || unseen.length) {
    failed++;
    if (unsaid.length) console.log(`FAIL no piece says it is shaped by ${unsaid.join(", ")}`);
    if (unseen.length)
      console.log(`FAIL a piece says so, and nothing is seen: ${unseen.join(", ")}`);
  } else console.log("ok   the pieces say what shapes them");
  // Set together, one may hide another: what is still left is tried one by one before it counts.
  for (const what of [undefined, ...OPENS]) {
    if (!left.length) break;
    const shown = (await tabs[0](what, left)) ?? [];
    left = left.filter((name) => !shown.includes(name));
    if (shown.length) console.log(`one by one, ${what ?? "as drawn"}: ${shown.join(", ")}`);
  }
  if (left.length) {
    failed++;
    console.log(`FAIL not shown: ${left.join(", ")}`);
  } else console.log("ok   every theme variable shows in the preview");
} finally {
  await browser.close();
}
if (!failed) passed();
process.exit(failed ? 1 : 0);
