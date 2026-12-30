---
title: From 0.7 to 0.8
description: Every name that changed in Tangram Studio 0.8, what to write in its place, and what works differently.
sidebar:
  order: 3
---

Version 0.8 gives many options, inputs and standard tangrams clearer names, before 1.0 fixes them for
good. Nothing is renamed for you, so a dashboard or a tangram of your own that uses an old name has to
be changed by hand. Coming from an earlier version, read the
[notes of the releases](https://github.com/tangram-studio/ha-tangram-studio/releases) between, too.

**How to find them.** A card that uses an old name shows an error in its place, which says which
name it does not know. Look through your dashboards after the update, and open each of your own
tangrams in the Studio. To search a dashboard for a name, open its **Raw configuration editor**.

## Standard tangrams

Names are given without `std_`: what is said of `room_summary` is also true of `std_room_summary`.

| In 0.7 | In 0.8 |
|---|---|
| `light_row`, `light_rows` | `lights`, with the same inputs. `columns` is 5 unless set; it was 4 in `light_rows` |
| `area_devices` | `room`, with the same inputs, but for `card` in its `kinds` |
| `room`, with lights and a thermostat given by hand | `room`, which finds them by its `area`: [below](#a-room) |
| `room_summary` | `room_card` |
| `device_group` | `devices`: [below](#a-group-of-devices) |
| `heating` | `thermostats` |

### Their inputs

| In 0.7 | In 0.8 |
|---|---|
| `active`: `kinds` | `domains` |
| `active`: `classes` | `device_classes` |
| `status_strip`, in `items`: `classes` | `device_classes` |
| `rooms`: `exclude` | `exclude_areas`. `exclude` now leaves out lights |
| `needs_attention`: `battery` | `low` |
| `heading`: `name` | `title` |
| `media`: `min_volume: 5`, `max_volume: 60` | `slider: { min: 5, max: 60 }` |
| `now_playing`, in `card`: `std_media`, `std_media_artwork` | `media`, `media_artwork` |
| `room` (was `area_devices`), in `kinds`: `card: std_light` | `card: light`, and so for every card |

### Words that are no longer inputs

These tangrams now say what they say in the language of whoever looks at them, so the inputs for their
words are gone. Take them out:

| Tangram | Gone |
|---|---|
| `active` | `empty` |
| `appliance` | `done`, `help` |
| `batteries` | `empty` |
| `color_light` | `white`, `colour` |
| `devices` (was `device_group`) | `all_off` |
| `room_card` (was `room_summary`) | `one`, `many` |
| `thermostats` (was `heating`) | `heating`, `cooling` |
| `update` | `install`, `installing` |

### Only the entities they are for

`number`, `select`, `sensor`, `switch` and `run` took any entity. Now each takes only its own kinds,
such as a `number` or an `input_number` for `number`. For any other entity, use a
[button](/ha-tangram-studio/components/button/).

### A room

`room` took a name, a list of lights and a thermostat. Now it takes an area, and shows everything in it,
by kind:

```yaml
type: custom:tangram-card
tangram: room
params:
  area: living_room
  exclude: [light.hallway]
```

`title` and `icon` are the area's own unless set, and what you added in the slot `more` stays as it is.
For a card with only what you choose, use `lights` and `climate` in a
[section](/ha-tangram-studio/components/section/).

### A group of devices

`name` is now `title`, and in the list `switch` is `entity`, as it takes more than switches:

```yaml
type: custom:tangram-card
tangram: devices
params:
  title: Office
  devices:
    - entity: switch.printer
    - { entity: switch.monitor, icon: "mdi:monitor" }
```

## Options of the components

| In 0.7 | In 0.8 |
|---|---|
| Button, row: `wrap: true` | `overflow: wrap` |
| Button: `scroll_text: true` | `overflow: scroll` |
| Button: `line: true` | A [heading](/ha-tangram-studio/components/heading/), which has `line` |
| Button, in `stepper`: `position: auto` | Leave `position` out |
| Sub-button: `show_background: false` | `background: transparent` |
| Sub-button: `fill_width: true` | `width: fill` |
| Sub-button: `height: 48` | `style: { sub_height: 48 }` |
| Tabs: `bar: underline` | `tabs_style: underline` |
| Picture: `info_entity` | `entity` in its actions: [below](#a-camera-that-opens-another) |

`bar` on [badges](/ha-tangram-studio/components/badges/) and `line` on a heading are other options, and stay
as they are.

### A camera that opens another

`info_entity` is now the `entity` of the action, as in Home Assistant. A press and a hold each have
their own:

```yaml
type: custom:tangram-picture
entity: camera.front_door
tap_action: { action: more-info, entity: camera.front_door_hd }
hold_action: { action: more-info, entity: camera.front_door_hd }
```

## What works differently

Nothing has to be changed for these, but a card may not do or look as it did.

- **Unlocking asks first.** A lock's **Unlock** and **Open door** buttons ask before they do it. To have
  them do it at one press, set `confirmation: false`, on the `lock` tangram or on a button with a lock's
  `commands`.
- **`position: side`** of a stepper or of `commands` now means beside the name however narrow the card is.
  Leave it out, and they move below where there is no room.
- **`alarm`, `cover` and `vacuum`** have their buttons beside the name where there is room, not always
  below. For the row below, set `position: bottom` in their `commands`.
- **`media` and `media_artwork`** have play between previous and next.
- **`active`** has a button that turns off everything it lists that can be, once you say yes. To be
  without it, set `turn_off: false`.
