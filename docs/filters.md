# Filters

`$each` repeats a part for each entity that fits a filter now: the lights that are on, the batteries
that are low. The parts come and go as states change. It is an item of any list of parts, such as a
[group](components.md#group)'s cards, a [list](components.md#list)'s rows, [badges](components.md#badges)
or a button's sub-buttons, on a dashboard as in a tangram. There can be several in one list, before,
after and between its other parts:

<!-- live: { light.table: { state: "on", attributes: { friendly_name: Table, supported_color_modes: [onoff], color_mode: onoff } }, light.ceiling: { state: "on", attributes: { friendly_name: Ceiling, supported_color_modes: [onoff], color_mode: onoff } }, switch.kettle: { state: "on", attributes: { friendly_name: Kettle } } } -->

```yaml
type: custom:tangram-group
cards:
  - { type: heading, title: { text: Lights that are on } }
  - $each: { filter: { domain: light, state: "on" } }
    empty: All lights are off
    render: { type: button, tap_action: { action: toggle }, grid_options: { columns: 6 } }
  - { type: heading, title: { text: Switches that are on } }
  - $each: { filter: { domain: switch, state: "on" }, max: 5 }
    empty: All switches are off
    render: { type: button, tap_action: { action: toggle } }
```

| Key | What it does |
|---|---|
| `$each` | `filter`: what an entity has to fit, all of it ([below](#what-a-filter-asks)); or `areas` or `floors`, to go through [those](#areas-and-floors) |
| | Inside `$each` too, beside `filter`: `sort`: `name` (the default), `state` (numbers from the lowest, then text) or `last_changed` (the latest first) |
| | `per: device`: only the first of each device, so that one that is away is there once, not once for all it has. With a filter |
| | `max`: at most this many |
| `split` | How many go in one part, given as a list: `split: 4` for [rows of four](tangrams.md#so-many-at-a-time). One each unless set |
| `rest_first` | `true`: with `split`, the smaller group comes first, not last |
| `render` | The part, or a list of parts, for each |
| `heading` | A part that stands before what is found, while anything is: a `heading`, or a tangram |
| `as` | What the entity found is called in the part; `entity` if left out |
| `empty` | What stands there while none fit: a text, in italics, or a part of its own, such as `{ type: button, icon: mdi:check, title: { text: All off } }`. Left out, a list with nothing else in it (a heading, a spacer or a divider does not count) says "Nothing to show" |
| `more` | With `max`, a text after them while there are others, with their number as `{count}`: `and {count} more` |

To hide the whole card while it finds nothing, set `hide_empty: true` on the group, list, badges or
stack it is in. In a tangram, any part can go by how many fit with the
[`count` condition](common.md#conditions).

`$each` can also go through [a list the tangram is given](tangrams.md#lists-and-loops), or, for
rows, [a list in an entity's attribute](components.md#rows-for-what-fits-now).

In the Studio, press **Add** and pick **Repeat by a filter**, or open the **Repeat** box of a part that is
there and choose **For each entity that fits**, **For each area** or **For each floor**. **Add filter** adds what to filter by, one line each.

### What a filter asks

| Key | An entity fits when |
|---|---|
| `domain`, `device_class`, `state` | It has this one, or one of a list |
| `area`, `floor`, `label` | It is in it or has it, by id, such as `living_room`; one or a list. An entity without an area is in its device's |
| `above`, `below` | Its state is a number above or below this |
| `attributes` | Each attribute named has this value, one of a list, or is in a range: `{ hvac_action: heating, current_temperature: { below: 18 } }` |
| `name` | Its name has this text in it, or one of a list; with `*` for any text, it is the whole name: `Garden *`. Capitals make no difference |
| `exclude` | It is not one of these entities |
| `exclude_state` | It is not in this state, or one of a list. `exclude_state: unavailable` leaves out what cannot be reached, before `max` and a count |
| `exclude_area`, `exclude_label` | It is not in this area, or does not have this label; one or a list |
| `exclude_category` | Home Assistant does not list it on its device's page as one of its settings (`config`), such as a child lock, or as `diagnostic`; one or a list |

Hidden entities never fit.

### The entity found

A row, badge, button, sub-button, slider or picture has the entity found as its own `entity`, and its
templates read it as `entity`. Anywhere else in the part, `{ $item: entity }` is its id, as a
tangram's input takes it:

<!-- live: { light.table: { state: "on", attributes: { friendly_name: Table, brightness: 150, supported_color_modes: [brightness], color_mode: brightness } } } -->

```yaml
type: custom:tangram-group
cards:
  - $each: { filter: { domain: light, state: "on" } }
    as: light
    render: { type: tangram, tangram: light, params: { entity: { $item: light } } }
```

A part that repeats over a filter of its own inside has its own entity; give them two names with `as`.

### Areas and floors

`$each` also goes through the home's areas or floors, so a card can have a part for every room and
gets the next one by itself. The rooms of each floor, under its name:

```yaml
type: custom:tangram-group
cards:
  - $each: { floors: {} }
    render:
      type: group
      hide_empty: true
      grid_options: { columns: 12 }
      cards:
        - { type: heading, title: { floor: { $item: floor } } }
        - $each: { areas: { floor: { $item: floor }, with: { domain: light } } }
          render: { type: tangram, tangram: room_card, params: { area: { $item: area } } }
```

| Key | What it does |
|---|---|
| `areas` | `floor`: only those on this floor, or one of a list; `false` for those on no floor |
| | `label`: only those with this label, or one of a list |
| | `with`: only those with an entity in them that fits this [filter](#what-a-filter-asks) |
| | `exclude`: not these areas |
| `floors` | `with` and `exclude`, the same for floors |

`areas: {}` is all of them. They come in Home Assistant's own order, or with `sort: name` by name, and
`max` limits them. What is found is `{ $item: area }` or `{ $item: floor }`, its id, unless `as` names it;
`{ area: ... }` and `{ floor: ... }` in a [text line](common.md#text-lines) show its name. A button takes
the `area` found as its own.

One repeat cannot stand directly inside another: put a `group` between them, as here.

### Counting what fits

A text line can say how many entities fit a filter, or the average, lowest, highest or sum of their
values, and a condition can go by the number:

<!-- live: { light.table: { state: "on", attributes: { friendly_name: Table, supported_color_modes: [onoff], color_mode: onoff } }, light.ceiling: { state: "on", attributes: { friendly_name: Ceiling, supported_color_modes: [onoff], color_mode: onoff } } } -->

```yaml
type: custom:tangram-button
icon: mdi:lightbulb-group
color: amber
title:
  count: { domain: light, state: "on" }
  one: 1 light on
  many: lights on
  none: All lights off
when:
  - if: { condition: count, filter: { domain: light, state: "on" }, below: 1 }
    set: { color: disabled }
```

[Text lines](common.md#text-lines) and [conditions](common.md#conditions) list what each takes.
