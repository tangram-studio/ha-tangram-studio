---
name: add-standard-tangram
description: Use when adding or changing a standard tangram (std_*), one of the tangrams that ship with the integration - its file, parameters, variants, pictures and where it is listed.
---

# Adding a standard tangram

The standard tangrams are in `custom_components/tangram_studio/shipped/tangrams/`, one YAML file
each. They are read-only for users and updated with the integration; the Studio duplicates one to
make your own. Names starting with `std_` are refused for anything else.

## The file

1. `std_<kind>.yaml`, the kind named as Home Assistant names it (`std_valve`, `std_water_heater`).
   A comment on the first line says what it is.
2. `level`: the smallest that fits (`card` for one entity, `section` for a room).
3. `params`: the entity first, typed with its `domain`, `required: true`; then what a user would
   change (`name`, an icon). A parameter that picks a look is an `enum` with a default.
4. `render`: built from existing components and other standard tangrams; no option of its own that
   a part could give. Narrow widths through `when` with a `width` condition, as `std_valve`.
5. `variants`: one per state that looks different (on, off, unavailable, a long name), each with
   `params` and made-up `states`, so the Studio and the pictures show the same thing every time.
   Use demo entity ids (`light.demo_lamp`), never a real home's.

## Around it

6. Pictures: reload the development instance, then `node dev/screens.mjs --update std_<kind>` and
   look at each (skill `dev-instance`). `src/consistency.test.ts` fails without them.
7. Its Examples page is made from the file by `site/scripts/gather.mjs`; build the site and read it.
8. Where standard tangrams are listed by kind, add it: `README.md`, the comparison pages in
   `site/src/content/docs/compare/` when it replaces another card's.
9. A change to an existing one that changes how it looks, or which parameters it takes, can break
   dashboards: say so for the release note (0.MAJOR if a working configuration stops working).
10. The checks in CLAUDE.md.
