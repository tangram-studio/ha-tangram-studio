# Proposal: parameter lists, pop-ups, a footer, drag and drop

Status: **approved by Ido, 2026-11-28** (all of section 6); built as S7 to S11 of `work-plan.md`. Asked for by Ido on 2026-11-28:
parameter lists and loops; pop-ups opened both by the URL hash and by an action; a Bubble-style
footer bar; drag and drop both to reorder parts in the editors and as a visual builder in the
Studio. Nothing here is built yet. Once decided, the decisions move to `architecture.md` section 10
and the streams to `work-plan.md`.

Evidence is labelled: **measured** (on the dev instance, Home Assistant 2026.11.2), **documented**
(a source named), or **claim**.

## 1. Parameter lists and loops

The device group and the socket with any number of gangs need a parameter that holds a list, and
a way to repeat part of a tangram once per item. Today the device group takes its devices through a
slot, so each item is a whole component config rather than a few values.

**Proposal.** A `list` parameter type, and `$each` in a tangram's render:

```yaml
params:
  gangs:
    type: list
    min: 1
    max: 6
    of:                       # each item's fields, declared like parameters
      switch: { type: entity, domain: switch, required: true }
      name: { type: string }
render:
  type: button
  name: { $param: name }
  sub_buttons:
    - $each: gangs            # one sub-button per item, in order
      as: gang
      render:
        type: sub_button
        entity: { $item: gang.switch }
        name: { $item: gang.name }
```

- `$each` stands in a list, like `$slot`, and expands to as many items as the list holds (none for
  an empty list). `{ $item: gang.field }` reads an item's field; `{ $item: gang }` the whole item;
  `{ $index: gang }` its position, from 1.
- Single pass, like `$param` today: values are expanded in the instance's scope, then inserted, so
  text that looks like a reference is never evaluated again. Errors name the item:
  `gangs 3: parameter "switch" is required`.
- `of` may also be a single type (`of: { type: entity, domain: light }`) for a plain list of values.
- Nesting is allowed (an `$each` inside another), and an item can be passed to a nested tangram's
  parameters as a whole.
- Editors: the Studio's parameter editor gets the `list` type with its fields; the instance editor
  shows a list parameter as rows, each a small form of its fields, with add, remove and reorder (the
  same list as parts today).

Not proposed: loops over things only known at run time (all lights in an area). That is a template
or a strategy matter, and a tangram is resolved before it is drawn. It could come later as a
`$each` over an area's entities, resolved by the integration.

## 2. Pop-ups

**Documented (Bubble Card README):** a pop-up is a card with a `hash` such as `'#kitchen'`, hidden
until the URL has that hash, opened "with any card that supports the `navigate` action"; closed by
a close button, Escape, swiping down, clicking outside or removing the hash; options include
`auto_close`, `close_on_click`, a `trigger` that opens it from conditions, `width_desktop`, and a
header with name, icon and entity. **Measured:** Home Assistant's `navigate` action fires
`location-changed`, and a hash change fires `hashchange`; both reach a card.

**Proposal.** A `popup` component (card level), with the parts that already exist:

```yaml
type: custom:tangram-popup
hash: kitchen                 # opened by navigating to #kitchen
title: { text: Kitchen }
icon: mdi:silverware-fork-knife
entity: light.kitchen         # the header's state and toggle, optional
cards:                        # anything a section takes, tangrams included
  - { type: tangram, tangram: std_light, params: { light: light.kitchen } }
trigger: [{ condition: state, entity: binary_sensor.kitchen_motion, state: "on" }]
auto_close: 30                # seconds, optional
```

- **By hash:** open while the URL hash is `#kitchen`; closing removes the hash with `history.back()`
  when the pop-up added it, so the phone's back button closes it.
- **By action:** a new action `{ action: popup, popup: kitchen }` on any of our components opens the
  pop-up of that hash; `{ action: popup, tangram: std_room, params: {...} }` opens a tangram that is
  on no dashboard. Home Assistant's own cards reach the same through its documented
  `fire-dom-event` action (`{ action: fire-dom-event, tangram_popup: {...} }`, *claim: to verify that
  the event reaches us from every card*). Opened by action, it also adds a history entry, so back
  closes it the same way.
