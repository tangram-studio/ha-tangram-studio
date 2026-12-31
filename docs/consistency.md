# Consistency

What every new component, option, command, standard tangram and theme must have. Each rule has a check that fails
when it is broken, so the list grows as new requirements are found (2026-12-08): add the rule
here and its check in `src/consistency.test.ts`, or the test file named.

## Checked by the unit tests (`npx vitest run`)

| Rule | Where |
|---|---|
| Each component type and each block (`slider`, `menu`, `stepper`, `commands`) has its table of options in the docs: a mark, `<!-- options: button -->`, which the site fills in from the schema and `src/schema/help.ts` | `src/consistency.test.ts` |
| Each table has one row for each option, with what it takes and what it is when left out | `src/schema/tables.test.ts` |
| Each command (`src/schema/commands.ts`) is named under "Command options" | `src/consistency.test.ts` |
| Each component type can be started in the Studio, and what it starts with is valid | `src/consistency.test.ts` |
| Each standard tangram (`shipped/tangrams/`) has a `description`, which the card picker and the Studio's list show | `src/consistency.test.ts` |
| Each standard tangram (`shipped/tangrams/`) has pictures in `dev/screens/` | `src/consistency.test.ts` |
| Each standard tangram is a valid tangram named after its file, and each of its variants resolves | `src/tangram/shipped.test.ts` |
| Each shipped theme (`shipped/themes/`) is in the Themes table of `docs/theming.md` | `src/consistency.test.ts` |
| The integration's brand images (`brand/icon.png` 256 px and `icon@2x.png` 512 px, which the Marketplace's brands check needs) are there | `src/consistency.test.ts` |
| `docs/theme-variables.md` lists every `--tangram-*` variable the components read, and no others; "Style" marks exactly the ones a `style` block sets | `src/components/theming.test.ts` |
| The Studio's theme groups hold exactly the variables `docs/theme-variables.md` lists, under its headings; every shipped theme reads | `src/tangram/themes.test.ts` |
| The style form offers every style option; the button form every button option | `src/editor/forms.test.ts` |
| Each component type has options in the editor, each once, and each can be made a parameter | `src/editor/component-form.test.ts` |
| Each option says what it does (`src/schema/help.ts`), in one short sentence: the text the editors show and the published schema has | `src/schema/help.test.ts` |
| The published JSON Schemas take every standard and test tangram and every example in the docs, and refuse mistakes | `src/schema/json-schema.test.ts` |
| From 1.0, a renamed option has an entry in `RENAMED` (`src/schema/deprecated.ts`) until the next major version, from a name the component no longer takes to one it does | `src/schema/deprecated.test.ts` |
| From 1.0, no tangram, input, slot or variant of the library, theme, theme variable or component option goes away before the next major version: `dev/names.txt` is compared with the last release's | `src/names.test.ts` |
| From 1.0, no tangram of the library draws another component at its root before the next major version: people's changes are laid over its options | `src/names.test.ts` |
| A default of an input or an option changes only on purpose: each is written in `dev/names.txt`, and a change of one is in the release note. From 1.0, none of a component's does before the next major version | `src/names.test.ts` |
| From 1.0, a tangram or theme of the library that looks or works another way is kept as it was for those who use it (`shipped/before/`), or is a fix: `dev/shipped.txt` holds a fingerprint of each | `src/kept.test.ts`, `tests/test_kept.py` |
| What the library renamed (`shipped/history.yaml`) is followed by cards and by people's own tangrams, and names what there is | `src/tangram/history.test.ts`, `src/names.test.ts` |

## Checked by the Python tests (`.venv/bin/pytest`)

| Rule | Where |
|---|---|
| Every websocket command but `subscribe` refuses a user who is not an admin | `tests/test_guards.py` |
| A rename and the Studio's usage list look for the same tangram types | `tests/test_guards.py` |

## Checked against Home Assistant (dev Home Assistant; all also in CI's `ha` job, the pictures only on the latest release)

| Rule | Where |
|---|---|
| Each part matches the value measured on Bubble Card or Home Assistant's own card, in light and dark mode | `dev/parity.mjs` |
| Every part of Home Assistant's frontend not promised to custom cards goes through an adapter, listed on the Studio's Compatibility page | `dev/adapters.mjs` |
| A changed picture of a standard or test tangram is looked at before it is accepted | `dev/screens.mjs` |
| A view of 102 tangram cards, at 4x slower CPU, measured against the same cards as Home Assistant's own in the same run: its first card shown within 1.25 times Home Assistant's time to show all of theirs, never 1.6 times that without drawing, and every card within 3.5 times that | `dev/speed.mjs` |
| Every line of text of the standard tangrams reaches 4.5:1 in every shipped theme (3:1 in Pill's dark mode, whose colours are strong on purpose, and for white in a sub-button tinted with its blue), and 7:1 with the site's `high_contrast` over every look, Glass over a busy picture too, in light and dark | `dev/contrast.mjs` |
| Every text field of the Studio and the card editors keeps what is typed while states change; every variant of every standard tangram, tapped on and off, stops moving, keeps its place and comes back the same; a variant, a theme and an import are saved as made, and what is wrong with them is said; a standard tangram changed is changed wherever it is used, and stores only the change; what a new version of the library renamed, retired or dropped still works or can be mended | `dev/use.mjs` |
| A shipped tangram that gathers what can be switched leaves a device's settings out | `src/tangram/shipped.test.ts` |
| An element is defined through `src/define.ts`, so that an update loaded into an open tab does not stop | `src/consistency.test.ts` |
| The Themes page's preview shows every theme variable: each one, set alone, changes what it paints, as drawn or with a menu, the volume panel or the pop-up open, or the Press button pointed at; a variable no part reads changes nothing | `dev/theme-gallery.mjs` |

## By hand, until a check exists

- A new option, component or theme variable gets a line in the release note.
- A colour is a theme variable, not a written-out value (see [Theming](theming.md)).
- After changing the icon, `brand/icon.svg`, run `node dev/brand.mjs` to make the brand images again.
