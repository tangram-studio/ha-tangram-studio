---
title: Mushroom
description: How Tangram Studio compares with Mushroom, and how to move Mushroom cards to Tangram Studio.
sidebar:
  order: 4
---

[Mushroom](https://github.com/piitaya/lovelace-mushroom) is a set of cards, one for each kind of
entity, each with an editor. What is said here about Mushroom is from its README and card
documentation, read on 2026-12-09.

## How they compare

|  | Mushroom | Tangram Studio |
|---|---|---|
| What it is | About twenty cards (`custom:mushroom-*`), one per kind of entity, plus a template card and chips | [Components](/ha-tangram-studio/components/) that fit inside one another, and [standard tangrams](/ha-tangram-studio/examples/), one per kind of entity, made of them |
| Changing a card | Its options. Its README says deep customisation is not its aim | Any card can be changed part by part in the Studio, standard ones included, for every place that uses it or as a copy |
| Reuse | None of its own | [Tangrams](/ha-tangram-studio/components/tangrams/) with typed inputs and slots, used on any dashboard |
| Logic | The template card, with Home Assistant's templates | [`when`](/ha-tangram-studio/components/common/#changing-options-with-when), [values that change with the state](/ha-tangram-studio/components/common/#values-that-change-with-the-state), conditions, and Home Assistant's templates in any value |
| Look | Home Assistant's, with Mushroom themes, which its newer template card does not take | Home Assistant's by default, with `--tangram-*` [variables](/ha-tangram-studio/theme-variables/) and themes for every card or for one |
| Age | Years, with a large community | New, at 0.x |

**Where Mushroom is the better fit:** you want polished cards for each kind of entity and no
building of your own, or the maturity of a widely used library.

## Using them together

Mushroom's cards are finished ones, and a tangram can say which of them a room gets. Here a room is
Mushroom from top to bottom: a light card for each light of a list, a thermostat only where there is
one, and a red card for each door or window that is open, gone once it is closed.

![A bedroom made of Mushroom cards: a title, two lights with sliders, a thermostat, and a red card for an open window](/ha-tangram-studio/together/mushroom.png)

<!-- together: { light.bedroom_ceiling: { state: "on", attributes: { friendly_name: Ceiling, brightness: 170, color_mode: brightness, supported_color_modes: [brightness] } }, light.bedside: { state: "off", attributes: { friendly_name: Bedside, supported_color_modes: [brightness] } }, climate.bedroom: { state: heat, attributes: { friendly_name: Thermostat, hvac_modes: ["off", heat], min_temp: 7, max_temp: 30, target_temp_step: 0.5, temperature: 20, hvac_action: heating, supported_features: 385 } }, binary_sensor.bedroom_window: { state: "on", attributes: { friendly_name: Window, device_class: window } }, binary_sensor.balcony_door: { state: "off", attributes: { friendly_name: Balcony door, device_class: door } } } -->

```yaml
# config/tangram/mushroom_room.yaml, or pasted into the Studio's Import
tangram: mushroom_room
description: A room of Mushroom cards, with a warning for each door or window left open.
params:
  name: { type: string, required: true }
  lights: { type: list, of: { type: entity, domain: light } }
  climate: { type: entity, domain: climate }
  openings: { type: list, of: { type: entity, domain: binary_sensor }, description: "Its doors and windows" }
slots:
  more: { accepts: card, description: "More cards, at its end" }
render:
  type: group
  cards:
    - type: ha_card
      grid_options: { columns: full }
      card: { type: custom:mushroom-title-card, title: { $param: name } }
    - $each: lights
      as: light
      render:
        type: ha_card
        grid_options: { columns: 6 }
        card:
          type: custom:mushroom-light-card
          entity: { $item: light }
          show_brightness_control: true
    - $if: climate
      render:
        type: ha_card
        grid_options: { columns: full }
        card:
          type: custom:mushroom-climate-card
          entity: { $param: climate }
          show_temperature_control: true
          layout: horizontal
    - $each: openings
      as: opening
      render:
        type: ha_card
        grid_options: { columns: full }
        visibility: [{ condition: state, entity: { $item: opening }, state: "on" }]
        card:
          type: custom:mushroom-entity-card
          entity: { $item: opening }
          icon_color: red
          layout: horizontal
    - { $slot: more }
```

```yaml
type: custom:tangram-card
tangram: mushroom_room
params:
  name: Bedroom
  lights: [light.bedroom_ceiling, light.bedside]
  climate: climate.bedroom
  openings: [binary_sensor.bedroom_window, binary_sensor.balcony_door]
```

In the card editor, a room is its name, its thermostat, and a row for each light, door and window. The
editor's preview shows the closed door too, marked as hidden.

![Home Assistant's card editor open on that card: a field for the name, a picker for the thermostat, rows for the lights, doors and windows, and the finished room beside them](/ha-tangram-studio/together/mushroom-editor.png)

The slot `more` takes this library's cards beside Mushroom's. **Tile**, the default theme, is the
look nearest to them.

## Moving cards over

### Cards

| Mushroom | Tangram Studio |
|---|---|
| `light`, `alarm-control-panel`, `climate`, `cover`, `fan`, `humidifier`, `lock`, `number`, `person`, `select`, `update`, `vacuum` | The standard tangram of the same kind: `light` (`color_light` for colour), `alarm`, `climate`, `cover` and the rest, each `custom:tangram-card` with the entity as an input |
| `media-player` | The `media` tangram, or `media_artwork` |
| `entity` | A [button](/ha-tangram-studio/components/button/), or the `sensor` tangram for a sensor |
| `template` | A button whose values are [templates](/ha-tangram-studio/components/common/#templates) (below) |
| `chips` | A [badges](/ha-tangram-studio/components/badges/) card (below), or the ready-made [`badges`](/ha-tangram-studio/examples/badges/) tangram |
| `title` | A [heading](/ha-tangram-studio/components/heading/): its `title`, and its `subtitle` as a second heading with `heading_style: subtitle` |
| `empty` | No counterpart: keep Mushroom's in [`ha_card`](/ha-tangram-studio/components/other-cards/). Between the parts of a [stack](/ha-tangram-studio/components/stack/), a [spacer](/ha-tangram-studio/components/spacer/) |

```yaml
# Before
type: custom:mushroom-light-card
entity: light.kitchen
show_brightness_control: true
```

```yaml
# After
type: custom:tangram-card
tangram: light
params: { entity: light.kitchen }
```

### The entity and light cards' options

| Mushroom | Tangram Studio button |
|---|---|
| `entity`, `name`, `icon` | The same names |
| `icon_color` | `color` |
| `primary_info`, `secondary_info` (`name`, `state`, `last-changed`, `last-updated`, `none`) | `title`, `subtitle`, [text lines](/ha-tangram-studio/components/common/#text-lines): `name`, `state`, `last_changed`, `last_updated`, or `false` for none |
| `icon_type: entity-picture`, `none` | `picture: true`, `show_icon: false` |
| `layout: vertical` | `layout: vertical` |
| `fill_container` | `grid_options` |
| `show_brightness_control` | `slider: { control: brightness }` |
| `show_color_temp_control`, `show_color_control` | A [sub-button](/ha-tangram-studio/components/sub-button/) with `slider: { control: color_temp }`, or `hue` |
| `use_light_color: true` | The default: a light that is on is drawn in its own colour. `use_light_color: false` turns it off |
| `tap_action`, `hold_action`, `double_tap_action` | The same names |

### The template card

Each of the template card's templated fields becomes a value that is a template:

| Mushroom template card | Tangram Studio button |
|---|---|
| `primary`, `secondary` | `title: { template: "..." }`, `subtitle: { template: "..." }` |
| `icon`, `color` | `icon: { template: "..." }`, `color: { template: "..." }` |
| `badge_icon`, `badge_text`, `badge_color` | `icon_badge: { icon, text, color }` |
| `vertical: true` | `layout: vertical` |
| `icon_tap_action`, `icon_hold_action`, `icon_double_tap_action` | The same names |
| `features`, `features_position` | The same names |
| `entity_id` (which entities redraw it) | Not needed: Home Assistant keeps each template up to date |

```yaml
# Before
type: custom:mushroom-template-card
entity: light.living_room_floor_lamp
icon: mdi:lightbulb
primary: "{{ state_attr(entity, 'friendly_name') }}"
icon_tap_action:
  action: toggle
```

```yaml
# After
type: custom:tangram-button
entity: light.living_room_floor_lamp
icon: mdi:lightbulb
title: name
icon_tap_action:
  action: toggle
```

A template that only reads the entity's name, state or an attribute is better written as a
[text line](/ha-tangram-studio/components/common/#text-lines), as `title: name` above: it is
formatted as Home Assistant formats it, and needs no round trip to Home Assistant.

### Chips

| Mushroom chips | Tangram Studio badges |
|---|---|
| `alignment` | `align`, the same values |
| An `entity` or `light` chip | A [badge](/ha-tangram-studio/components/badge/) with that `entity` |
| A `weather` chip | A badge with that `entity` and `title: [state, { attribute: temperature }]` |
| An `alarm-control-panel` chip | A badge with that `entity`; with `menu: {}`, a tap arms or disarms it |
| A `template` chip | A badge whose values are templates |
| An `action` chip | A badge with an `icon` and a `tap_action` |
| A `conditional` chip | A badge with `visibility` |
| A `spacer` chip | `type: spacer` |
| `back`, `menu`, `quickbar` chips | No counterpart |

### Many cards of one shape

Where several Mushroom cards differ only in their entity and a few options, make the shape a
[tangram](/ha-tangram-studio/components/tangrams/) and give each use its own inputs, as
[Designing a dashboard](/ha-tangram-studio/designing/) describes.
