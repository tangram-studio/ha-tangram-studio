---
name: add-component
description: Use when adding a new component type (a part, a card, or a list of parts inside one) to Tangram Studio - every place it must be registered, documented, edited, drawn and checked.
---

# Adding a component

A component type reaches about 25 places. The unit tests catch about half of them when they are
missed; this list is the rest. `docs/consistency.md` says what every component must have and which
check covers each rule. Propose the design first (options, names, defaults): a new component is a
product decision.

## Before writing

- Could it be a composition of what exists (a stack, a group, a tangram)? Prefer that.
- Names: short, Home Assistant's where it has one (`tap_action`, `hours_to_show`). Check the meaning
  in its frontend before taking a name.
- Defaults: match Home Assistant's own (or Bubble Card's) look, measured; every colour and size
  behind a `--tangram-*` variable.

## Schema: `src/schema/components.ts`

1. The schema: `z.strictObject` with `type: z.literal("name")`, and `...common` (a part) or
   `...placed` (a card, with `grid_options`).
2. Add it to `componentSchema`, `COMPONENT_LEVEL`, `COMPONENT_SCHEMA` and its type export. A card
   also goes in `sectionCard` and `SECTION_CARDS`; a card a group or a pop-up holds, in `groupCard`
   and `popupCard`.
3. A list of parts inside it: its key in `CHILDREN` in `src/schema/check.ts` (with the type an item
   may leave out). An option that makes parts from a filter: `MAKERS`, and `MADE_INTO` in
   `src/schema/found.ts`.
   What each option does, in one short sentence: `src/schema/help.ts`, for the editors, the
   published schema and the tables of options in the docs.

## Drawing: `src/components/`

4. The element, a `Part<Config>` (`base.ts`): `this.now` is its options with conditions and
   templates worked out. Logic that needs no page goes in `name-model.ts` with its own tests.
5. `render.ts`: its case. A card that brings its own cards is drawn by `frame.ts` instead (its
   import, its case in `drawn()`, and `offers()` if it can have nothing to show).
6. Keyboard, screen reader (roles, names, states), right-to-left (logical properties, arrow keys
   swapped) and reduced motion: anything that moves stops under `prefers-reduced-motion`
   (`motion.test.ts` checks the file).
7. Theme variables it reads: `docs/theme-variables.md`, `THEME_GROUPS` in `src/tangram/themes.ts`, and a
   part in `src/studio/theme-gallery.ts` that shows each (`dev/theme-gallery.mjs`).

## Dashboard card: `src/cards/cards.ts`

8. A card class (`getConfigElement`, `getStubConfig`, `setConfig`, `resolve`), its
   `customElements.define`, and its `window.customCards` entry. Its editor in
   `src/editor/card-editors.ts`.

## Editors and the Studio

9. `src/editor/component-form.ts`: its option groups; every option offered once, or listed as
   shown elsewhere in `component-form.test.ts`.
10. `src/editor/parts-model.ts` `CHILDREN`: each list of parts it holds and what each takes.
11. `src/studio/draft.ts`: `starter()` (what it starts with, valid) and `groupsOf()` (its lists in
    the structure).
12. `src/studio/new-page.ts` `KINDS`, so it can be started from New tangram.
13. `src/studio/editor-page.ts` `kindsFor`: what may not go inside it (pop-ups and nav bars go only
    in sections).

## Documentation

14. A `##` section with a live example (`<!-- live: {states} -->` above the YAML) and its table of
    options, written as the mark `<!-- options: name -->` (made from the schema and `help.ts`), in
    `docs/components.md`. If that file would pass 50,000 characters, give it a file of its
    own as `docs/tabs.md` is: `site/scripts/gather.mjs` (`PAGES`, `more()`, the link rewriting),
    `src/consistency.test.ts` (the text it reads, and `HEADING`), CONTRIBUTING's list and
    `docs/architecture.md`'s.
15. Its row in the "Using them" table, and in what holds it (a group's `cards`, a section's).
16. A component that takes actions says what they do when left out, linked to Actions.

## Checks

17. A test tangram in `dev/config/tangram/` with variants and made-up states; reload, then
    `node dev/screens.mjs --update NAME` and look at the pictures (skill `dev-instance`).
18. A parity check of its default look against what it matches, in `dev/parity.mjs`.
19. All the checks in CLAUDE.md, then `dev/live-snapshot.mjs` and `dev/studio-shots.mjs` (the New
    page's picture changes).
20. A line for the release note.
