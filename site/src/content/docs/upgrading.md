---
title: Upgrading
description: What to change in your dashboards and your own tangrams when you update Tangram Studio, version by version.
sidebar:
  order: 3
---

Before 1.0, a 0.MAJOR release may rename things or change how they work, so that 1.0 starts with names that
stay. Nothing is renamed for you: what uses an old name has to be changed by hand. Coming from an earlier
version than these, read the [notes of the releases](https://github.com/tangram-studio/ha-tangram-studio/releases)
between, too.

Coming from 0.7, make the changes of both sections below: some names that 0.8 brought are other names
in 0.9.

**How to find them.** A card that uses an old name shows an error in its place, which says which
name it does not know. Look through your dashboards after the update, and open each of your own
tangrams in the Studio. To search a dashboard for a name, open its **Raw configuration editor**.

## From 0.8 to 0.9

Lists of kinds are now named as in Home Assistant and in [filters](/ha-tangram-studio/components/filters/):

| Tangram | In 0.8 | In 0.9 |
|---|---|---|
| `active` | `domains`, `device_classes`, `states` | `domain`, `device_class`, `state` |
| `status_strip`, in `items` | `domains`, `device_classes`, `states` | `domain`, `device_class`, `state` |
| `now_playing` | `states` | `state` |
| `rooms` | `exclude_areas` | `exclude_area` |
| `room` | `title`, `sensors` | `name`, `device_class` |
| `lock` | `confirmation` | `confirm_unlock` |
| `room`, in `kinds` | `domains` | `domain` |

What goes over a [picture](/ha-tangram-studio/components/picture/) has a `place`, as on the new
[canvas](/ha-tangram-studio/components/canvas/), and no longer a `position`:

| In 0.8 | In 0.9 |
|---|---|
| `position: bottom` | `place: band` |
| `position: { top: 12, left: 85 }` | `place: { x: "35%", y: "-38%" }` |

A `position` gave the part's middle, in percent from the top left. A `place` without `at` counts from
the middle of the picture, so take 50 from each number. Write the `%`: a number alone is now pixels.
Often a corner is simpler, such as `place: { at: top_right, x: 8, y: 8 }`.

Options with a clearer name, or the one Home Assistant has:

| In | In 0.8 | In 0.9 |
|---|---|---|
| A button for a lock | `confirmation` | `confirm_unlock` |
| Anything that draws a light | `light_color: false` | `use_light_color: false` |
| A button | `contrast: true`, `contrast: false` | `contrast: always`, `contrast: never` |
| A pop-up | `trigger`; `trigger_close: false` | `open_when`; `stay_open: true` |
| A text line's `combine` | `to: average`, `lowest`, `highest` | `to: mean`, `min`, `max` |
| A tangram's inputs | `type: line` | `type: text_line` |
| A slider | `hold_time`, in milliseconds: `200` | in seconds: `0.2` |
| A stepper | `delay`, in milliseconds: `600` | in seconds: `0.6` |

What works differently:

- **`active`** has the input `empty` again: what it says while nothing is on.
- **A number without a unit** in a theme or a `style`, such as `border_radius: 12`, gets the unit it needs.
- **A device that is the only one of its kind** in a `room` has a card across the whole row, as any only
  card under a heading in a [group](/ha-tangram-studio/components/group/) with `columns`.
- **A [button](/ha-tangram-studio/components/button/) for what is on or off, or at work,** such as a light, a
  thermostat or a vacuum, is coloured while it is on, without `tint: true`. Pill and Dusk show it, and
  Tile, the default, does not. If its `color` was only meant for the icon, write `tint: false`.
- **A button's slider** writes its value out always, as the ready-made cards do. For the old way, set
  `show_value: dragging` in its `slider`. Where the value leaves too little room for the buttons at its end,
  they go under it.
- **Texts and icons on a [picture](/ha-tangram-studio/components/picture/)** are white with a shadow, in light
  mode too. For another colour, set `--tangram-picture-text-color`.
- **A [text](/ha-tangram-studio/components/text/)'s second line** has the size and colour of every other
  second line, and follows the same theme variables.
- **`index`** in the rows made from an attribute's list counts from 1, as `$index` does.
- **`thermostats`** puts one card in each row on a phone, and two where both have room for all they hold.
- **Text over a tint** turns dark or light where the theme's colour would not read on it. `contrast: never`
  keeps the theme's.
- **Command buttons**, such as a lock's or a cover's, and sub-buttons with a menu have their icons in the text colour, not the
  state's. For another colour, set `--tangram-sub-icon-color`.
- **`lights`** looks alike in all its rows: a shorter row no longer lies flat under one that stands
  upright. Its input `direction` makes every row one or the other.
- **`active`** has its title in the card, as `batteries` and `needs_attention` do.
- **High contrast** no longer comes with Tangram Studio. [Add it](/ha-tangram-studio/theming/#high-contrast)
  from the documentation, and what says `theme: high_contrast` works again.
- **A light or a fan that is off** no longer has "0%" beside "Off".

## From 0.7 to 0.8

Version 0.8 gave many options, inputs and standard tangrams clearer names.

### Standard tangrams

Names are given without `std_`: what is said of `room_summary` is also true of `std_room_summary`.

| In 0.7 | In 0.8 |
|---|---|
| `light_row`, `light_rows` | `lights`, with the same inputs. `columns` is 5 unless set; it was 4 in `light_rows` |
| `area_devices` | `room`, with the same inputs, but for `card` in its `kinds` |
| `room`, with lights and a thermostat given by hand | `room`, which finds them by its `area`: [below](#a-room) |
| `room_summary` | `room_card` |
| `device_group` | `devices`: [below](#a-group-of-devices) |
| `heating` | `thermostats` |

#### Their inputs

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

#### Words that are no longer inputs

These tangrams now say what they say in the language of whoever looks at them, so the inputs for their
words are gone. Take them out:

| Tangram | Gone |
|---|---|
| `active` | `empty`. 0.9 has it again: going straight to 0.9, leave it in |
| `appliance` | `done`, `help` |
| `batteries` | `empty` |
| `color_light` | `white`, `colour` |
| `devices` (was `device_group`) | `all_off` |
| `room_card` (was `room_summary`) | `one`, `many` |
| `thermostats` (was `heating`) | `heating`, `cooling` |
| `update` | `install`, `installing` |

#### Only the entities they are for

`number`, `select`, `sensor`, `switch` and `run` took any entity. Now each takes only its own kinds,
such as a `number` or an `input_number` for `number`. For any other entity, use a
[button](/ha-tangram-studio/components/button/).

#### A room

`room` took a name, a list of lights and a thermostat. Now it takes an area, and shows everything in it,
by kind:

```yaml
type: custom:tangram-card
tangram: room
params:
  area: living_room
  exclude: [light.hallway]
```

`title` (`name` from 0.9) and `icon` are the area's own unless set, and what you added in the slot `more` stays as it is.
For a card with only what you choose, use `lights` and `climate` in a
[section](/ha-tangram-studio/components/section/).

#### A group of devices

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

### Options of the components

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

#### A camera that opens another

`info_entity` is now the `entity` of the action, as in Home Assistant. A press and a hold each have
their own:

```yaml
type: custom:tangram-picture
entity: camera.front_door
tap_action: { action: more-info, entity: camera.front_door_hd }
hold_action: { action: more-info, entity: camera.front_door_hd }
```

### What works differently

Nothing has to be changed for these, but a card may not do or look as it did.

- **Unlocking asks first.** A lock's **Unlock** and **Open door** buttons ask before they do it. To have
  them do it at one press, set `confirm_unlock: false` (in 0.8, `confirmation`), on the `lock` tangram or on a button with a lock's
  `commands`.
- **`position: side`** of a stepper or of `commands` now means beside the name however narrow the card is.
  Leave it out, and they move below where there is no room.
- **`alarm`, `cover` and `vacuum`** have their buttons beside the name where there is room, not always
  below. For the row below, set `position: bottom` in their `commands`.
- **`media` and `media_artwork`** have play between previous and next.
- **`active`** has a button that turns off everything it lists that can be, once you say yes. To be
  without it, set `turn_off: false`.
