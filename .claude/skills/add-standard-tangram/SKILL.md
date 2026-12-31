---
name: add-standard-tangram
description: Use when adding or changing a standard tangram (std_*), one of the tangrams that ship with the integration - its file, parameters, variants, pictures and where it is listed.
---

# Adding a standard tangram

The standard tangrams are in `custom_components/tangram_studio/shipped/tangrams/`, one YAML file
each. The files are read-only and updated with the integration. People use, and change, the name
without `std_`: `light` extends `std_light` (`src/tangram/extend.ts`), and holds only what they
changed. Names starting with `std_` are refused for anything else.

## The file

1. `std_<kind>.yaml`, the kind named as Home Assistant names it (`std_valve`, `std_water_heater`).
   Its `description` says what it is and what a tap or a swipe does, in a sentence or two: the card
   picker and the Studio show it. No test tangram may have the plain name.
2. `params`: the entity first, typed with its `domain`, `required: true`; then what a user would
   change (`name`, an icon). A parameter that picks a look is an `enum` with a default.
3. `render`: built from existing components and other standard tangrams; no option of its own that
   a part could give. Narrow widths through `when` with a `width` condition, as `std_valve`.
   Words it shows by itself are written into it in English, not as inputs, and get a translation in
   every file of `src/words/`: `src/tangram/words.test.ts` names those that lack one.
4. `variants`: one per state that looks different (on, off, unavailable, a long name), each with
   `params` and made-up `states`, so the Studio and the pictures show the same thing every time.
   Use demo entity ids (`light.demo_lamp`), never a real home's.
   One that filters, counts or repeats over areas gives its made-up states an `area`, so that it
   shows a house of its own and not what the home has.

## Around it

- With the library shown in the card picker (an option of the integration), it is listed where the
  home has an entity its required parameters take. One whose
  parameter names no `domain`, because others work too, is added to `MEANT` in `src/cards/kinds.ts`.
- The documentation and the site use the plain name; so does `site/examples.mjs`, whose
  `GROUPS` give each page its `title` and `use` (when to use it).
6. Pictures: reload the development instance, then `node dev/screens.mjs --update std_<kind>` and
   look at each (skill `dev-instance`). `src/consistency.test.ts` fails without them.
7. Its Examples page is made from the file by `site/scripts/gather.mjs`; build the site and read it.
8. Where standard tangrams are listed by kind, add it: `README.md`, the comparison pages in
   `site/src/content/docs/compare/` when it replaces another card's.
9. Until 1.0, change an existing one freely and run `npx vitest run src/kept.test.ts -u`. From 1.0, before
   changing how one looks or works: `node dev/keep.mjs std_<kind> "What changed"`
   keeps the last release's for those who use it, until they take the new one in the Studio. A fix needs
   none, but is made in the earlier versions in `shipped/before/` too, where they have the fault. Then `npx vitest run src/kept.test.ts -u`. Themes the same.
   A change to an existing one that changes how it looks, or which parameters it takes, can break
   dashboards, and what people changed of it: say so for the release note (0.MAJOR if a working
   configuration stops working). Before 1.0 a parameter, slot or variant renamed leaves their change
   behind. From 1.0 nothing of it goes away before the next major version: a new name keeps the old one
   in `shipped/history.yaml`, and a tangram no longer wanted is retired there, its file kept. Nor
   may the component it draws at its root change, and a changed default goes in the release note.
   Either way `npx vitest run src/names.test.ts -u` writes `dev/names.txt` again: read its diff.
10. The checks in CLAUDE.md.
