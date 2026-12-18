# Filters

A [list](components.md#list), [badges](components.md#badges) and a [group](components.md#group) can
have a part for each entity that fits a filter now: the lights that are on, the batteries that are
low. The parts come and go as states change. (`$each` repeats when the tangram is read, so it cannot
do this.)

| In | Option | Each part's options |
|---|---|---|
| List | `rows_from` | `row`: a [row](components.md#row)'s |
| Badges | `badges_from` | `badge`: a [badge](components.md#badge)'s |
| Group | `cards_from` | `card`: any card a group takes, with its `type`; a [button](components.md#button) if left out |

<!-- live: { light.table: { state: "on", attributes: { friendly_name: Table, supported_color_modes: [onoff], color_mode: onoff } }, light.ceiling: { state: "on", attributes: { friendly_name: Ceiling, supported_color_modes: [onoff], color_mode: onoff } } } -->

```yaml
type: custom:tangram-group
cards:
  - { type: heading, title: { text: Lights that are on } }
cards_from:
  filter: { domain: light, state: "on" }
  card: { type: button, tap_action: { action: toggle }, grid_options: { columns: 6 } }
  empty: All lights are off
```

All three take:

| Option | What it does |
|---|---|
| `filter` | What an entity has to fit, all of it ([below](#what-a-filter-asks)) |
| `sort` | `name` (the default), `state` (numbers from the lowest, then text) or `last_changed` (the latest first) |
| `max` | At most this many |
| `empty` | What stands there while none fit: a text, in italics, or a part of its own, such as `{ icon: mdi:check, title: { text: All off } }` (in a group, with its `type`). Left out, "Nothing to show", unless there are other rows, badges or cards (a heading or a spacer does not count) |

To hide the card instead, give it a `visibility` that asks the same, such as
`{ condition: template, value_template: "{{ states.light | selectattr('state', 'eq', 'on') | list | count > 0 }}" }`.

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

A row, badge, button, slider or picture has the entity found as its own `entity`, and its templates
read it as `entity`. Anywhere else in `row`, `badge` or `card`, `{ $item: entity }` is its id, as a
tangram's parameter takes it:

<!-- live: { light.table: { state: "on", attributes: { friendly_name: Table, brightness: 150, supported_color_modes: [brightness], color_mode: brightness } } } -->

```yaml
type: custom:tangram-group
cards_from:
  filter: { domain: light, state: "on" }
  card: { type: tangram, tangram: std_light, params: { entity: { $item: entity } } }
```

Inside a card that has a filter of its own, it is the inner one's entity.
