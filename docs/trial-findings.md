# Findings from the trial on Ido's Home Assistant

The trial (`trial-spec.md`) runs on 0.1.0, installed 2026-12-04. The home-assistant session built
five views (102 Overview cards plus Home, Cameras, Alarm, System) by hand-written YAML, learning
only from the site, and never opened the Studio's editor. Its log: home-assistant repo,
`docs/tangram-trial.md`; its tangrams: that repo's `tangram/`.

**Ido, 2026-12-04:** write them down, and fix them all together in one release once every note and
review from the trial is in. Not before. All are in. His decisions of the same day:

- **0.1.1** has every bug, the safety fix, every docs fix, error logging (26) and the theming gaps
  T13 to T19.
- **S19 (themes) is designed before 0.1.1**, so the theming gaps are fixed inside it.
- **Which tangrams ship** is decided now: a proposal of which, and a way to add them, for 0.1.1.
- **The missing features 19 to 25 are all planned,** each a later work stream, not in 0.1.1: media
  and picture; the pop-up's header action and closing on a condition; a stack or group card and a
  width default; a text-input row and a graph in a list's footer. Numbers are the home-assistant session's report; "checked"
means confirmed here in the code, the rest are its claims, to reproduce first.

## Wrong

1. `layout: icon` still draws the name over the icon. `.icon-only` hides `.text`, so something
   else draws it; reproduce with its tangram.
2. Getting started's install steps: the Marketplace's button is **Install**, not Download; no
   restart is asked for; setup runs from its own dialog, so the Add integration step is not needed.
3. The README says "not released yet"; the Marketplace shows it on the install page.
4. No icon in the Marketplace. Ido's design decision.
5. "Set up" stays on the repository page after setup (`single_config_entry`); probably the
   Marketplace's own, check before acting.
6. The pop-up's "Invalid discriminator value" error leaves out `tangram`, which the pop-up page's
   own example uses.

**Safety (from its safety read):** files in `<config>/tangram/` are read with `load_yaml`
(`registry.py:62`), which follows `!include` and `!env_var` (only `!secret` is refused), and what
it reads goes to every logged-in user. Refuse those tags on reading, as on writing. Checked.
**Rename with "update uses"** rewrites the dashboards using the tangram, live ones included: by
design and admin-only, but say so plainly in the docs.

## Unclear or missing in the docs

7. No reference list of parameter types (`entity`, `string`, `icon`, `line`, `number`, `list`) and
   what each takes; an `icon` parameter refuses a value map (`src/tangram/resolve.ts:121`,
   checked).
8. The Button page's "As above" points at options on another page (checked); the Slider and
   Stepper pages say "takes the slider/stepper options" without a link.
9. The stepper's default `position` is not stated.
10. `{attribute}` items already include the unit; the only example adds a `suffix`, so units came
    out twice.
11. The default size of a tangram card (half a section) is not documented; 102 cards needed
    `columns: full`.
12. A boolean in a `state` condition is refused: `state` takes only text
    (`src/schema/conditions.ts:104`, checked). Accept booleans and numbers, or say so.
13. The pop-up page does not say its `cards` use the library's names (`button`, `ha_card`), not
    `custom:tangram-*`, nor that an HA card goes in `ha_card`.
14. Whether a `custom:tangram-card` instance takes the common options (`when` included) is not
    said.
15. `fire-dom-event` is not in the documented actions; whether our components pass it on is
    untested.
16. The docs name files a user does not have: `src/schema/components.ts`, `theming.md`,
    `architecture.md`, `dev/config/tangram/`, `dev/screens/`, "the dev examples".
17. The examples are not shipped; each was copied by hand and its demo variants stripped. A way to
    add one (an "Add example" in the Studio, or a bundled set) ties to section 5 of the work plan.
18. The examples' `{ a: b }` style fails yamllint's default `braces` rule.

## Missing features, for Ido to decide

19. A media player component, or media `commands` (play/pause, next).
20. A picture or camera component.
21. A text-input row (`input_text`, an `input_number` box).
22. A footer or graph on a list.
23. Pop-up: a header `tap_action`; closing on a condition, not only `auto_close`. The live sign-in
    flow needs both.
24. A stack or group card: a titled group with its own visibility inside one section.
25. A width default matching HA or Bubble Card, or one set per dashboard.

## Tooling

26. Render errors are drawn on the card only, not logged; a `console.error` (or an event) per error
    would let scripts catch them.
27. Kept: the error messages name the path and what is expected.

Its suggested first: 1, 7, 10, 11, 13, 26.

