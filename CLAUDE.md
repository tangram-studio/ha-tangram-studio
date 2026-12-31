# Tangram Studio

Instructions for coding agents working in this repository. People start with
[CONTRIBUTING.md](CONTRIBUTING.md), which holds the same rules at more length.

Tangram Studio is a Home Assistant component library built on composition and reuse: components,
tangrams (component blueprints with parameters, slots and variants) and themes, with a Studio panel
inside Home Assistant to build and try them.

## Where things are decided

- **`docs/prd.md`** is the product: intent, user experience and requirements. Questions it leaves
  open (its section 13) are the maintainer's to decide; do not settle one by implementing an answer.
- **`docs/architecture.md`** is the architecture, with its decisions in section 10. A change to it
  is proposed, with evidence, before anything is built on it.
- **`docs/consistency.md`** lists what every new component, option, command, standard tangram and
  theme must have; each rule has a check.

## Fixed facts

| What | Value |
|---|---|
| Distribution | One Home Assistant integration, domain `tangram_studio`, from the Home Assistant Marketplace (`hacs.json`); it also serves the cards and the Studio panel |
| Supported Home Assistant | 2026.10 and later: the floor is `hacs.json`'s `homeassistant`, and CI tests it beside the latest and previous releases |
| Versions | Until 1.0, 0.MAJOR.MINOR: 0.2.3 is MAJOR 2, MINOR 3. Only a MAJOR release may break what works today |
| Licence | AGPL-3.0; contributions are under the CLA in `CLA.md` |
| npm name | Not published to npm; the bare name `tangram` belongs to an unrelated library |

## Map

- `src/schema/components.ts`: every component's options, once. Validation, the editor's forms,
  the JSON Schema and the docs' tables of options (`tables.ts`) are all made from it. `help.ts` says
  what each option does.
- `src/components/`: the parts (Lit). `frame.ts` draws a card around one, `render.ts` maps a type
  to its element; logic that needs no page is in `*-model.ts`, tested on its own.
- `src/cards/cards.ts`: the `custom:tangram-*` cards. `src/editor/`: their editors.
- `src/tangram/`: `resolve.ts` (parameters, slots, `$each`), `extend.ts` (`extends`), `themes.ts` (the theme variables),
  `words.ts` (the library's texts in the user's language, from `src/words/`).
- `src/studio/`: the Studio panel. `src/ha/adapters/`: the only code that reaches Home Assistant's
  internals.
- `custom_components/tangram_studio/`: the integration. `registry.py` reads and writes the YAML,
  `websocket.py` holds its commands, `usage.py` finds tangrams on dashboards.
- `docs/`: `components.md`, `common.md`, `tangrams.md`, `swapping.md`, `filters.md`, `tabs.md`,
  `theming.md`, `theme-variables.md` and `bubble-card.md` become the site through `site/scripts/gather.mjs`.
- `dev/`: the development instance's config, its test tangrams (`dev/config/tangram/`) and their
  pictures (`dev/screens/`), and the checks run against it.

## Checks

A change is done when these pass:

```sh
npm run lint && npm run typecheck && npm test
.venv/bin/ruff check . && .venv/bin/ruff format --check . && .venv/bin/pytest
npm run build && (cd site && npm run build)
```

A change to what is drawn also needs the development instance (skill `dev-instance`):
`dev/parity.mjs`, `dev/theme-gallery.mjs`, `dev/contrast.mjs`, `dev/adapters.mjs`, `dev/speed.mjs` and
`dev/use.mjs` must pass, as in CI. `dev/screens.mjs` must say "unchanged", as CI checks against the latest release, or each
changed picture is looked at before `--update`. Take the pictures after the last change to CSS.

## Invariants

- Home Assistant's internals only through `src/ha/adapters/`.
- A colour or size is a `--tangram-*` variable with a default: in `docs/theme-variables.md`, in
  `THEME_GROUPS`, and shown by the theme gallery. Match Home Assistant or Bubble Card by default; a
  theme can differ.
- Every part works with the keyboard, a screen reader, right-to-left and reduced motion.
- Every websocket command that writes is `require_admin`; a test checks it.
- Tangram YAML takes no tags and at most 256 KB, aliases counted expanded. What the snapshot holds
  goes to every user, so it never carries a path on disk. Files are written only under the
  integration's own folder.
- No `eval`, `new Function` or `unsafeHTML`; templates only through Home Assistant's
  `render_template`.
- `USES` in `usage.py` and the instance types in `src/studio/usage.ts` name the same types; a test
  checks it.
- `std_` names belong to the shipped tangrams; people use and change the plain name (`light`),
  which extends the original (`src/tangram/extend.ts`).
- From 1.0 no name of the library goes away before the next major version: `shipped/history.yaml` keeps
  the old ones and the retired tangrams, and `src/names.test.ts` compares `dev/names.txt` with the last
  release.
- A docs file is read whole, so it stays under 50,000 characters: a large new topic gets a file of
  its own, joined in `gather.mjs` (as `common.md`, `filters.md` and `tabs.md`).
- Before 1.0 no option or name is kept for compatibility: a better design replaces it, and the change
  says what users must change. From 1.0, a library tangram or theme that looks or works another way is
  kept for those who use it: `node dev/keep.mjs` first, unless it is a fix (`src/kept.test.ts`). The documentation site is published with a release, not by a push.
- Prefer composable building blocks over per-card options. Names are short, and Home Assistant's
  where it has one; not another card's for its own sake.
- The development Home Assistant (`npm run hass`) is throwaway and loopback-only; never point the
  dev scripts at a real home's instance.
- Nothing about a contributor's machine, network, home or accounts goes into a tracked file, a
  commit, an issue or a pull request. Never commit secrets: `dev/config/.dev-login` and the
  instance's runtime files are git-ignored.

## Writing

- Terms: tangram (never "blueprint" alone: Home Assistant has its own), part, input (in the code a
  parameter), slot, variant, instance, made-up state.
- UK spelling in prose; option names as Home Assistant spells them (`color`).
- Short plain sentences; say what something does, not how good it is.
- Commit messages: a first line under 72 characters that says what changed, a blank line, then one
  paragraph with the details.
- An option, component or behaviour that users see is documented in the same change.

## Skills

In `.claude/skills/`: `add-component`, `add-standard-tangram`, `dev-instance`, `ha-upgrade`, `release`
and `ux-review`.
