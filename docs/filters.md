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
| `$each` | `filter`: what an entity has to fit, all of it ([below](#what-a-filter-asks)) |
| | `sort`: `name` (the default), `state` (numbers from the lowest, then text) or `last_changed` (the latest first) |
| | `max`: at most this many |
| `render` | The part, or a list of parts, for each |
| `heading` | A part that stands before what is found, while anything is: a `heading`, or a tangram |
| `as` | What the entity found is called in the part; `entity` if left out |
| `empty` | What stands there while none fit: a text, in italics, or a part of its own, such as `{ type: button, icon: mdi:check, title: { text: All off } }`. Left out, a list with nothing else in it (a heading, a spacer or a divider does not count) says "Nothing to show" |

To hide the card instead, give it a `visibility` that asks the same, such as
`{ condition: template, value_template: "{{ states.light | selectattr('state', 'eq', 'on') | list | count > 0 }}" }`.

`$each` can also go through [a list the tangram is given](tangrams.md#lists-and-loops), or, for
rows, [a list in an entity's attribute](components.md#rows-for-what-fits-now).

In the Studio, press **Add** and pick **Repeat by a filter**, or open the **Repeat** box of a part that is
there and choose **For each entity that fits**. **Add filter** adds what to filter by, one line each.

### What a filter asks

| Key | An entity fits when |
|---|---|
| `domain`, `device_class`, `state` | It has this one, or one of a list |
| `area`, `floor`, `label` | It is in it or has it, by id, such as `living_room`; one or a list. An entity without an area is in its device's |
| `above`, `below` | Its state is a number above or below this |
| `attributes` | Each attribute named has this value, one of a list, or is in a range: `{ hvac_action: heating, current_temperature: { below: 18 } }` |
| `exclude` | It is not one of these entities |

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