- **Drawn with the browser's own `<dialog>`** (top layer, focus kept inside, Escape closes, the page
  behind is inert): accessible without code of our own. On a narrow screen it is a sheet from the
  bottom that a downward swipe closes; on a wide one a centred panel. Reduced motion: no slide.
- The pop-up card takes no place in the grid (the same way a hidden card does today).
- Not proposed: Home Assistant's `ha-adaptive-dialog` and `ha-bottom-sheet`. **Measured:** both
  exist in 2026.11.2, but they are not a promise to custom cards and could change in any release.

## 3. Navigation footer

**Documented (Bubble Card README):** the horizontal buttons stack is "the last one in your view",
"remains visible, and acts as a footer", with buttons given as numbered keys (`1_link`, `1_name`,
`1_icon`, `1_entity`), `highlight_current_view`, `auto_order` by a motion sensor, and
`width_desktop`.

**Proposal.** A `footer` component (card level) holding badges, the component that already has an
icon, a short line and actions, instead of numbered keys:

```yaml
type: custom:tangram-footer
badges:
  - { icon: mdi:sofa, content: { text: Living }, tap_action: { action: navigate, navigation_path: "#living" } }
  - { icon: mdi:bed, content: { text: Bedroom }, tap_action: { action: navigate, navigation_path: "#bedroom" } }
  - { entity: light.kitchen, tap_action: { action: popup, popup: kitchen } }
highlight: current            # the badge whose path or pop-up is open is marked
order: { by: last_changed, entity_of: badge }   # optional, like Bubble's auto_order
```

- Fixed to the bottom of the view, beside the sidebar on a wide screen (*claim: the sidebar's width
  can be read from Home Assistant's layout; to measure*), taking no place in the grid, scrolling
  sideways when it does not fit, above pop-ups' backdrop or below (to decide in the build).
- One per view: a second is an error in the Studio and is drawn only once.
- Keyboard and screen readers: a `nav` landmark with the current item marked `aria-current`.
- Can be a tangram, so one footer is shared by every view.

## 4. Drag and drop

### 4.1 Reordering in the editors

Lists of parts (sub-buttons, rows, badges, a section's cards, slots, and list parameters from
section 1) get a drag handle; the arrows stay, for the keyboard and screen readers.

- **Measured:** Home Assistant defines `ha-sortable` (SortableJS) on the dashboard page, with
  `handleSelector`, `rollback` and `group`. **Proposed: not to use it**, for the same reason as the
  dialogs: it is internal, loaded with Home Assistant's own editors, and could change. Instead a
  small pointer-events reorder of our own (one module, mouse and touch, about 150 lines, *claim*),
  shared by the editors and the Studio. Dragging between two lists (a sub-button from one button to
  another) is part of it.

### 4.2 Visual builder in the Studio

- A palette of components and tangrams beside the preview. Drag one onto the preview: every list
  that accepts it (a slot, a button's sub-buttons, a section's cards) shows where it would go, and
  dropping inserts it and selects it in the inspector, which already exists.
- Parts already in the preview can be dragged to another place, as in the structure tree.
- In a section, a card's width is set by dragging its edge across the 12 columns (`grid_options`),
  as Home Assistant's own section editor does.
- Not proposed: free positioning (x and y). Home Assistant lays cards out in its grid, and a tangram
  should look the same on every dashboard; Ultra Card's free layout does not fit that.

## 5. Order

1. **Parameter lists and loops**, first: the device group and the socket wait on them, and the
   footer and pop-ups can use them.
2. **Reordering in the editors** (4.1): small, and the builder reuses it.
3. **Pop-ups** (2).
4. **Footer** (3), which opens pop-ups.
5. **Visual builder** (4.2), last, since it builds on everything above.

Each is done to the same standard as S1 to S6: editors, Studio variants, unit tests, browser checks,
screenshots, keyboard and right-to-left, and documentation in `components.md`.

## 6. Decisions for Ido

1. Parameter lists and loops as in section 1 (`type: list` with `of`; `$each`, `$item`, `$index`).
2. Pop-ups as in section 2: our own `<dialog>`, opened by `#hash` or by a `popup` action; Home
   Assistant's cards through `fire-dom-event`.
3. The footer holding badges (section 3), not Bubble's numbered keys.
4. Drag and drop with our own small module, not Home Assistant's `ha-sortable` (section 4.1).
5. The builder without free positioning (section 4.2).
6. The order in section 5.
