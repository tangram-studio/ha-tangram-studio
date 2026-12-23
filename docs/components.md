# Components

Every component: what it is for, an example and its options. Colours, sizes and fonts are on the
[Theming](theming.md) page; tangrams, their parameters, slots and loops on the
[Tangrams](tangrams.md) page.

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
| A heading over cards | `custom:tangram-heading` | the [heading](#heading) |
| A pop-up | `custom:tangram-popup` | the [pop-up](#pop-up): cards that open over the dashboard |
| A nav bar | `custom:tangram-nav-bar` | the [nav bar](#nav-bar): badges fixed to the bottom of the view |
| A badge (in the dashboard's badges) | `custom:tangram-badge` | the [badge](#badge), or a tangram that renders one |
| A tangram | `custom:tangram-card` | an instance: `tangram`, `params`, `slots` |
| A section made from a tangram | section `strategy: { type: custom:tangram }` | an instance of a section-level tangram |

**Two ways to write a type.** Home Assistant reads what is on a dashboard, so a card there has its
full name, `custom:tangram-button`. Inside one of our cards or a tangram, this library reads it, and
the name is short: `button`. The same goes for all of them:

| | On a dashboard | Inside a card or a tangram |
|---|---|---|
| A button | `type: custom:tangram-button` | `type: button` |
| A tangram | `type: custom:tangram-card` | `type: tangram` |
| A card of Home Assistant's own, or another library's | its own type | [`type: ha_card`](#other-cards), with the card in `card` |

Some components are only parts, with no card of their own: rows, sub-buttons, steppers, icons,
texts, dividers. Each section below says its **level**: a part goes inside a card, a card stands on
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

Each card has an editor in four tabs: General, Actions, Conditions and Look. Parts inside a card
(sub-buttons, rows, badges, the cards of a section) are edited there as a list, each with the same
tabs. Every option can also be written in YAML.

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

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture` | Its entity, a name in place of the entity's, its icon and colour (`picture: true` shows the entity's picture) |
| `area` | An area's id, such as `kitchen`: its name and icon where none are given, and Home Assistant's area controls among the `features` (`type: area-controls`), as the `area` tangram has them |
| `state_color`, `light_color` | `false`: without a `color`, the icon is `--state-icon-color`, not its state's colour; a light is not drawn in its own colour ([Colours](common.md#colours)) |
| `show_icon`, `icon_animation`, `icon_badge` | Hide the icon; `spin`, `pulse`, `blink` or `shake` it; a small mark on its corner (`{ icon, text, color }`) |
| `title`, `subtitle` | [Text lines](common.md#text-lines); `subtitle: false` leaves none. Left out, it is the state, unless a number's slider (`show_value: always`) or stepper already shows it |
| `subtitle_animation`, `scroll_text` | `pulse` or `blink` the subtitle; slide text that does not fit back and forth |
| `heading_level` | 1 to 6: with no tap action, its title is a heading of that level, so screen readers can move from one to the next, drawn at `--tangram-heading-title-size` and `-weight` |
| `layout` | `horizontal` (default), `vertical` (icon above the text) or `icon` (the icon alone) |
| `tint`, `contrast` | Colour the body while the entity is on, as strongly as the [theme](theming.md) says (not at all in the default look); `contrast` turns the text dark or light |
| `artwork` | `true`: the entity's picture, such as a media player's artwork, blurred behind the card (`--tangram-artwork-blur`, `--tangram-artwork-opacity`) |
| `slider`, `menu`, `stepper`, `commands` | A slider, menu, stepper or command buttons, each a block of options: see [Sliders, menus, steppers and commands](common.md#sliders-menus-steppers-and-commands) |
| `features`, `features_position` | Home Assistant's own card features, as a tile card takes them, `bottom` or `inline`; edited in its own features editor, as in a tile card's |
| `sub_buttons`, `bottom`, `sub_rows` | [Sub-buttons](#sub-button) beside the text (in up to 3 rows) and in a row below it, with [dividers](#divider) between them if wanted |
| `sub_position` | Left out, the sub-buttons move below when the text would get under `--tangram-text-min-width`; `bottom` always, `side` never |
| `line` | `true`: a line from the text to the sub-buttons |
| actions | `tap_action`, `hold_action`, `double_tap_action` ([defaults](common.md#actions)). With any `icon_tap_action`, `icon_hold_action` or `icon_double_tap_action`, the icon becomes a button of its own, with the same defaults for the ones left out |
| `ask_code` | `true`: a press that locks, unlocks or opens a lock asks for its [code](common.md#actions) first, if it takes one |

Unavailable, its entity greys out and says so; missing, it says "Entity not found".

## Sub-button

A small button inside a button or a row. Level: part.

<!-- live: { fan.bedroom: { state: "on", attributes: { friendly_name: Bedroom fan, percentage: 50, preset_mode: auto, preset_modes: [auto, sleep, breeze], supported_features: 9 } } } -->

```yaml
type: custom:tangram-button
entity: fan.bedroom
sub_buttons:
  - { entity: fan.bedroom, menu: { list: preset_modes, show_arrow: true } }
  - { icon: mdi:power, tap_action: { action: perform-action, perform_action: script.all_off } }
```

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture`, `state_color`, `light_color`, `show_icon`, `icon_animation` | As for a button |
| `title` | A [text line](common.md#text-lines) beside the icon; `false` for the icon alone |
| `icon_position` | Where the icon goes beside the text: `left`, `right`, `top`, `bottom` |
| `slider`, `menu` | A slider inside it, or a list to pick from |
| `tint`, `background`, `show_background` | Colour it while on (off unless set); its own background; or none |
| `fill_width`, `width`, `height` | Take the room left in its row; a fixed size in pixels |
| `with_parent` | Hide while the button's entity is unavailable or missing |
| actions | `tap_action`, `hold_action`, `double_tap_action` ([defaults](common.md#actions)) |
| `ask_code` | `true`: a press that locks, unlocks or opens a lock asks for its [code](common.md#actions) first, if it takes one |

Inside a button, `type: sub_button` can be left out. A sub-button with nothing to show or do is
hidden.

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

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture`, `state_color`, `light_color`, `show_icon`, `icon_animation` | As for a button, except that `state_color` is off unless set to `true` |
| `title`, `subtitle` | [Text lines](common.md#text-lines): the main line, and a smaller one under it |
| `input` | `false` shows the value of a text, number or button instead of a [box or a Press button](#rows-to-type-in-or-press) |
| `confirmation` | Asks before the Press button presses: `true`, or `{ text: "Restart the router?" }` |
| `value`, `value_color` | The value at the end (the state if left out; `false` for none) and its colour |
| `wrap` | Wrap long text instead of cutting it |
| `bullet`, `bullet_color` | A bullet before the title, and its colour: `true` for a disc, another character such as `"–"`, or an icon such as `mdi:check` |
| `sub_buttons` | Sub-buttons at its end, and [dividers](#divider) between them |
| actions | `tap_action`, `hold_action`, `double_tap_action` ([defaults](common.md#actions)) |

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

| Option | What it does |
|---|---|
| `rows` | The [rows](#row); `type: row` can be left out. Not needed with `rows_from` |
| `rows_from` | More rows after them, made while the card is drawn: one per entity that fits a `filter`, or one per item of a list in an entity's attribute ([below](#rows-made-while-drawn)) |
| `visible_rows` | Rows shown before the rest scroll, such as `5`: the list is as tall as its first five, and scrolls when there are more |
| `bullet`, `bullet_color` | Every row's [bullet](#row) and its colour, unless the row gives its own |

### Rows made while drawn

`rows_from` with a `filter` has a row for each [entity that fits](filters.md) now:

<!-- live: { light.table: { state: "on", attributes: { friendly_name: Table }, last_changed: 5m }, light.ceiling: { state: "on", attributes: { friendly_name: Ceiling }, last_changed: 2h } } -->

```yaml
type: custom:tangram-list
rows_from:
  filter: { domain: light, state: "on" }
  sort: last_changed
  row: { subtitle: { last_changed: true }, tap_action: { action: toggle } }
  empty: All lights are off
```

With `entity` and `attribute` instead, it has a row for each item of that list. A text item is the
row's title; for items that are mappings, `title` and `subtitle` name the fields shown. `max`,
`row` and `empty` work as with a filter; a template in `row` reads its item as `item` and its place, from 0,
as `index`:

```yaml
type: custom:tangram-list
rows_from:
  entity: sensor.last_events
  attribute: recent          # ["08 Dec 21:04:12 · Armed · Alex", ...]
  max: 10
  row:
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

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture`, `state_color`, `light_color`, `show_icon`, `icon_animation` | As for a button |
| `title`, `subtitle` | The main line (the state if left out; `false` for none), and a smaller line above it. With neither, it is only its icon, round |
| `menu` | A [list to pick from](common.md#sliders-menus-steppers-and-commands), opened by a tap |
| `background`, `tint` | Its background; colour it while on |
| actions | `tap_action`, `hold_action`, `double_tap_action` ([defaults](common.md#actions)) |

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

| Option | What it does |
|---|---|
| `badges` | The [badges](#badge) (`type: badge` can be left out) and [spacers](#spacer) |
| `badges_from` | More badges after them, one for each [entity that fits a filter](filters.md). `badges` can then be left out |
| `align` | How `badges` share the row: `start`, `center`, `end`, `justify` |
| `bar` | `true`: on a rounded bar, as the [nav bar](#nav-bar)'s. The bar is one line, which scrolls sideways when the badges do not fit |
| `highlight` | `current` marks the badge whose view or `#hash` the page is on, or whose pop-up is open; `none` (the default) marks nothing |
| `sort` | `last_changed`: the badges whose entity changed last come first (left out, as written). Spacers keep their places |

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

| Option | What it does |
|---|---|
| `entity` | Required: what it sets |
| `name`, `color` | As for a button |
| [Slider options](common.md#sliders-menus-steppers-and-commands) | Given directly, not under `slider:` |

## Stepper

Minus and plus buttons with a value, on their own. Level: part.

<!-- live: { climate.bedroom: { state: heat, attributes: { friendly_name: Bedroom, temperature: 20, current_temperature: 19.5, min_temp: 7, max_temp: 30, target_temp_step: 0.5, hvac_modes: ["off", heat], supported_features: 1 } } } -->

```yaml
type: stepper
entity: climate.bedroom
name: Bedroom
```

| Option | What it does |
|---|---|
| `entity` | Required: what it steps |
| `name` | As for a button |
| [Stepper options](common.md#sliders-menus-steppers-and-commands) | Given directly, not under `stepper:` |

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

| Option | What it does |
|---|---|
| `entity`, `icon`, `color`, `picture`, `state_color`, `light_color` | As for a button |
| `animation`, `badge` | As a button's `icon_animation` and `icon_badge` |
| actions | `tap_action`, `hold_action`, `double_tap_action` ([defaults](common.md#actions)) |

## Text

A line on its own. Level: part.

<!-- live: { sensor.washer: { state: rinsing, attributes: { friendly_name: Washer }, last_changed: 25m } } -->

```yaml
type: text
entity: sensor.washer
subtitle: [state, { last_changed: true }]
```

| Option | What it does |
|---|---|
| `entity`, `name` | What its [text lines](common.md#text-lines) read |
| `title`, `subtitle` | Its lines, as a button's |

## Heading

A heading over cards, as Home Assistant's heading card: a title, or a smaller subtitle in the
secondary text colour, with an icon before it, on the view's background. While a tap does something,
an arrow follows it. Level: card.

<!-- live: { zone.home: { state: "1" } } -->

```yaml
type: custom:tangram-heading
title: { text: Living room }
icon: mdi:sofa
line: true
```

| Option | What it does |
|---|---|
| `title`, `icon` | The heading, a [text line](common.md#text-lines), and an icon before it |
| `entity`, `name` | What the title's items read |
| `line` | `true`: a line after the heading, to its right edge |
| `heading_style` | `title` (16px, the default) or `subtitle` (14px, secondary colour), as Home Assistant's heading card; or `card`, first in a [stack](#stack) or [group](#group), as Home Assistant's cards draw their `title`: 24px, 20px down, 16px in (a stack's or group's `style` sets `header_size`, `header_weight`, `header_padding`) |
| actions | `tap_action`, `hold_action` and `double_tap_action`; by default none does anything ([defaults](common.md#actions)) |
| `visibility`, `hidden`, `when`, `grid_options` | As every card; the whole width of a section unless `grid_options` says |

## Other cards

Any card, Home Assistant's own or a custom one, inside one of ours or a tangram, passed on as it
is. Level: card.

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, rgb_color: [255, 180, 107], min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } } } -->

```yaml
type: ha_card
card:
  type: tile
  entity: light.kitchen
  features: [{ type: light-brightness }]
```

| Option | What it does |
|---|---|
| `card` | The card, as on a dashboard |
| `visibility`, `hidden`, `when`, `grid_options` | As every card |

It redraws on every change in the house, since what the card reads cannot be known. Where it stands
is the `ha_card`'s: a `grid_options` or `visibility` given to the card inside, as on a dashboard, is
moved to the `ha_card` (both `visibility` lists hold).

In a tangram, the card inside takes parameters as any part does, so any card can be made
a tangram, with variants and made-up states in the Studio: see
[Any card in a tangram](tangrams.md#any-card-in-a-tangram).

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
  - type: button              # in a band along the bottom
    position: bottom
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
    position: bottom
    entity: camera.front_door
    show_icon: false
    sub_buttons:
      - { entity: light.porch, tap_action: { action: toggle } }
  - { type: badge, entity: binary_sensor.front_door, position: { top: 12, left: 85 } }
```

| Option | What it does |
|---|---|
| `entity` | Its picture, drawn by Home Assistant's own picture-entity card: a camera's image, refreshed, or another entity's `entity_picture`, such as a media player's artwork |
| `image` | An address, in place of the entity's picture or without an entity |
| `camera_view` | `auto`, the still image, or `live`, the stream |
| `aspect_ratio` | Its shape: `16:9`, `16x9`, `1.78` or `50%`. Beside a taller card it grows to that card's height |
| `fit_mode` | How the picture fills a space of another shape, as CSS `object-fit`: `cover` (the default) fills it and cuts the edges, `contain` shows the whole picture with the card's background around it, `fill` stretches it |
| `state_filter` | A CSS filter for each of the entity's states, as on Home Assistant's picture cards: `{ "off": "grayscale(100%)" }`. It needs an `entity` |
| `filter_entity` | Whose state picks the filter, if not the picture's own: a camera's sleep sensor, say |
| `progress` | `true`: a media player's progress through what it plays, along the bottom edge |
| `elements` | Icons, texts, badges, sub-buttons and [buttons](#button) over it, each with a `position` (below) |
| `info_entity` | The entity a press opens in more-info, if not the picture's own (below) |
| `tap_action`, `hold_action`, `double_tap_action` | A press on the picture ([defaults](common.md#actions)) |

**Where an element goes.** `position: { top, left }` is in percent, or any CSS length; left out, the
element is in the middle. `position: bottom` puts it in a band along the bottom, in white over a
gradient; several stand one above another.

**`info_entity`** is for a camera whose picture is a light stream but which should open in full
quality: `info_entity: camera.front_door_hd`. It applies to every more-info action that names no
`entity` of its own.

The `media_artwork` tangram is a media player made of it: its artwork, what it plays, previous, next and
play or pause, and its progress.

## Group

Cards on twelve columns of their own, as one card: a room.
Its title is a [heading](#heading) among its cards. Level: card.

<!-- live: { light.living_room: { state: "on", attributes: { friendly_name: Lamp, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, rgb_color: [255, 180, 107], min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } }, binary_sensor.living_room_window: { state: "off", attributes: { friendly_name: Window, device_class: window } } } -->

```yaml
type: custom:tangram-group
cards:
  - { type: heading, heading_style: card, title: { text: Living room }, icon: mdi:sofa }
  - { type: tangram, tangram: light, params: { entity: light.living_room }, grid_options: { columns: 6 } }
  - { type: button, entity: binary_sensor.living_room_window, grid_options: { columns: 6 } }
```

| Option | What it does |
|---|---|
| `cards` | What a section takes, except pop-ups and nav bars |
| `cards_from` | More cards after them, one for each [entity that fits a filter](filters.md). `cards` can then be left out |
| `style` | As every part's; `header_size`, `header_weight` and `header_padding` style its headings |
| `visibility`, `hidden`, `when`, `grid_options` | As every card |

While every card in it but its headings is hidden, a group is hidden too and takes no place.

## Stack

Parts one after another in one card: a list with a footer row under a line, two buttons side by
side, a picture over a list. Level: card. Where a [group](#group) places cards, each in its own
frame, a stack is one card: a part that is a card on its own, such as a list or a button, is drawn
here without its frame, and a part, such as a row or a text, in the padding it would have as a
card.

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

| Option | What it does |
|---|---|
| `parts` | Buttons, lists, rows, texts, icons, sliders, steppers, sub-buttons, badges, headings, pictures, [dividers](#divider), other stacks, and instances of tangrams that make one of these |
| `direction` | `vertical`, one under another (the default), or `horizontal`, side by side in equal widths |
| `gap` | Space between the parts, in px |
| `align` | Where the parts stand across the stack: `stretch` (the default), `start`, `center` or `end` |
| `visibility`, `hidden`, `when`, `grid_options` | As every card |

A hidden part takes no place. While every part but its dividers, spacers and headings is hidden, a
stack is hidden too, headings and all.

For example, a list kept in an attribute, with a row under a line to clear it, shown only while
there is something to clear:

```yaml
type: custom:tangram-stack
parts:
  - { type: heading, heading_style: card, title: { text: Alarm events } }
  - type: list
    rows: []
    rows_from: { entity: sensor.last_events, attribute: recent, max: 25 }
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
level: card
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

| Option | What it does |
|---|---|
| `visibility`, `hidden`, `when` | As every component |

Its colour, thickness and spacing are the [theme variables](theming.md#stacks)
`--tangram-divider-color`, `--tangram-divider-width` and `--tangram-divider-spacing`; among
sub-buttons, its height and spacing are
[`--tangram-sub-divider-height` and `--tangram-sub-divider-spacing`](theming.md#sub-buttons-plus-and-minus).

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

| Option | What it does |
|---|---|
| `entity` | Required: whose history |
| `hours_to_show` | How far back, 24 unless given |
| `detail` | 1, a point an hour, or 2, more |
| `color` | The line's colour, the accent unless given |
| `limits` | `{ min, max }` of the scale |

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

| Option | What it does |
|---|---|
| `entity` | A `weather` entity (required) |
| `forecast_type` | `daily`, `hourly` or `twice_daily`, as on Home Assistant's weather card; the first the entity has if left out |
| `forecast_slots` | How many days or hours (5), up to what the entity forecasts; scroll for more |
| actions | `tap_action`, `hold_action`, `double_tap_action` ([defaults](common.md#actions)) |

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
trigger: [{ condition: state, entity: binary_sensor.door, state: "on" }]
close_after: 30
```

| Option | What it does |
|---|---|
| `hash` | Letters, digits, `-` and `_`. The pop-up is open while the address ends in `#hash` |
| `header` | Parts side by side before the close button, as in a horizontal [stack](#stack): such as a [button](#button) with sub-buttons. Without it, only the close button. Its first title or entity names the pop-up for screen readers |
| `show_header`, `show_close` | `false` hides the whole header, or only its close button |
| `cards` | What a section takes, except another pop-up |
| `trigger` | [Conditions](common.md#conditions) that open it when they come to hold |
| `trigger_close` | `false`: it stays open when the `trigger` conditions stop holding |
| `close_when` | [Conditions](common.md#conditions) that close it when they come to hold |
| `close_after` | Seconds without a touch or a key, then it closes |
| `close_inside` | `true`: closes after any press on its cards |
| `close_outside` | `false`: a press outside it does not close it |
| `open_action`, `close_action` | [Actions](common.md#actions) run as it opens and as it closes |
| `visibility` | While these do not hold, it does not open |

**Opening by itself.** `trigger` opens the pop-up when its conditions come to hold, not when the
page opens while they already do, and closes it when they stop. `close_when` closes it however it was
opened; conditions that hold already when it opens wait for the next change. So a pop-up can close on
success and stay open on a failure:
`close_when: [{ condition: state, entity: sensor.sign_in, state: success }]`.

**Opening it.** Any of these adds an entry to the browser's history, so the back button (or a phone's
back gesture) closes it:

- Home Assistant's own `navigate` action to `"#kitchen"`, from any card.
- `{ action: popup, popup: kitchen }` on one of our components.
- `{ action: popup, tangram: room, params: {...}, slots: {...} }`: a tangram that is on no
  dashboard. A pop-up tangram opens as it is; a section's cards, or one card, open in a pop-up
  without a header.
- From Home Assistant's own cards, the same through their `fire-dom-event` action:
  `{ action: fire-dom-event, tangram_popup: { tangram: room, params: {...} } }` or
  `tangram_popup: { popup: kitchen }`.

**Closing it:** the close button, Escape, a click outside it (unless `close_outside: false`), its trigger stopping, `close_inside`, `close_after`, going back, or, on a narrow screen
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

| Option | What it does |
|---|---|
| `badges` | The badges, each with its own actions |
| `highlight` | `current` (the default) marks the badge whose view or `#hash` the page is on, or whose pop-up is open; `none` marks nothing |
| `sort` | `last_changed`: the badges whose entity changed last come first (left out, as written), as with a motion sensor per room |

To share one nav bar between views, make it a tangram and put an instance of it on each view. One
nav bar is drawn per page: a second shows in the editor with a note and draws nothing. On a wide
screen the bar sits beside the sidebar, as wide as the view, and the view leaves room at its end
so its last cards are not under it; on a narrow one it spans the screen and scrolls sideways when
the badges do not fit. It is a navigation landmark, and the marked badge says so to screen readers
(`aria-current`). An open pop-up covers it.

## Section

Cards on a section's twelve columns. Level: section.

| Option | What it does |
|---|---|
| `cards` | Buttons, sliders, lists, badges, groups, tabs, stacks, pop-ups, nav bars, other cards and instances of card-level tangrams, each placed with its `grid_options` |

A section-level tangram is put on a dashboard as a section whose strategy is `custom:tangram`:

```yaml
sections:
  - strategy:
      type: custom:tangram
      tangram: room
      params: { name: Living room, lights: [light.living_room], climate: climate.living_room }
      slots:
        more:
          - { type: button, entity: cover.living_room_window, grid_options: { columns: 6 } }
```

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
- **Less motion.** With the system set to reduce motion, these, icon animations, scrolling text and
  the pulse and blink of subtitles stop.
- **Redrawing.** A component redraws only when an entity it names changes, or something every
  component reads (language, theme, user). A template that picks the entity, or another card inside
  it, makes it redraw on every change.