## Theming (its addendum, T13 to T19)

Measured against the live Bubble Card dashboard at 400 px with Playwright, styled by one Home
Assistant theme on the five trial views. Every measured Bubble value had a `--tangram-*` variable or
a `style` key except these:

- T13. No variable for the title's font weight (Bubble 600, ours 500).
- T14. A sub-button refuses `content: false`, which a badge takes (`src/schema/components.ts:347`
  against `:486`, checked), so an icon-only menu sub-button is impossible.
- T15. At 100% tint the icon takes the tint colour and disappears: an icon colour while tinted, or
  automatic contrast.
- T16. `picture: true` sits inside the icon circle at icon size instead of filling it.
- T17. A list's title size cannot be set apart from its rows (`style.title_size` changes both).
- T18. No control over the order on a button's main line: the stepper always comes before the
  sub-buttons.
- T19. A colour template returning "" draws grey; template-entity-row treats "" as no override.
- Theme-only, with no `style` key: row height, sub-button background, sub-button text size.
- The Theming page should say that per-dashboard styling is a Home Assistant theme on the view
  (`theme:`), the route it used.

All of it bears on S19 (themes of the library's own).

## In 0.1.1

Built 2026-12-04, with S19 and the shipped `std_*` tangrams.

- **Fixed:** 1 (an icon-only button hid its text in the wrong rule), 6 (the message names `tangram`
  and says how a type is written inside a card), 12 (`state` takes numbers and `true`/`false`), the
  safety item (files with tags are refused, tangram and theme files alike), 26 (each render error
  goes to the console once, as `Tangram Studio: ...`), T13 to T18 (variables and `style` keys
  `title_weight`, `tint_color`, `tinted_icon_color`, `list_title_size`, `row_height`,
  `sub_button_background`, `sub_button_text_size`; a picture fills the icon circle; a stepper's
  `position: end` puts it after the sub-buttons), and an `icon` parameter now takes a value map.
- **Docs:** 2, 3, 7 to 11, 13 to 16, rename with "update uses", per-dashboard styling, and T19: an
  empty colour already means "not set", and the grey is the state colour of an entity that is off,
  as Home Assistant's tile cards draw it; the docs say so and give `var(--state-icon-color)` for the
  entity rows' blue.
- **17:** the standard tangrams ship; the worked examples say how to copy or import one.
- **Dropped, Ido 2026-12-04:** 18. A user who lints has settings of their own, yamllint fixes
  nothing, and Prettier, the usual formatter, writes `{ a: b }` as the examples do. 4 is his design
  decision. 5 is drawn by the Marketplace's own page; not checked further.

## The parity list (home-assistant session, 2026-12-04)

Every gap that stops the trial dashboard looking exactly like the live Bubble one (its log, "Visual
parity round"). **Ido, 2026-12-04: all of it is ready before the next patch, 0.1.1.** Already built
for 0.1.1: pictures that fill the icon circle, the stepper after the sub-buttons, an icon-only menu
sub-button, the tinted icon colour, the three `style` keys, title weight and the list title size.
Built since, for 0.1.1:

- **The rest of the type controls:** `--tangram-subtitle-weight`, `--tangram-list-title-weight`,
  and `--tangram-heading-size` and `-weight` for a button that is a heading (`std_heading`), each
  with its `style` key.
- **Full width by default** (Ido): 12 columns unless `grid_options` says otherwise.
- **Light shade** (Ido): Bubble Card's formula, measured by the home-assistant session on six live
  lights and reproduced exactly: icon = round(rgb × `--tangram-light-icon-factor`, 0.8), slider
  fill = round(icon × `--tangram-light-fill-factor`, 1.16); 1 and 0.84 in dark mode; near-white
  lights use [225,225,210].
- **Empty colour** (Ido): `state_color`, as on Home Assistant's cards: on for buttons, sub-buttons,
  badges and icons, off for list rows, where an icon without a colour (or with `""`) is
  `--state-icon-color`.

- **The six new parts**, designed in `proposal-parity.md` and approved by Ido with his answers
  there: Home Assistant's graph footer on a list or button (`graph`); media commands and
  `std_media`; a picture component (`custom:tangram-picture`: an entity's picture, a button along
  the bottom, positioned elements, a media player's progress) and `std_media_artwork`; a group card
  (`custom:tangram-group`), which may hold groups; Bubble Card's pop-up options (a header that is a
  button, `trigger_close`, `close_on_click`, `close_by_clicking_outside`, open and close actions);
  a box to type a value in a row, as Home Assistant's entities card.
