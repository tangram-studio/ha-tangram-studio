# Components

Every component: what it is for, an example and its options. Colours, sizes and fonts are on the
[theme variables](theme-variables.md) page; tangrams, their inputs, slots and loops on the
[Tangrams](tangrams.md) page.

<!-- repository -->

In the repository, each table of options is a mark, `<!-- options: button -->`. The
[site](https://tangram-studio.github.io/ha-tangram-studio/components/) shows the tables, made from
`src/schema/help.ts` and the schema.

<!-- /repository -->

## Using them

| On a dashboard | Card `type` | Is |
|---|---|---|
| A button | `custom:tangram-button` | the [button](#button) |
| A list | `custom:tangram-list` | the [list](#list) |
| A row of badges | `custom:tangram-badges` | the [badges](#badges) card |
| A group of cards under a title | `custom:tangram-group` | the [group](#group) |
| Cards in tabs | `custom:tangram-tabs` | [tabs](tabs.md): one tab's cards at a time |
| A camera, artwork or image | `custom:tangram-picture` | the [picture](#picture) |
| Parts one after another in one card | `custom:tangram-stack` | the [stack](#stack) |
| Parts where you put them in one card | `custom:tangram-canvas` | the [canvas](#canvas) |
| A heading over cards | `custom:tangram-heading` | the [heading](#heading) |
| A pop-up | `custom:tangram-popup` | the [pop-up](#pop-up): cards that open over the dashboard |
| A nav bar | `custom:tangram-nav-bar` | the [nav bar](#nav-bar): badges fixed to the bottom of the view |
| A badge (in the dashboard's badges) | `custom:tangram-badge` | the [badge](#badge), or a tangram that renders one |
| A tangram | `custom:tangram-card` | an instance: `tangram`, `params`, `slots` |
| A section made from a tangram | section `strategy: { type: custom:tangram }` | an instance of a tangram that draws a section |

**Two ways to write a type.** Home Assistant reads what is on a dashboard, so a card there has its
full name, `custom:tangram-button`. Inside one of our cards or a tangram, this library reads it, and
the name is short: `button`. The same goes for all of them:

| | On a dashboard | Inside a card or a tangram |
|---|---|---|
| A button | `type: custom:tangram-button` | `type: button` |
| A tangram | `type: custom:tangram-card` | `type: tangram` |
| A card of Home Assistant's own, or another library's | its own type | [`type: ha_card`](#other-cards), with the card in `card` |

Some components are only parts, with no card of their own: rows, sub-buttons, steppers, icons,
texts, shapes, dividers. Each section below says its **level**: a part goes inside a card, a card stands on
a dashboard, a section holds cards.

The **standard tangrams**, `light`, `climate`, `cover` and the rest (one for each common
kind of entity, plus a heading, a room, a device group, a media player's artwork and something to
run: a scene, a script or a button), ship with Tangram Studio. Use them by name, as below. Change
one in the Studio and every card made from it follows; only the change is kept, and the rest is
updated with the integration ([Extending a tangram](tangrams.md#extending-a-tangram)). Their pages
are under Examples.

```yaml
type: custom:tangram-card
tangram: light
params: { entity: light.kitchen, name: Kitchen }
slots:
  more:
    - { icon: mdi:timer-outline, tap_action: { action: more-info } }
```

Each card has an editor in two tabs: **Options**, in boxes such as Text, Icon, Controls and When pressed,
and **Style**. Parts inside a card (sub-buttons, rows, badges, the cards of a section) are edited there
as a list, each with the same two. Every option has a field there, also those of a tangram inside another; YAML is never needed.

## Button

The main card: an icon, a title and a subtitle, with anything from sub-buttons to a slider. Level:
card.

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, rgb_color: [255, 180, 107], min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } } } -->

```yaml
type: custom:tangram-button
entity: light.kitchen
tint: true
slider: { show_value: always }
tap_action: { action: toggle }
icon_tap_action: { action: more-info }
sub_buttons:
  - { entity: light.kitchen, slider: { control: color_temp }, icon: mdi:thermometer }
```

<!-- options: button -->

In a tall place, such as three rows of a section or beside a taller card, a button with the `horizontal`
layout uses the height. Its icon and controls are at the top and its text at the bottom; with a bottom row,
that row is at the bottom and the text stays at the top. Where the button is taller than it is wide, its
slider fills upwards, unless it has a `direction`.

Unavailable, its entity greys out and says so; missing, it says "Entity not found".

## Sub-button

A small button inside a button, a row or a heading. Level: part.

<!-- live: { fan.bedroom: { state: "on", attributes: { friendly_name: Bedroom fan, percentage: 50, preset_mode: auto, preset_modes: [auto, sleep, breeze], supported_features: 9 } } } -->

```yaml
type: custom:tangram-button
entity: fan.bedroom
sub_buttons:
  - { entity: fan.bedroom, menu: { list: preset_modes, show_arrow: true } }
  - { icon: mdi:power, tap_action: { action: perform-action, perform_action: script.all_off } }
```

<!-- options: sub_button -->

Inside a button, `type: sub_button` can be left out. A sub-button with nothing to show or do is
hidden. Another [card](#a-card-inside-a-button-or-a-row) can stand among them.

## Row

One line of a [list](#list): icon, title, subtitle and a value. Level: part.

<!-- live: { binary_sensor.front_door: { state: "off", attributes: { friendly_name: Front door, device_class: door }, last_changed: 2h }, lock.back_door: { state: locked, attributes: { friendly_name: Back door } } } -->

```yaml
type: custom:tangram-list
rows:
  - { entity: binary_sensor.front_door, subtitle: { last_changed: true } }
  - entity: lock.back_door
    sub_buttons:
      - icon: mdi:lock-open-variant
        tap_action:
          action: perform-action
          perform_action: lock.unlock
          target: { entity_id: lock.back_door }
```

<!-- options: row -->

### Rows to type in or press

As on Home Assistant's entities card, some entities get a control in place of their value:

- an `input_text` or `text`, and an `input_number` or `number` in box mode, a box to type in. What is
  typed is sent on Enter or on leaving the box, once it is valid (length, pattern, minimum, maximum);
  what is wrong shows under the row;
- a `button` or `input_button`, a Press button, greyed out while unavailable.

## List

A card of rows. Level: card. Its title is a [heading](#heading) in a [stack](#stack).

<!-- live: { sensor.cpu_temperature: { state: "48.5", attributes: { friendly_name: CPU temperature, unit_of_measurement: °C, device_class: temperature }, last_changed: 5m }, sensor.disk_free: { state: "212", attributes: { friendly_name: Disk, unit_of_measurement: GB } } } -->

```yaml
type: custom:tangram-stack
style: { header_size: 16, header_weight: 500 }
parts:
  - { type: heading, heading_style: card, title: { text: Server }, icon: mdi:server }
  - type: list
    rows:
      - { entity: sensor.cpu_temperature, subtitle: { last_changed: true } }
      - { entity: sensor.disk_free, value: [state, { text: free }] }
```

<!-- options: list -->

Another [card](#a-card-inside-a-button-or-a-row) can stand between the rows. A button, or a tangram that
draws one, is not a row: put those in a [stack](#stack).

### Rows for what fits now

A row [repeated over a filter](filters.md) is there for each entity that fits it now:

<!-- live: { light.table: { state: "on", attributes: { friendly_name: Table }, last_changed: 5m }, light.ceiling: { state: "on", attributes: { friendly_name: Ceiling }, last_changed: 2h } } -->

```yaml
type: custom:tangram-list
rows:
  - $each: { filter: { domain: light, state: "on" }, sort: last_changed }
    empty: All lights are off
    render: { subtitle: { last_changed: true }, tap_action: { action: toggle } }
```

With `entity` and `attribute` in place of a filter, there is a row for each item of the list that
attribute holds. A text item is the row's title; for items that are mappings, `title` and `subtitle`
name the fields shown. A template in the row reads its item as `item` and its place, from 1, as
`index`:

```yaml
type: custom:tangram-list
rows:
  - $each:
      entity: sensor.last_events
      attribute: recent          # ["08 Dec 21:04:12 · Armed · Alex", ...]
      max: 10
    render:
      show_icon: false
      bullet: { template: "{{ 'mdi:alert' if 'Alarm' in item else 'mdi:circle-small' }}" }
      bullet_color: { template: "{{ 'red' if 'Alarm' in item else 'grey' }}" }
```

## Badge

A small pill: an icon and a short line, with an optional smaller line above it. Level: part; used
alone as `custom:tangram-badge` in a dashboard's badges. Others sit in a [badges](#badges) card or a
[nav bar](#nav-bar).

<!-- live: { sensor.outside_temperature: { state: "3.5", attributes: { friendly_name: Outside, unit_of_measurement: °C, device_class: temperature } }, binary_sensor.front_door: { state: "on", attributes: { friendly_name: Front door, device_class: door } }, alarm_control_panel.home: { state: armed_home, attributes: { friendly_name: Alarm, supported_features: 7 } } } -->

```yaml
type: custom:tangram-badges
badges:
  - { entity: sensor.outside_temperature, subtitle: { text: Outside } }
  - { entity: binary_sensor.front_door, tint: true }
  - { entity: alarm_control_panel.home, tint: true, menu: {} }   # tap to arm or disarm
```

<!-- options: badge -->

## Badges

A card holding a row of badges. Level: card.

<!-- live: { person.someone: { state: home, attributes: { friendly_name: Alex } }, sensor.outside_temperature: { state: "3.5", attributes: { friendly_name: Outside, unit_of_measurement: °C, device_class: temperature } }, binary_sensor.frost: { state: "on", attributes: { friendly_name: Frost, device_class: cold } } } -->

```yaml
type: custom:tangram-badges
badges:
  - { entity: person.someone, title: name }
  - entity: sensor.outside_temperature
    color: { map: { "on": red }, default: blue, entity: binary_sensor.frost }
  - type: spacer
  - { icon: mdi:cog, tap_action: { action: navigate, navigation_path: /config } }
```

<!-- options: badges -->

With `bar` it is a nav bar that goes anywhere a card does, such as at the top of a view or in a
section, a [group](#group) or a [stack](#stack):

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, rgb_color: [255, 180, 107], min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } } } -->

```yaml
type: custom:tangram-badges
bar: true
highlight: current
align: center
badges:
  - { icon: mdi:sofa, title: { text: Living }, tap_action: { action: navigate, navigation_path: /home/living } }
  - { icon: mdi:bed, title: { text: Bedroom }, tap_action: { action: navigate, navigation_path: /home/bedroom } }
  - { entity: light.kitchen, tint: true }
```

## Slider

A slider as a card of its own, a wide bar. Level: part, usable as a card.

<!-- live: { media_player.living_room: { state: playing, attributes: { friendly_name: Living room speaker, volume_level: 0.4, supported_features: 4 } } } -->

```yaml
type: slider
entity: media_player.living_room
name: Volume
show_value: always
```

<!-- options: slider -->

## Stepper

Minus and plus buttons with a value, on their own. Level: part.

<!-- live: { climate.bedroom: { state: heat, attributes: { friendly_name: Bedroom, temperature: 20, current_temperature: 19.5, min_temp: 7, max_temp: 30, target_temp_step: 0.5, hvac_modes: ["off", heat], supported_features: 1 } } } -->

```yaml
type: stepper
entity: climate.bedroom
name: Bedroom
```

<!-- options: stepper -->

## Icon

An icon on its own. Level: part.

<!-- live: { fan.bedroom: { state: "on", attributes: { friendly_name: Bedroom fan, percentage: 50 } } } -->

```yaml
type: icon
entity: fan.bedroom
tap_action: { action: toggle }
when:
  - if: { condition: state, state: "on" }
    set: { animation: spin }
```

<!-- options: icon -->

## Shape

A plain drawing in one colour, for a card with a look of its own: a circle, a ring, a line, a blob or a
path copied from an SVG file. Level: part. On a [canvas](#canvas) it stands behind or around other parts,
as here, where a ring says who is home. The blob would make the canvas taller, so an offset below zero lets it
run out of the card:

<!-- live: { person.anna: { state: home, attributes: { friendly_name: Anna } } } -->

```yaml
type: custom:tangram-canvas
min_height: 88
elements:
  - type: shape
    shape: blob
    variation: 4
    size: 180
    color: teal
    opacity: 12
    place: { at: top_right, x: -40, y: -100 }
  - type: shape
    shape: ring
    entity: person.anna
    size: 60
    color: disabled
    place: { at: left, x: 14 }
    when:
      - if: { condition: state, state: home }
        set: { color: green }
  - type: icon
    entity: person.anna
    style: { icon_size: 32 }
    place: { at: left, x: 28 }
  - type: text
    entity: person.anna
    subtitle: state
    place: { at: left, x: 90 }
```

With an `entity` and no `color` it has the colour of that entity's state, as an icon has. It changes with
a state through **Changes when**, and can [move](common.md#movement), but follows no value:
a ring does not fill up. A press goes through it to the card it is on. A screen reader does not mention
it, so let a text say what its colour does.

With a `width` or a `height` in its `place` it fills that instead of its `size`; with both, it is
stretched. So a path with `place: { at: bottom, width: 100%, height: 40 }` is a wave along the bottom of
the card, however wide that is, and a line with both and a `rotate` such as `45` goes from corner to corner.

For `path`, open the SVG file in a text editor and copy what stands in `d="..."`. It is filled with the
colour; a drawing made of outlines, as many icon sets are, needs a `thickness` too. Only the drawing itself
counts for its `size`, not the empty space around it. Several paths in one
colour can be one `path`, one after another, where each begins with a capital `M`. For a drawing in several
colours, use a shape for each, or a [picture](#picture).

`dash` draws a ring, a line or an outline in dashes (round dots where `dash` is no more than `thickness`), and with `animation: flow` they run along it: where
power goes, or water.

<!-- options: shape -->

## Text

A line on its own. Level: part.

<!-- live: { sensor.washer: { state: rinsing, attributes: { friendly_name: Washer }, last_changed: 25m } } -->

```yaml
type: text
entity: sensor.washer
subtitle: [state, { last_changed: true }]
```

<!-- options: text -->

## Heading

A heading over cards, as Home Assistant's heading card: a title, or a smaller subtitle in the
secondary text colour, with an icon before it, on the view's background. While a tap does something,
an arrow follows it. Sub-buttons can stand at its end, in line with those of
the cards under it. Level: card.

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: brightness, supported_color_modes: [brightness] } }, sensor.kitchen_temperature: { state: "21.5", attributes: { friendly_name: Kitchen temperature, unit_of_measurement: "°C", device_class: temperature } } } -->

```yaml
type: custom:tangram-heading
title: { text: Kitchen }
icon: mdi:silverware-fork-knife
line: true
sub_buttons:
  - { entity: sensor.kitchen_temperature, title: state }
  - { entity: light.kitchen, tap_action: { action: toggle } }
```

<!-- options: heading -->

## Other cards

Any card, Home Assistant's own or a custom one, inside one of ours or a tangram, passed on as it
is. Level: card, and it can also stand [inside a button or a row](#a-card-inside-a-button-or-a-row).

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, rgb_color: [255, 180, 107], min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } } } -->

```yaml
type: ha_card
card:
  type: tile
  entity: light.kitchen
  features: [{ type: light-brightness }]
```

<!-- options: ha_card -->

It redraws on every change in the house, since what the card reads cannot be known. Where it stands
is the `ha_card`'s: a `grid_options` or `visibility` given to the card inside, as on a dashboard, is
moved to the `ha_card` (both `visibility` lists hold).

In a tangram, the card inside takes inputs as any part does, so any card can be made
a tangram, with variants and made-up states in the Studio: see
[Any card in a tangram](tangrams.md#any-card-in-a-tangram).

### A card inside a button or a row

A button that does most of what you want need not be given up for the one thing it does not draw. Let
the other card do that, inside it: put it where a [sub-button](#sub-button) goes, in a button's
`sub_buttons` or `bottom`, or in a row's or a heading's `sub_buttons`. In the Studio, **Other card** is
in the menu that adds one. Here a washing machine's button has a small table under its text, from Home
Assistant's markdown card:

```yaml
type: custom:tangram-button
entity: sensor.washing_machine
bottom:
  - type: ha_card
    card:
      type: markdown
      content: |
        | Program | Spin | Ready |
        |:--|:--|:--|
        | Cotton 40 | 1400 | 14:30 |
```

<!-- example: cards_inside card -->

It stands on the button itself: its own background, border and shadow are left out, as long as it takes
them from Home Assistant's theme, as most cards do. In `sub_buttons` it is 110 px wide; in `bottom`, or
with `sub_position: bottom`, as wide as there is room; `width` sets another. It is as tall as it draws
itself, and the button grows with it. A press on it is for it, and one beside it is for the button.

First look whether a part does it: for a sensor's graph, a [stack](#stack) of a button and a
[graph](#graph) needs no other card. And if several buttons have the same card in them, make that button
[a tangram](tangrams.md), so that it is written once.

A [list](#list) takes one among its `rows` too:

```yaml
type: custom:tangram-list
rows:
  - entity: light.kitchen
  - type: ha_card
    card: { type: tile, entity: light.kitchen, features: [{ type: light-brightness }] }
```

The special rows of Home Assistant's entities card, such as `type: attribute`, are not cards and do not
work here.

## Picture

A picture with parts of this library over it: a camera, a media player's artwork, any entity's
picture, or an image at an address. It covers Home Assistant's picture-entity, picture-glance and
picture-elements cards, and is shaped as they are (12px corners, a 1px border) whatever shape a
theme gives other cards; a theme or `style` shapes it with `picture_radius` and
`picture_border_width`. Level: card.

<!-- live: { media_player.living_room: { state: playing, attributes: { friendly_name: Living room, entity_picture: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3ClinearGradient id='g' x2='1' y2='1'%3E%3Cstop stop-color='%23234'/%3E%3Cstop offset='1' stop-color='%23b68'/%3E%3C/linearGradient%3E%3Crect width='16' height='9' fill='url(%23g)'/%3E%3C/svg%3E", media_title: Clair de lune, media_artist: Debussy, media_duration: 300, media_position: 120, supported_features: 16437 } } } -->

```yaml
type: custom:tangram-picture
entity: media_player.living_room
aspect_ratio: "16:9"
progress: true
elements:
  - type: button
    place: band               # along the bottom
    entity: media_player.living_room
    show_icon: false
    title: [{ attribute: media_title }]
    commands: { buttons: [previous, play_pause, next] }
    style: { background: transparent, border_width: 0 }
```

A camera, with a light to switch and a badge placed over it:

```yaml
type: custom:tangram-picture
entity: camera.front_door
camera_view: live
aspect_ratio: "16:9"
elements:
  - type: button
    place: band
    entity: camera.front_door
    show_icon: false
    sub_buttons:
      - { entity: light.porch, tap_action: { action: toggle } }
  - { type: badge, entity: binary_sensor.front_door, place: { at: top_right, x: 8, y: 8 } }
```

<!-- options: picture -->

**Where an element goes.** `place: band` puts it in a band along the bottom, in white over a
gradient; several stand one above another. Any other `place` is [as on a canvas](#where-a-part-stands),
with one difference: right to left, `left` and `right` stay as they are, because the picture does not
turn around. To keep a part over one thing in the picture at any width, give its offset from the
middle in percent, such as `place: { x: "35%", y: "-38%" }`, and give the picture an `aspect_ratio`.

**Opening another entity.** Where the picture is a camera's light stream, a press can open the one in
full quality: `tap_action: { action: more-info, entity: camera.front_door_hd }`, and the same in
`hold_action`.

The `media_artwork` tangram is a media player made of it: its artwork, what it plays, previous, next and
play or pause, and its progress.

## Group

Cards on twelve columns of their own, as one card: a room.
Its title is a [heading](#heading) among its cards. Level: card.

<!-- live: { light.living_room: { state: "on", attributes: { friendly_name: Lamp, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, rgb_color: [255, 180, 107], min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } }, binary_sensor.living_room_window: { state: "off", attributes: { friendly_name: Window, device_class: window } } } -->

```yaml
type: custom:tangram-group
columns: 2
cards:
  - { type: heading, heading_style: card, title: { text: Living room }, icon: mdi:sofa }
  - { type: tangram, tangram: light, params: { entity: light.living_room } }
  - { type: button, entity: binary_sensor.living_room_window }
```

<!-- options: group -->

`columns` is how many cards stand side by side. For one card of another width, give that card
`grid_options: { columns: 12 }`: there it is Home Assistant's own count, 12 for the whole width and 6 for half.
With `min_width: 150`, fewer stand side by side where each would be narrower than 150 px, so names stay
readable on a phone. A card that is the only one under a heading takes the whole row; one
whose neighbour is only hidden keeps its share, so nothing moves when that comes back.

While every card in it but its headings is hidden, a group is hidden too and takes no place.

## Stack

Parts one after another in one card: a list with a footer row under a line, two buttons side by
side, a picture over a list. Level: card. Where a [group](#group) places cards, each in its own
frame, a stack is one card: a part that is a card on its own, such as a list or a button, is drawn
here without its frame, and a part, such as a row or a text, in the padding it would have as a
card. It takes any card but a pop-up: a group, tabs or a [card of another kind](#other-cards) too.

A button, slider, list, picture or stack in it with `frame: true` is a card of its own there, apart
from the others. Where every part has one, the stack draws no card around them. The space between
them is a section's, or the stack's `gap`. It does not change how wide a `width` condition finds
each part, so parts can be apart while there is room, and one card once they are narrow, as in the
standard `lights`.

<!-- live: { sensor.washer: { state: rinsing, attributes: { friendly_name: Washer }, last_changed: 25m }, sensor.washer_power: { state: "480", attributes: { friendly_name: Power, unit_of_measurement: W, device_class: power } }, input_button.washer_done: { state: unknown, attributes: { friendly_name: Emptied } } } -->

```yaml
type: custom:tangram-stack
parts:
  - type: list
    rows:
      - { entity: sensor.washer, icon: mdi:washing-machine, subtitle: { last_changed: true } }
      - { entity: sensor.washer_power }
  - { type: divider }
  - { type: row, entity: input_button.washer_done, icon: mdi:basket-check }
```

<!-- options: stack -->

A hidden part takes no place. While every part but its dividers, spacers and headings is hidden, a
stack is hidden too, headings and all.

For example, a list kept in an attribute, with a row under a line to clear it, shown only while
there is something to clear:

```yaml
type: custom:tangram-stack
parts:
  - { type: heading, heading_style: card, title: { text: Alarm events } }
  - type: list
    rows:
      - $each: { entity: sensor.last_events, attribute: recent, max: 25 }
        render: {}
  - type: divider
  - type: row
    entity: input_button.clear_events
    icon: mdi:delete-sweep
    title: { text: Clear }
    visibility:
      - { condition: state, entity: sensor.last_events, attribute: recent, state_not: "" }
```

In a tangram, the same is a footer for any content, given in slots:

```yaml
tangram: card_footer
slots:
  content: { accepts: card }
  footer: { accepts: row }
render:
  type: stack
  parts:
    - { $slot: content }
    - { type: divider }
    - { $slot: footer }
```

## Canvas

A card where each part stands where you put it, one over another: a large icon that runs out of a
corner, the name and the temperature over it, and a button in each corner on the right. Level: card. A
[stack](#stack) is the better choice for parts that come one after another, as it makes room for each
of them; on a canvas a long text can run under what stands beside it.

<!-- live: { light.living_room: { state: "on", attributes: { friendly_name: Living room, brightness: 178, supported_color_modes: [brightness], color_mode: brightness } }, sensor.living_room_temperature: { state: "21.4", attributes: { friendly_name: Temperature, unit_of_measurement: "°C", device_class: temperature } }, media_player.living_room: { state: playing, attributes: { friendly_name: Speaker, supported_features: 16437 } } } -->

```yaml
type: custom:tangram-canvas
min_height: 140
elements:
  - type: icon
    entity: light.living_room
    icon: mdi:sofa
    style: { icon_size: 104 }
    place: { at: bottom_left, x: -16, y: -20 }
  - type: text
    title: { text: Living room }
    subtitle: [{ state: sensor.living_room_temperature }]
    place: { at: top_left, x: 16, y: 12 }
  - type: sub_button
    entity: light.living_room
    icon: mdi:lightbulb
    tap_action: { action: toggle }
    place: { at: top_right, x: 12, y: 12 }
  - type: sub_button
    entity: media_player.living_room
    icon: mdi:speaker
    place: { at: bottom_right, x: 12, y: 12 }
```

It takes what a stack does, but dividers and spacers. A card in it, such as a list, is drawn without
its frame, unless it has `frame: true`. The later ones in the list are on top. It is as tall as its
tallest part with its offset in pixels, or `min_height` or `aspect_ratio` where that is more. An
offset or a height in percent, or an offset from the middle, adds none. What goes past its edges is cut off at the card's corners.
With `tap_action` a press anywhere beside the parts does something too, such as opening the room's page.

<!-- options: canvas -->

### Groups

A canvas can hold a canvas. Parts that belong together go on one of their own, as large as the card, and one
`visibility` or `when` there is for all of them. Its `name` is what the Studio's list of parts calls it:

```yaml
- type: canvas
  name: Rain
  visibility: [{ condition: state, entity: weather.home, state: [rainy, pouring] }]
  place: { at: top, width: 100%, height: 100% }
  elements: []  # the clouds and the drops
```

A [shape](#shape) too can be many: a `path` may begin again with each `M`, so all the drops of a rain in one
colour are one shape.

### Where a part stands

In the Studio, drag a part to its place. Near a side it is pinned to that side, and in the middle
third to the middle, across and down alike. It keeps that distance when the card gets wider or
taller. On a narrower card, parts pinned to opposite sides come closer, and can end up one over
another. **Where it stands**, in the part's
Style, has the same in numbers.

In YAML, `place` is a word where that is all: `top_left`, `top`, `top_right`, `left`, `center`, `right`,
`bottom_left`, `bottom` or `bottom_right`. With an offset or a size it is:

<!-- options: place block -->

A part moves with its own entity: with a rule, `when` sets another `place`. A shape, or a canvas with shapes in it, glides there, unless the
system asks for less motion; any other part is there at once. Any value of `place` can also be a
[map by state](common.md#values-that-change-with-the-state). One that follows a number, such as a
level that rises, needs a template, which Home Assistant works out: made-up states do not reach it. Right
to left, `left` and `right` change over, as everything in a card does; over a picture they stay.

```yaml
type: icon
entity: cover.garage
place: { at: bottom, y: 8 }
when:
  - if: { condition: state, state: open }
    set: { place: { at: top, y: 8 } }
```

## Divider

A line between two parts, `{ type: divider }`. Level: part. Where it is put decides how it
stands:

- in a [stack](#stack), across the card, as Home Assistant's entities card draws above its footer:
  1px of `--divider-color`; in a horizontal stack, upright between the parts;
- among the [sub-buttons](#sub-button) of a button or a row, upright between them, and as tall as all
  the rows with `sub_rows`. First in a button's `sub_buttons`, it parts them from its `commands`.

It is drawn only where a part shows on each side of it, and once between them, so a part that hides
takes its line with it.

<!-- live: { light.desk: { state: "on", attributes: { friendly_name: Desk, brightness: 180, color_mode: color_temp, color_temp_kelvin: 3000, rgb_color: [255, 180, 107], supported_color_modes: [color_temp] } }, sensor.desk_power: { state: "42", attributes: { friendly_name: Desk power, unit_of_measurement: W, device_class: power } } } -->

```yaml
type: custom:tangram-button
entity: light.desk
sub_buttons:
  - { entity: sensor.desk_power, title: state }
  - { type: divider }
  - { icon: mdi:timer-outline }
```

<!-- options: divider -->

Its colour, thickness and spacing are the [theme variables](theme-variables.md#stacks)
`--tangram-divider-color`, `--tangram-divider-width` and `--tangram-divider-spacing`; among
sub-buttons, its height and spacing are
[`--tangram-sub-divider-height` and `--tangram-sub-divider-spacing`](theme-variables.md#sub-buttons-plus-and-minus).

## Spacer

`{ type: spacer }` grows: in a horizontal [stack](#stack) or among [badges](#badges) it pushes what
follows to the far end, small parts as wide as they draw; vertically, it takes the height left.
Level: part.

<!-- live: { person.someone: { state: home, attributes: { friendly_name: Alex } }, sensor.outside_temperature: { state: "3.5", attributes: { friendly_name: Outside, unit_of_measurement: °C, device_class: temperature } } } -->

```yaml
type: custom:tangram-badges
badges:
  - { entity: person.someone, title: name }
  - { type: spacer }
  - { entity: sensor.outside_temperature }
```

<!-- options: spacer -->

## Graph

A history line edge to edge, Home Assistant's own graph as its entities card draws in its footer:
put it in a [stack](#stack) under a list (with `padding: "8 8 0"`, as there) or a button. Level:
part. A press opens more-info. It draws real history, not the Studio's made-up states; the line here
is made up.

<!-- live: { sensor.outside_temperature: { state: "3.5", attributes: { friendly_name: Outside, unit_of_measurement: °C, device_class: temperature } } } -->

```yaml
type: custom:tangram-stack
parts:
  - { type: button, entity: sensor.outside_temperature }
  - { type: graph, entity: sensor.outside_temperature, hours_to_show: 24 }
```

<!-- options: graph -->

## Forecast

The coming days or hours of a weather entity, side by side: when, the conditions, the temperature and
the low. Put it in a [stack](#stack) under a button, as the `weather` tangram does. Level: part.

<!-- live: { weather.home: { state: partlycloudy, attributes: { friendly_name: Home, temperature: 18, temperature_unit: °C, forecast: [{ datetime: "2026-06-01T12:00:00", condition: partlycloudy, temperature: 21, templow: 12 }, { datetime: "2026-06-02T12:00:00", condition: sunny, temperature: 24, templow: 13 }, { datetime: "2026-06-03T12:00:00", condition: rainy, temperature: 17, templow: 11 }, { datetime: "2026-06-04T12:00:00", condition: cloudy, temperature: 18, templow: 10 }] } } } -->

```yaml
type: custom:tangram-stack
parts:
  - { type: button, entity: weather.home, subtitle: [state, { attribute: temperature }] }
  - { type: forecast, entity: weather.home, forecast_type: daily, forecast_slots: 4 }
```

<!-- options: forecast -->

It is hidden while the entity has no such forecast. For the Studio's made-up states and a tangram's
variants, give the forecast as a `forecast` attribute: a list of `{ datetime, condition, temperature,
templow }`. For `twice_daily`, add `is_daytime`.

## Pop-up

Cards that open over the dashboard, and take no place in its grid. While the dashboard is being
edited, and in the Studio, the pop-up shows its cards in place, with an Open button. Level: card.

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, rgb_color: [255, 180, 107], min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } }, binary_sensor.door: { state: "off", attributes: { friendly_name: Door } } } -->

```yaml
type: custom:tangram-popup
hash: kitchen                 # opened by going to #kitchen
header:                       # parts side by side, before the close button
  - type: button
    entity: light.kitchen
    icon: mdi:silverware-fork-knife
    title: { text: Kitchen }
    tap_action: { action: toggle }
cards:                        # what a section takes, except another pop-up
  - { type: tangram, tangram: light, params: { entity: light.kitchen } }
open_when: [{ condition: state, entity: binary_sensor.door, state: "on" }]
close_after: 30
```

<!-- options: popup -->

**Its size and look** are the theme's: `--tangram-popup-width`, `--tangram-popup-radius`,
`--tangram-popup-background` and `--tangram-popup-backdrop-color`.

**Opening by itself.** `open_when` opens the pop-up when its conditions come to hold, not when the
page opens while they already do, and closes it when they stop, unless it says `stay_open: true`. `close_when` closes it however it was
opened; conditions that hold already when it opens wait for the next change. So a pop-up can close on
success and stay open on a failure:
`close_when: [{ condition: state, entity: sensor.sign_in, state: success }]`.

**Opening it.** Any of these adds an entry to the browser's history, so the back button (or a phone's
back gesture) closes it:

- Home Assistant's own `navigate` action to `"#kitchen"`, from any card.
- `{ action: popup, popup: kitchen }` on one of our components.
- `{ action: popup, tangram: room, params: {...}, slots: {...} }`: a tangram that is on no
  dashboard. A pop-up tangram opens as it is; a section's cards, or one card, open in a pop-up,
  with the heading they begin with, if any, as its title.
- From Home Assistant's own cards, the same through their `fire-dom-event` action:
  `{ action: fire-dom-event, tangram_popup: { tangram: room, params: {...} } }` or
  `tangram_popup: { popup: kitchen }`.

**Closing it:** the close button, Escape, a click outside it (unless `close_outside: false`), its `open_when` stopping, `close_inside`, `close_after`, going back, or, on a narrow screen
where it is a sheet from the bottom, pulling it down by its grip. A pop-up opened from a link that
ends in its hash closes to the same page without the hash. A pop-up in a section tangram is part of
the section, so a room can carry its own pop-up.

It is drawn with the browser's own `<dialog>`: focus stays inside while it is open, the page behind
cannot be used, and its name is its title (or its entity's name). With reduced motion it does not
slide or grow. A more-info dialog opened from inside it opens above it.

## Nav bar

A bar of [badges](#badge) fixed to the bottom of the view, to move between views and open pop-ups.
For the same bar elsewhere, a [badges](#badges) card has `bar`.
It takes no place in the grid; while the dashboard is being edited, and in the Studio, it is drawn
in place. Level: card.

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, rgb_color: [255, 180, 107], min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } } } -->

```yaml
type: custom:tangram-nav-bar
badges:
  - { icon: mdi:sofa, title: { text: Living }, tap_action: { action: navigate, navigation_path: /home/living } }
  - { icon: mdi:bed, title: { text: Bedroom }, tap_action: { action: navigate, navigation_path: /home/bedroom } }
  - { entity: light.kitchen, tap_action: { action: popup, popup: kitchen } }
sort: last_changed
```

<!-- options: nav_bar -->

To share one nav bar between views, make it a tangram and put an instance of it on each view, as in
[A dashboard with several views](/ha-tangram-studio/several-views/). One
nav bar is drawn per page: a second shows in the editor with a note and draws nothing. On a wide
screen the bar sits beside the sidebar, as wide as the view, and the view leaves room at its end
so its last cards are not under it; on a narrow one it spans the screen and scrolls sideways when
the badges do not fit. It is a navigation landmark, and the marked badge says so to screen readers
(`aria-current`). An open pop-up covers it.

## Section

Cards on a section's twelve columns. Level: section.

<!-- options: section -->

A tangram that draws a section is put on a dashboard as a section whose strategy is `custom:tangram`:

```yaml
sections:
  - strategy:
      type: custom:tangram
      tangram: room
      params: { area: living_room, exclude: [light.spare] }
      slots:
        more:
          - { type: button, entity: cover.living_room_window, grid_options: { columns: 6 } }
```

Inside a card, such as a [tab](#tabs), a [group](#group), a [stack](#stack) or a
[pop-up](#pop-up), or in another section, the same tangram is a [group](#group): its cards stand on
twelve columns of their own there. So a card can have a tab for each room:

```yaml
type: custom:tangram-tabs
tabs:
  - name: Kitchen
    cards: [{ type: tangram, tangram: room, params: { area: kitchen } }]
  - name: Bedroom
    cards: [{ type: tangram, tangram: room, params: { area: bedroom } }]
```

A section with a pop-up or a nav bar among its cards cannot be put inside a card.

## Behaviour common to all

- **Keyboard and screen readers.** Everything that can be pressed is a button, reachable with Tab,
  named after its entity or what it does, with its state read after the name. Enter or Space taps,
  held for half a second holds, pressed twice quickly double-taps, and Shift+F10 or the Menu key
  lists every action to pick from; a screen reader is told what a hold or double tap does. Sliders
  and steppers say their value. Lists of choices are menus that the arrow keys move through, and
  Escape closes them and goes back to what opened them. More in
  [Accessibility](https://tangram-studio.github.io/ha-tangram-studio/accessibility/).
- **Right to left.** In a right-to-left language the layout mirrors, badges on an icon's corner move
  to its other side, scrolling text runs the other way, and readings such as "21.5 °C" keep their own
  direction.
- **On and off.** A tint fades over 1.5 s, an icon's colour changes over 0.3 s,
  and a slider's fill and a sub-button's tint over 0.5 s.
- **Less motion.** With the system set to reduce motion, all of these stop, and so does every
  [movement](common.md#movement) of a part, an icon or a subtitle, and scrolling text. A part that
  comes or goes does so at once.
- **Redrawing.** A component redraws only when an entity it names changes, or something every
  component reads (language, theme, user). A template that picks the entity, or another card inside
  it, makes it redraw on every change.
