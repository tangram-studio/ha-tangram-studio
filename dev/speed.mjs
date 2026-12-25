// Speed check: switching to a view of 102 tangram cards, as the trial's Overview (finding 55). The
// dev dashboard's Speed view is three `column` section tangrams of 34 cards each, the cards made by
// the section strategy; its "Speed, Home Assistant" view has the same 102 cards as Home Assistant's
// own (tiles and headings, the same entities). The page opens on another view, then switches as a
// tab press does, with the CPU slowed 4x, as a phone. For each view it takes the time to the first
// card shown, the time until every card is shown, and the longest frame (the longest the page went
// without drawing), and compares ours with Home Assistant's from the same run, so the limits hold
// on any machine, CI's included. On the dev machine, 2026-12-08: 0.1.6 showed nothing for 13.7 s.
//
//   node dev/speed.mjs        exit 1 if any of ours is over its limit
//
// It needs what dev/screens.mjs needs: the dev Home Assistant running with a fresh build, the login
// in dev/config/.dev-login, and a Chromium for playwright-core (`CHROMIUM=/path/to/chrome`).
import { chromium } from "playwright-core";
import { BASE, login, withoutGlobalTheme } from "./login.mjs";
import { DASHBOARD, once } from "./unchanged.mjs";

const passed = await once("speed", {
  ...DASHBOARD,
  data: ["custom_components/tangram_studio/shipped", "dev/config/dashboards", "dev/config/tangram"],
});

const CARDS = 102;
const RUNS = 3;
/** 4x slower than this machine, near a phone. Limits are for the median of the runs. */
const SLOWDOWN = 4;
/**
 * At most this many times Home Assistant's own time to show every card. About a fifth above the
 * worst of 28 CI runs (2026-12-10: first 1.06, frame 1.13, all 2.91), which differ that much on the
 * same code: what they catch is a real slowdown, as 0.1.6's 13.7 s, not the runners' noise. The
 * frame's went from 1.5 to 1.6 (2026-12-21): sub-buttons that move below a name with less than
 * 72px beside them take a second layout of their card.
 */
const LIMITS = { first: 1.25, frame: 1.6, all: 3.5 };

const VIEWS = {
  ours: { path: "speed", what: "Tangram Studio's" },
  theirs: { path: "speed-ha", what: "Home Assistant's" },
};

const tokens = await login();
const browser = await chromium.launch({
  ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }),
});

/** One switch to a view: what it took, in ms. */
async function measure(path) {
  const context = await browser.newContext({
    viewport: { width: 400, height: 900 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    await context.addInitScript((tokens) => {
      localStorage.hassTokens = JSON.stringify(tokens);
    }, tokens);
    // The defaults, as in CI: not the global theme the instance was last given.
    await context.addInitScript(withoutGlobalTheme);
    const page = await context.newPage();
    await page.goto(`${BASE}/tangram-dev/home-replica`);
    await page.waitForFunction(() => document.querySelector("home-assistant")?.hass?.states, null, {
      timeout: 30000,
    });
    // Everything loaded and drawn once, as when a person has been on the dashboard a while.
    await page.waitForTimeout(8000);
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOWDOWN });
    return await page.evaluate(
      ({ CARDS, path }) =>
        new Promise((done) => {
          const frames = [];
          // A frame held up by work, however it was split into tasks.
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) frames.push(entry);
          }).observe({ type: "long-animation-frame" });
          const deep = (root, selector, found = []) => {
            for (const element of root.querySelectorAll("*")) {
              if (element.matches(selector)) found.push(element);
              if (element.shadowRoot) deep(element.shadowRoot, selector, found);
            }
            return found;
          };
          const drawn = (element) => !!element && element.getBoundingClientRect().height > 0;
          // The view's own cards: the view it starts on has cards of both kinds.
          const cards =
            path === "speed"
              ? () =>
                  deep(document, "tangram-section-card")
                    .filter((card) => card.config?.tangram === "column")
                    .filter((card) => drawn(card.shadowRoot?.querySelector("tgs-frame")))
              : () =>
                  deep(document, "hui-view")
                    .filter((view) => view.lovelace?.config?.views?.[view.index]?.path === path)
                    .flatMap((view) => deep(view, "hui-tile-card, hui-heading-card"))
                    .filter(drawn);
          const start = performance.now();
          let first;
          // Home Assistant's own navigation, as its view tabs use.
          history.pushState(null, "", `/tangram-dev/${path}`);
          window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
          const look = () => {
            const count = cards().length;
            // Read in a frame, so it was drawn in this one.
            if (count && first === undefined) first = performance.now() - start;
            if (count >= CARDS) {
              const all = performance.now() - start;
              // Entries arrive after their frame: wait for the last ones.
              setTimeout(() => {
                const during = frames.filter((entry) => entry.startTime >= start - 50);
                const frame = Math.max(0, ...during.map((entry) => entry.duration));
                done({ first, all, frame, count });
              }, 500);
            } else if (performance.now() - start > 120000) {
              done({ first, all: NaN, frame: NaN, count });
            } else requestAnimationFrame(look);
          };
          requestAnimationFrame(look);
        }),
      { CARDS, path },
    );
  } finally {
    await context.close();
  }
}

const results = { ours: [], theirs: [] };
try {
  for (let run = 0; run < RUNS; run++) {
    for (const [key, { path, what }] of Object.entries(VIEWS)) {
      const measured = await measure(path);
      results[key].push(measured);
      console.log(
        `run ${run + 1}, ${what}: first card ${Math.round(measured.first)} ms, all ${measured.count} cards ${Math.round(measured.all)} ms, longest frame ${Math.round(measured.frame)} ms`,
      );
    }
  }
} finally {
  await browser.close();
}

const median = (key, which) =>
  results[which].map((result) => result[key]).sort((a, b) => a - b)[RUNS >> 1];
const theirs = median("all", "theirs");
let failed = 0;
for (const [key, what] of [
  ["first", "first card shown"],
  ["frame", "longest frame"],
  ["all", "every card shown"],
]) {
  const value = median(key, "ours");
  const limit = LIMITS[key] * theirs;
  const ok = value <= limit;
  if (!ok) failed++;
  console.log(
    `${ok ? "ok  " : "OVER"} ${what}: ${Math.round(value)} ms (limit ${LIMITS[key]}x Home Assistant's every card shown, ${Math.round(limit)} ms)`,
  );
}
console.log(
  `Home Assistant's own cards: every card shown in ${Math.round(theirs)} ms. At ${SLOWDOWN}x slower, the median of ${RUNS} runs`,
);
const ok = !failed && Number.isFinite(theirs);
if (ok) passed();
process.exit(ok ? 0 : 1);
