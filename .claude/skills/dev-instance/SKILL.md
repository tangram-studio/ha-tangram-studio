---
name: dev-instance
description: Use for anything checked on the development Home Assistant - starting it, logging the dev scripts in, reloading test tangrams, and running screens, parity, theme-gallery, adapters, speed, live-snapshot and studio-shots in the right order.
---

# The development Home Assistant

The checks that draw something run against a real Home Assistant: the one in `dev/config/`, started
from this repository. It is throwaway and listens on 127.0.0.1:8123 only. Never point a dev script
at a real home's Home Assistant (`HA_URL` is for another throwaway instance, such as CI's).

## Starting it

1. `npm run build` (or `npm run watch` in another terminal): the instance serves
   `custom_components/tangram_studio/frontend/`, so it draws the last build.
2. `npm run hass`. The first start takes a minute or two; it is ready when
   `curl -sf http://127.0.0.1:8123/` answers.
3. A fresh instance: create a user in the browser, add the integration (Settings → Devices &
   services → Add integration → Tangram Studio), and write that user's login into
   `dev/config/.dev-login`, git-ignored, as two lines:

   ```text
   username=...
   password=...
   ```

   Never print it, and never commit it.

The scripts log in with `dev/login.mjs`, which reads that file. Playwright's Chromium is used; set
`CHROMIUM=/path/to/chrome` if playwright-core cannot find one.

## Before the checks

- **Build first.** Every check draws the last `npm run build`; `npm run build:live` too before
  `dev/live-snapshot.mjs`.
- **Reload after editing test or shipped tangrams and themes.** The instance does not reread
  `dev/config/tangram/*.yaml` or `custom_components/tangram_studio/shipped/` by itself. The checks that remember what they passed with (below) reload it first; before any
  other, call the integration's reload service:

  ```sh
  node --input-type=module -e '
  import { login } from "./dev/login.mjs";
  const { access_token } = await login();
  const r = await fetch("http://127.0.0.1:8123/api/services/tangram_studio/reload",
    { method: "POST", headers: { Authorization: `Bearer ${access_token}` } });
  console.log("reload", r.status);'
  ```

## The checks, in order

| Script | What it says | Gate |
|---|---|---|
| `node dev/parity.mjs` | Each part measured against Bubble Card's or Home Assistant's own, light and dark | Every line `ok` |
| `node dev/adapters.mjs` | Every Home Assistant internal used goes through an adapter | Exit 0 |
| `node dev/theme-gallery.mjs` | Every theme variable changes what the Themes page paints | Exit 0 |
| `node dev/contrast.mjs` | Every text of the standard tangrams at 4.5:1 in every shipped theme but Bubble Card's; reads the files, not the instance | Exit 0 |
| `node dev/use.mjs` | Types, taps and saves as a person does, with motion on and states changing; `typing`, `taps` or `saving` alone; `VERBOSE=1` lists what was tried | Exit 0 |
| `node dev/speed.mjs` | 102 cards at 4x slower CPU against Home Assistant's own cards | Exit 0; the limits are in `docs/consistency.md` |
| `node dev/screens.mjs` | Every variant of every test and standard tangram, light and dark, and the states panel's made-up states, against `dev/screens/` | "unchanged", or each changed picture looked at |
| `node dev/live-snapshot.mjs` | What the site's live examples need from Home Assistant | Exit 0; commit what it rewrites |
| `node dev/together.mjs` | The comparison pages' "Using them together" examples, drawn with the other library's real card | Every line `ok`; look at what changed |
| `node dev/studio-shots.mjs` | The Studio pictures in `site/public/studio/` | Exit 0; look at what changed |

CI runs the first five against the oldest supported release, the latest and the one before, and
screens against the latest. Screens draws with DejaVu only (`dev/fonts.conf`), so its pictures are
the same here and in CI.

## What passed before is skipped

`parity`, `theme-gallery`, `contrast`, `speed`, `screens` and the taps of `use` remember in
`dev/.unchanged/` (git-ignored) what they last passed with: the code they draw with, their own
script, the tangrams and themes, the pictures and Home Assistant's version (`dev/unchanged.mjs`).

- What is exactly the same is skipped, and the check says so. `--all` runs everything, as CI does.
- `screens` and the taps go tangram by tangram: a change to one draws that one and those that name
  it. Two are always drawn, to notice when the Studio's page around the preview changes a picture;
  then every tangram is.
- They stop when the build is older than the sources.
- A new check that draws with other code says so in its `draws`: what is missing there is skipped
  wrongly.

## Screens

- Pages run in parallel, one per CPU (`SCREENS_WORKERS` where memory is short), and each picture
  is taken once it has settled, not after a fixed wait. Keep it that way: a new step waits for
  what it needs (an element, an icon), never for a number of milliseconds.
- `node dev/screens.mjs std_light tabs` checks only those tangrams; run it while working, the whole
  set before calling a change done.
- A changed picture is written beside its baseline as `NAME.new.png`, with the differing pixels in
  `NAME.diff.png`. Open the new one and look. Only when the change is meant, run
  `node dev/screens.mjs --update NAME`.
- Take the pictures after the last change to CSS: a later change changes them again.

## Parity

- Each check in `CHECKS` is `[what, expected, measure, same]`. A measure that returns a string
  counts as "not measured" and fails: wrap a string result in an array.
- The browser context asks for reduced motion. To measure a transition, switch it with
  `page.emulateMedia({ reducedMotion: "no-preference" })`, and back.
- A new comparison against Home Assistant's own card makes that card with `loadCardHelpers()` on a
  dashboard page and measures both in the same run, as `againstFeatures` does.

## Probes

A probe of your own goes in `dev/` as `.probe-*.mjs`, using `dev/login.mjs` as the scripts do, and
is deleted when done. Put the pictures it takes outside the repository.
