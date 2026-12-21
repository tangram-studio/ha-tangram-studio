# Components

Every component, what it is for, its options and an example. Colours, sizes and fonts that a theme
sets are on the [Theming](theming.md) page; tangrams, their parameters, slots and loops on the
[Tangrams](tangrams.md) page. The examples are larger worked tangrams, each with pictures of its
variants.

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

Inside a tangram's `render`, a slot, or a pop-up's, a group's or a section's `cards`, the same components are
written without `custom:tangram-`, by the names below (`type: button`, `type: row`...). An instance of
another tangram there is `type: tangram`, and a card of Home Assistant's own goes in
[`ha_card`](#other-cards).

The **standard tangrams**, `std_light`, `std_climate`, `std_cover` and the rest (one for each common
kind of entity, plus a heading, a room, a device group, a media player's artwork and something to
run: a scene, a script or a button), ship with Tangram Studio. Use them by name
as they are, as below; they are read-only and updated with the integration, and the Studio
duplicates one to make your own. Their pages are under Examples.

```yaml
type: custom:tangram-card
tangram: std_light
params: { entity: light.kitchen, name: Kitchen }
slots:
  more:
    - { icon: mdi:timer-outline, tap_action: { action: more-info } }
```

Each card has an editor in four tabs: General, Actions, Conditions and Look. Parts inside a card
(sub-buttons, rows, badges, the cards of a section) are edited there as a list, each with the same
tabs. Every option can also be written in YAML.

## What every component takes

| Option | What it does |
|---|---|
| `visibility` | A list of [conditions](#conditions); the component shows only while all hold. Not access control: hidden parts are still in the page |
| `hidden` | `true` hides it |
| `when` | Options that change while conditions hold: `[{ if: <condition or list>, set: { option: value } }]`. Later entries win |
| `disabled` | (most components) Shown greyed and does nothing when pressed |
| `theme` | A [theme](theming.md#themes) for this part and everything in it: one of this library's, or else one of Home Assistant's by name. A class on the part |
| `style` | [Theme variables](theming.md) for this part and everything in it, inline, so they beat its `theme`: the name less `--tangram-`, `_` for `-`, as `title_size: 16` or `background: amber`. A number is in px, an opacity's in %; `padding` takes up to four, as `"16 16 13"`; `title_style` and `subtitle_style` are `normal` or `italic` |
| `grid_options` | (cards) Where Home Assistant's grid puts it: `columns` (1 to 12, or `full`) and `rows` (a number or `auto`). Left out, a card takes the whole width of the section, as Home Assistant's own cards do |

A tangram's instance (`custom:tangram-card`, or `type: tangram` inside another) takes
`visibility`, `theme`, `style` (laid over the tangram's own, key by key), `grid_options`, `hidden`
and `when`. `hidden` and `when` apply to the tangram's outer part, after its own `when`, so they
win. For a part further in, give the tangram a parameter.

```yaml
type: custom:tangram-card
tangram: std_light
params: { entity: light.kitchen }
when:
  - if: { condition: state, state: "on" }
    set: { style: { background: amber } }
```

Any option can be a [value that changes with the state](#values-that-change-with-the-state) or a
[template](#templates).

### Actions

`tap_action`, `hold_action` and `double_tap_action` take Home Assistant's own actions (`toggle`,
`more-info`, `navigate`, `url`, `perform-action`, `assist`, `none`), and one of ours,
`{ action: popup }`, which opens a [pop-up](#pop-up). The action is handed to Home Assistant as its
own cards hand theirs, so `fire-dom-event` (used by browser_mod and similar) passes on too. A slider or menu that already uses a press
makes the action that press would start an error, so nothing is silently ignored.

An action that arms or disarms an alarm panel asks for its code first when the panel wants one, as
Home Assistant's own cards do: not when the action's `data` gives a `code`, nor when the entity's
settings in Home Assistant have a default one.

**Defaults.** An action left out does what Home Assistant's own cards do: a tap and a hold open the
entity's more-info, and a double tap does nothing. A part without an entity does nothing unless an
action is set, a part with a [menu](#sliders-menus-steppers-and-commands) opens it on a tap, and a
heading does nothing unless set. `{ action: none }` turns one off.

### Text lines

`title`, `subtitle` and `value` are text lines: one item, or a list
of items shown joined by ` · `. An item is:

| Item | Shows |
|---|---|
| `name`, `state`, `last_changed`, `last_updated` | that of the component's own entity, as Home Assistant formats it |
| `{ attribute: brightness }` | an attribute, formatted as Home Assistant shows it, with its unit where it has one (so a `suffix` is not for the unit); `entity:` for another entity's |
| `{ state: sensor.outside }` | another entity's state (`true`: the component's own) |
| `{ name: sensor.outside }` | another entity's name |
| `{ last_changed: true, format: time }` | a time, as `relative`, `time`, `date`, `datetime` or `time_or_date` |
| `{ text: "Hello" }` | fixed text; `italic: true` sets it in italics |
| `{ template: "{{ ... }}" }` | a Home Assistant template, kept up to date |
| `{ map: { "on": Open, "off": Shut }, default: "?" }` | a word picked by the state |

Items that read a value also take `prefix` and `suffix`, and any item takes `italic: true`. A missing entity reads "Entity not found"
once, however many items read from it. Each item keeps its own text direction, so a reading such as
"21.5 °C" stays the right way round in a right-to-left language.

```yaml
subtitle: [state, { attribute: current_temperature, suffix: " now" }, { last_changed: true }]
```

### Conditions

Used by `visibility`, `when` and a tangram's conditions. A list means all of them.

| `condition` | Holds while |
|---|---|
| `state` | `entity` (or its `attribute`) is `state` (one or a list), or is not `state_not`. Text, a number or `true`/`false`, compared as text: `state: true` matches the attribute `true` |
| `numeric_state` | `entity` (or its `attribute`) is `above` and/or `below` |
| `available` | `entity` (the component's own if left out) is neither unavailable nor missing |
| `user` | the person looking is one of `users` (user ids) |
| `screen` | the `media_query` matches, such as `"(min-width: 768px)"` |
| `width` | the card is wider than `above` and/or narrower than `below` (pixels): its own width, not the screen's, so a half-width card and a full one differ on the same screen |
| `time` | it is `after` and/or `before` a time, on one of `weekdays` |
| `location` | the person of the user looking is in one of `locations` (`home`, `not_home`, a zone's name), in one of the zones in `target`, or `away` |
| `template` | the `template` renders true; it can read the component's entity as `entity`, and, written in a tangram, its parameters as `params` |
| `and`, `or`, `not` | of the `conditions` it holds |

These are checked in the browser. Without `entity`, `state`, `numeric_state` and `available` are
about the component's own entity.

The `visibility` of a card on the dashboard itself (`custom:tangram-card` and the other
`custom:tangram-…` cards and badges) is checked by Home Assistant, which does not know `available`,
`width` or `template` and would keep the card hidden: there they are an error. Put them on a part
inside the tangram, or on a `type: tangram` inside another, where this library checks them.

An attribute that holds a list reads as its items joined by commas, and an empty or missing one as
nothing, so `state: ""` holds while a list is empty. To test a list some other way, such as its
length, use a template: `{{ state_attr(params.log, 'recent') | length > 3 }}`.

**Home Assistant's conditions.** Any condition in Home Assistant's own format, the one its
automations and its dashboards' Visibility tab use, works too, and Home Assistant checks it
itself: `state` and `numeric_state` with `entity_id` (and `for`, how long it has been so),
`template` with `value_template`, `sun`, `zone`, `device`, `time` with `weekday`, and the
conditions integrations add. A `state` or `numeric_state` among them without `entity_id` is about
the component's own entity. A `value_template` written in a tangram reads its parameters as
`params`, as every template there does. A mistake in one is shown on the card as Home Assistant
reports it.

```yaml
visibility:
  - condition: state
    entity_id: binary_sensor.front_door
    state: "on"
    for: { minutes: 5 }
  - condition: sun
    after: sunset
```

The editors use Home Assistant's own conditions editor wherever it can say what is meant. This
library's editor stays for a value a parameter gives, a condition about the component's own entity,
and a template that reads `entity`; the button under each list switches between the two.

### Values that change with the state

Any single value (a colour, an icon, a number, a choice, a line of text) can be picked by an entity's
state: `{ map: { <state>: <value> }, default: <value>, entity: <id>, attribute: <name> }`. Without
`entity`, it reads the component's own; with `attribute`, that attribute instead of the state.
`unavailable` and `missing` can be keys. In the editor, the button beside an option turns it into
rows of "while the state is X, then Y".

```yaml
icon: { map: { open: mdi:door-open, closed: mdi:door-closed }, default: mdi:door }
color: { map: { heat: deep-orange, cool: blue }, default: disabled, attribute: hvac_action }
```

### Templates

`{ template: "{{ states('sensor.x') }}" }` in place of a value is worked out by Home Assistant and
kept up to date. It reads the component's entity as `entity`, and, written in a tangram, that
tangram's parameters as `params`: `{{ states(params.door ~ '_last_detected') }}`. An `entity` given by a template is allowed too; the component then redraws on every
change in the house, since what it reads cannot be known in advance. In the Studio and the card
editors, an option holding a template is edited in Home Assistant's own template editor; emptying it
leaves the option without one.

### Colours

`color`, `background`, `value_color` and the like take a colour name from Home Assistant's colour
picker (`primary`, `amber`...), which follows the theme, or any CSS colour. Left out,
or empty, an icon's colour follows `state_color`, as on Home Assistant's own cards. On, it is the
colour Home Assistant gives the entity's state, as a tile card's: grey while off, a light's own
colour while on ([the light shade](theming.md#icon); `light_color: false` draws an on light, and its
sub-buttons', as any entity that is on). Off, it is `--state-icon-color`, as on the entities card's
rows. It is on for buttons, sub-buttons, badges and icons, and off for a list's rows.

### Sliders, menus, steppers and commands

Several components can carry these. Each takes `enabled: false` to switch one off that a tangram
turned on.

**`slider`**: drag on the component to set a value.

| Option | What it does |
|---|---|
| `control` | What it sets; the first is the default. light: `brightness`, `color_temp`, `hue`, `saturation`; cover: `position`, `tilt`; valve: `position`; fan: `speed`; media_player: `volume`; climate: `temperature`, `target_temp_low`, `target_temp_high`, `humidity`; water_heater: `temperature`; humidifier: `humidity`; number and input_number: `value`. Anything else is shown but cannot be dragged |
| `activation` | `tap` (default: any press or drag sets the value, so the component cannot also have a tap, hold or double-tap action or a menu), `hold` (press, wait, then drag; a tap still does the tap action), `swipe` (a sideways drag slides at once; a tap still does the tap action) |
| `hold_time` | How long `hold` waits, 50 to 2000 ms |
| `direction` | Which way it grows: `right`, `left`, `up`, `down`. Left out, it grows the way the text reads (`left` in a right-to-left language) |
| `min`, `max`, `step` | The range; the entity's own when left out. On a light's brightness, as on Bubble Card, the track still spans 0 to 100 % and fills to the brightness exactly; `min` and `max` only limit what a drag can set |
| `invert`, `relative`, `live` | Fill from the other end; drag from the current value instead of jumping to the finger; send while dragging, not only on release |
| `show_value`, `value_position` | `dragging`, `always` or `never`; in a button, `start`, `end` or `center` |
| `saturation` | With `control: hue`, the saturation every hue is set with, so a white light takes the colour |
| `transition`, `haptic`, `read_only` | A light's transition in seconds; haptic feedback in the app while dragging; show only |

The keyboard works too: the arrow keys move it a step, Page Up and Down ten steps, Home and End to
the ends. Screen readers read it as a slider with its value.

**`menu`**: a press opens a list to pick from. `list` is one of the entity's lists (`options`,
`hvac_modes`, `preset_modes`, `fan_modes`, `swing_modes`, `swing_horizontal_modes`, `source_list`,
`sound_mode_list`, `effect_list`, `available_modes`, `operation_list`, `fan_speed_list`,
`activity_list`, and an alarm panel's `arm_modes`); the first the entity has when left out. `options` offers only those values, in
that order, `labels` and `icons` rename and mark them, `items` offers entries of your own
(`{ name, icon, action }`) instead, and `show_arrow` adds a ▾.

**`stepper`** (buttons): minus and plus buttons with the value between. The `control`, `min`, `max`
and `step` of a slider, plus `show_value` (`always`, the default, or `never`), `delay` (how long after the last press the value is
sent), `icon_minus`, `icon_plus`, `haptic` and `position`: `side` (the default) beside the text and before the sub-buttons, `end`
after the sub-buttons, or `bottom`, a line of its own.

**`commands`** (buttons): a button for each thing the entity can be told to do: cover and valve
`open`, `stop`, `close` (covers also `open_tilt`, `stop_tilt`, `close_tilt`); lock `lock`, `unlock`,
`open`; alarm panel `arm_home`, `arm_away`, `arm_night`, `arm_vacation`, `arm_custom_bypass` while it
is disarmed, and otherwise only `disarm`; vacuum `start`, `pause`, `stop`, `return_to_base`, `clean_spot`, `locate`; fan `oscillate`,
`direction`; media player `previous`, `play_pause` (pause while playing), `next`, `stop`, `mute`,
`power`, `volume` (opens a panel over the card with mute, a slider and close, as on Bubble Card; its slider takes the `min`, `max` and `step` of the button's own `slider`, as Bubble Card's `min_volume` and `max_volume` limit both). Only those the entity supports are shown; those that would do nothing are greyed out.
As on Bubble Card, a media player that is off shows only `power`, an unavailable one shows none,
`play_pause` is drawn round and filled, the others have no background, and every icon is in the
text colour (see [Theming](theming.md)). The volume panel shows its level at the end. `buttons` picks
which and in what order, `icons` changes theirs, and `position` is `side` or `bottom`.

## Button

The main card: an icon, a title and a subtitle, with anything from sub-buttons to a slider. Level:
card.

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture` | Its entity, a name in place of the entity's, its icon and colour (`picture: true` shows the entity's picture) |
| `area` | An area's id, such as `kitchen`: its name and icon where none are given, and Home Assistant's area controls among the `features` (`type: area-controls`), as `std_area` has them |
| `state_color`, `light_color` | `false`: without a `color`, the icon is `--state-icon-color`, not its state's colour; a light is not drawn in its own colour ([Colours](#colours)) |
| `show_icon`, `icon_animation`, `icon_badge` | Hide the icon; `spin`, `pulse`, `blink` or `shake` it; a small mark on its corner (`{ icon, text, color }`) |
| `title`, `subtitle` | [Text lines](#text-lines); `subtitle: false` leaves none |
| `subtitle_animation`, `scroll_text` | `pulse` or `blink` the subtitle; slide text that does not fit back and forth |
| `heading_level` | 1 to 6: with no tap action, its title is a heading of that level, so screen readers can move from one to the next, drawn at `--tangram-heading-title-size` and `-weight` |
| `layout` | `horizontal` (default), `vertical` (icon above the text) or `icon` (the icon alone) |
| `tint`, `contrast` | Colour the body while the entity is on; `contrast` turns the text dark or light |
| `artwork` | `true`: the entity's picture, such as a media player's artwork, blurred behind the card, as Bubble Card's `cover_background`. A new picture fades in over the old one (`--tangram-artwork-blur`, `--tangram-artwork-opacity`) |
| `slider`, `menu`, `stepper`, `commands` | A slider, menu, stepper or command buttons, each a block of options: see [Sliders, menus, steppers and commands](#sliders-menus-steppers-and-commands) |
| `features`, `features_position` | Home Assistant's own card features, as a tile card takes them, `bottom` or `inline`; edited in its own features editor, as in a tile card's |
| `sub_buttons`, `bottom`, `sub_rows` | [Sub-buttons](#sub-button) beside the text (in up to 3 rows) and in a row below it, with [dividers](#divider) between them if wanted |
| `sub_position` | Left out, the sub-buttons move below when the text would get under `--tangram-text-min-width`; `bottom` always, `side` never |
| `line` | `true`: a line from the text to the sub-buttons, as Bubble Card's separator |
| actions | `tap_action`, `hold_action`, `double_tap_action`; by default a tap and a hold open its entity's more-info and a double tap does nothing ([defaults](#actions)). With any `icon_tap_action`, `icon_hold_action` or `icon_double_tap_action`, the icon becomes a button of its own, with the same defaults for the ones left out |

Unavailable, its entity greys out and says so; missing, it says "Entity not found".

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } } } -->

```yaml
type: custom:tangram-button
entity: light.kitchen
tint: true
slider: { activation: swipe, show_value: always }
tap_action: { action: toggle }
icon_tap_action: { action: more-info }
sub_buttons:
  - { entity: light.kitchen, slider: { control: color_temp }, icon: mdi:thermometer }
```

## Sub-button

A small button inside a button or a row. Level: part.

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture`, `state_color`, `light_color`, `show_icon`, `icon_animation` | As for a button |
| `title` | A [text line](#text-lines) beside the icon; `false` for the icon alone |
| `icon_position` | Where the icon goes beside the text: `left`, `right`, `top`, `bottom` |
| `slider`, `menu` | A slider inside it, or a list to pick from |
| `tint`, `background`, `show_background` | Colour it while on (off unless set: Bubble Card's sub-buttons are coloured while on by default); its own background; or none |
| `fill_width`, `width`, `height` | Take the room left in its row; a fixed size in pixels |
| `with_parent` | Hide while the button's entity is unavailable or missing |
| actions | `tap_action`, `hold_action`, `double_tap_action`; by default a tap and a hold open its entity's more-info and a double tap does nothing ([defaults](#actions)) |

Inside a button, `type: sub_button` can be left out. A sub-button with nothing to show or do is
hidden.

<!-- live: { fan.bedroom: { state: "on", attributes: { friendly_name: Bedroom fan, percentage: 50, preset_mode: auto, preset_modes: [auto, sleep, breeze], supported_features: 9 } } } -->

```yaml
type: custom:tangram-button
entity: fan.bedroom
sub_buttons:
  - { entity: fan.bedroom, menu: { list: preset_modes, show_arrow: true } }
  - { icon: mdi:power, tap_action: { action: perform-action, perform_action: script.all_off } }
```

## Row

One line of a list: icon, title, subtitle and a value. Level: part.

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture`, `state_color`, `light_color`, `show_icon`, `icon_animation` | As for a button, except that `state_color` is off unless set to `true` |
| `title`, `subtitle` | [Text lines](#text-lines): the main line, and a smaller one under it |
| `input` | An `input_text` or `text` row, or an `input_number` or `number` row in box mode, shows a box to type in, as Home Assistant's entities card. It is sent on Enter or on leaving the box once valid (length, pattern, minimum, maximum); what is wrong shows under the row. A `button` or `input_button` row shows a Press button, greyed out while unavailable. `false` shows the value instead |
| `confirmation` | Asks before the Press button presses, as Home Assistant asks for an action's `confirmation`: `true`, or `{ text: "Restart the router?" }` |
| `value`, `value_color` | The value at the end (the state if left out; `false` for none) and its colour |
| `wrap` | Wrap long text instead of cutting it |
| `bullet`, `bullet_color` | A bullet before the title, as a list in Home Assistant's markdown card: `true` for a disc, another character such as `"–"`, or an icon such as `mdi:check`, and its colour. Wrapped lines start under the text, not under the bullet. Either can be a [template](#templates) |
| `sub_buttons` | Sub-buttons at its end, and [dividers](#divider) between them |
| actions | `tap_action`, `hold_action`, `double_tap_action`; by default a tap and a hold open its entity's more-info and a double tap does nothing ([defaults](#actions)) |

Rows live in a [list](#list):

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

## List

A card of rows. Level: card. Its title is a [heading](#heading) in a [stack](#stack).

| Option | What it does |
|---|---|
| `rows` | The [rows](#row); `type: row` can be left out. Not needed with `rows_from` |
| `rows_from` | More rows after them, made while the card is drawn: one per entity that fits a `filter`, or one per item of a list in an entity's attribute ([below](#rows-made-while-drawn)) |
| `visible_rows` | Rows shown before the rest scroll, such as `5`: the list is as tall as its first five, and scrolls when there are more |
| `bullet`, `bullet_color` | Every row's [bullet](#row) and its colour, unless the row gives its own |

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
alone as `custom:tangram-badge` in a dashboard's badges.

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture`, `state_color`, `light_color`, `show_icon`, `icon_animation` | As for a button |
| `title`, `subtitle` | The main line (the state if left out; `false` for none), and a smaller line above it |
| `menu` | A [list to pick from](#sliders-menus-steppers-and-commands), opened by a tap |
| `background`, `tint` | Its background; colour it while on |
| actions | `tap_action`, `hold_action`, `double_tap_action`; by default a tap and a hold open its entity's more-info and a double tap does nothing ([defaults](#actions)) |

Badges sit in a [badges](#badges) card, a [nav bar](#nav-bar), or the dashboard's own badges:

<!-- live: { sensor.outside_temperature: { state: "3.5", attributes: { friendly_name: Outside, unit_of_measurement: °C, device_class: temperature } }, binary_sensor.front_door: { state: "on", attributes: { friendly_name: Front door, device_class: door } }, alarm_control_panel.home: { state: armed_home, attributes: { friendly_name: Alarm, supported_features: 7 } } } -->

```yaml
type: custom:tangram-badges
badges:
  - { entity: sensor.outside_temperature, subtitle: { text: Outside } }
  - { entity: binary_sensor.front_door, tint: true }
  - { entity: alarm_control_panel.home, tint: true, menu: {} }   # tap to arm or disarm
```

## Badges

A card holding a row of badges. Level: card.

| Option | What it does |
|---|---|
| `badges` | The [badges](#badge) (`type: badge` can be left out) and [spacers](#spacer) |
| `badges_from` | More badges after them, one for each [entity that fits a filter](filters.md). `badges` can then be left out |
| `alignment` | How `badges` share the row: `start`, `center`, `end`, `justify` |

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

## Slider

A slider as a card of its own, a wide bar. Level: part, usable as a card.

| Option | What it does |
|---|---|
| `entity` | Required: what it sets |
| `name`, `color` | As for a button |
| [Slider options](#sliders-menus-steppers-and-commands) | Given directly, not under `slider:` |

<!-- live: { media_player.living_room: { state: playing, attributes: { friendly_name: Living room speaker, volume_level: 0.4, supported_features: 4 } } } -->

```yaml
type: slider          # in a tangram or a section
entity: media_player.living_room
name: Volume
show_value: always
```

## Stepper

Minus and plus buttons with a value, on their own. Level: part.

| Option | What it does |
|---|---|
| `entity` | Required: what it steps |
| `name` | As for a button |
| [Stepper options](#sliders-menus-steppers-and-commands) | Given directly, not under `stepper:` |

<!-- live: { climate.bedroom: { state: heat, attributes: { friendly_name: Bedroom, temperature: 20, current_temperature: 19.5, min_temp: 7, max_temp: 30, target_temp_step: 0.5, hvac_modes: ["off", heat], supported_features: 1 } } } -->

```yaml
type: stepper         # in a tangram or a section
entity: climate.bedroom
name: Bedroom
```

## Icon

An icon on its own. Level: part.

| Option | What it does |
|---|---|
| `entity`, `icon`, `color`, `picture`, `state_color`, `light_color` | As for a button |
| `animation`, `badge` | As a button's `icon_animation` and `icon_badge` |
| actions | `tap_action`, `hold_action`, `double_tap_action`; by default a tap and a hold open its entity's more-info and a double tap does nothing ([defaults](#actions)) |

<!-- live: { fan.bedroom: { state: "on", attributes: { friendly_name: Bedroom fan, percentage: 50 } } } -->

```yaml
type: icon            # in a tangram or a section
entity: fan.bedroom
animation: spin
tap_action: { action: toggle }
```

## Text

A line on its own. Level: part.

| Option | What it does |
|---|---|
| `entity`, `name` | What its [text lines](#text-lines) read |
| `title`, `subtitle` | Its lines, as a button's |

<!-- live: { sensor.washer: { state: rinsing, attributes: { friendly_name: Washer }, last_changed: 25m } } -->

```yaml
type: text            # in a tangram or a section
entity: sensor.washer
subtitle: [state, { last_changed: true }]
```

## Heading

A heading over cards, as Home Assistant's heading card: a title, or a smaller subtitle in the
secondary text colour, with an icon before it, on the view's background. While a tap does something,
an arrow follows it. As a card on a dashboard: `custom:tangram-heading`. Level: card.

```yaml
type: heading
title: { text: Living room }
icon: mdi:sofa
heading_style: subtitle
```

| Option | What it does |
|---|---|
| `title`, `icon` | The heading, a [text line](#text-lines), and an icon before it |
| `entity`, `name` | What the title's items read |
| `line` | `true`: a line after the heading, to its right edge |
| `heading_style` | `title` (16px, the default) or `subtitle` (14px, secondary colour), as Home Assistant's heading card; or `card`, first in a [stack](#stack) or [group](#group), as Home Assistant's cards draw their `title`: 24px, 20px down, 16px in (a stack's or group's `style` sets `header_size`, `header_weight`, `header_padding`) |
| actions | `tap_action`, `hold_action` and `double_tap_action`; by default none does anything ([defaults](#actions)) |
| `visibility`, `hidden`, `when`, `grid_options` | As every card; the whole width of a section unless `grid_options` says |

## Other cards

`type: ha_card` passes any card, Home Assistant's own or a custom one, on as it is:
`{ type: ha_card, card: { type: entities, entities: [...] } }`. Level: card.

| Option | What it does |
|---|---|
| `card` | The card, as on a dashboard |
| `visibility`, `hidden`, `when`, `grid_options` | As every card |
 Parts inside it are that
card's business; it redraws on every change, since what it reads cannot be known. Where it stands is
the `ha_card`'s: a `grid_options` or `visibility` given to the card inside, as on a dashboard, is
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

```yaml
type: custom:tangram-picture
entity: camera.front_door
camera_view: live
aspect_ratio: "16:9"
elements:
  - type: button              # along the bottom, as on picture-glance
    position: bottom
    entity: camera.front_door
    show_icon: false
    sub_buttons:
      - { entity: light.porch, tap_action: { action: toggle } }
  # placed over it, as on picture-elements
  - { type: badge, entity: binary_sensor.front_door, position: { top: 12, left: 85 } }
```

| Option | What it does |
|---|---|
| `entity` | Its picture, drawn by Home Assistant's own picture-entity card: a camera's image, refreshed, or another entity's `entity_picture`, such as a media player's artwork |
| `image` | An address, in place of the entity's picture or without an entity |
| `camera_view` | `auto`, the still image, or `live`, the stream |
| `aspect_ratio` | Its shape: `16:9`, `16x9`, `1.78` or `50%` |
| `state_filter` | A CSS filter for each of the entity's states, as on Home Assistant's picture cards: `{ "off": "grayscale(100%)" }`. It needs an `entity` |
| `filter_entity` | Whose state picks the filter, if not the picture's own: a camera's sleep sensor, say |
| `progress` | `true`: a media player's progress through what it plays, along the bottom edge |
| `elements` | Icons, texts, badges, sub-buttons and [buttons](#button), each with `position: { top, left }`, in percent (as picture-elements) or any CSS length; left out, the middle. `position: bottom`: in a band along the bottom, over a gradient, in white, as picture-glance's line, one above another, the progress last |
| `info_entity` | The entity a press opens in more-info, if not the picture's own: a camera's full-quality stream where the picture shows a lighter one, `info_entity: camera.front_door_hd`. It applies to every more-info action that names no `entity` of its own (Home Assistant's `camera_image` is something else: the camera shown for an entity that is not one) |
| `tap_action`, `hold_action`, `double_tap_action` | A press on the picture; by default a tap and a hold open its entity's more-info and a double tap does nothing ([defaults](#actions)). A more-info action may also name its own `entity` |

`std_media_artwork` is a media player made of it: its artwork, what it plays, previous, next and
play or pause, and its progress.

## Group

Cards on twelve columns of their own, as one card: a room.
Its title is a [heading](#heading) among its cards. Level: card.

<!-- live: { light.living_room: { state: "on", attributes: { friendly_name: Lamp, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } }, binary_sensor.living_room_window: { state: "off", attributes: { friendly_name: Window, device_class: window } } } -->

```yaml
type: custom:tangram-group
cards:
  - { type: heading, heading_style: card, title: { text: Living room }, icon: mdi:sofa }
  - { type: tangram, tangram: std_light, params: { entity: light.living_room }, grid_options: { columns: 6 } }
  - { type: button, entity: binary_sensor.living_room_window, grid_options: { columns: 6 } }
```

| Option | What it does |
|---|---|
| `cards` | What a section takes, headings, other groups and tabs among them, except pop-ups and nav bars, by this library's names (`type: button`, `type: tangram`) |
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

| Option | What it does |
|---|---|
| `parts` | Buttons, lists, rows, texts, icons, sliders, steppers, sub-buttons, badges, headings, pictures, [dividers](#divider), other stacks, and instances of tangrams that make one of these |
| `direction` | `vertical`, one under another (the default), or `horizontal`, side by side in equal widths |
| `gap` | Space between the parts, in px |
| `align` | Where the parts stand across the stack: `stretch` (the default), `start`, `center` or `end` |
| `visibility`, `hidden`, `when`, `grid_options` | As every card |

A hidden part takes no place. While every part but its dividers, spacers and headings is hidden, a
stack is hidden too, headings and all.

A list kept in an attribute, with a row under a line to clear it, shown only while there is
something to clear:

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

```yaml
type: button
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

## Graph

A history line edge to edge, Home Assistant's own graph as its entities card draws in its footer:
put it in a [stack](#stack) under a list (with `padding: "8 8 0"`, as there) or a button. Level:
part. A press opens more-info. It draws real history, not the Studio's made-up states.

| Option | What it does |
|---|---|
| `entity` | Required: whose history |
| `hours_to_show` | How far back, 24 unless given |
| `detail` | 1, a point an hour, or 2, more |
| `color` | The line's colour, the accent unless given |
| `limits` | `{ min, max }` of the scale |

## Forecast

The coming days or hours of a weather entity, side by side: when, the conditions, the temperature and
the low. Put it in a [stack](#stack) under a button, as `std_weather` does. Level: part.

| Option | What it does |
|---|---|
| `entity` | A `weather` entity (required) |
| `forecast_type` | `daily`, `hourly` or `twice_daily`, as on Home Assistant's weather card; the first the entity has if left out |
| `forecast_slots` | How many days or hours (5), up to what the entity forecasts; scroll for more |
| actions | `tap_action`, `hold_action`, `double_tap_action`; by default a tap and a hold open its entity's more-info and a double tap does nothing ([defaults](#actions)) |

It is hidden while the entity has no such forecast. For the Studio's made-up states and a tangram's
variants, give the forecast as a `forecast` attribute: a list of `{ datetime, condition, temperature,
templow }`. For `twice_daily`, add `is_daytime`.

## Pop-up

Cards that open over the dashboard, and take no place in its grid. While the dashboard is being
edited, and in the Studio, the pop-up shows its cards in place, with an Open button. Level: card.

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } }, binary_sensor.door: { state: "off", attributes: { friendly_name: Door } } } -->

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
  - { type: tangram, tangram: std_light, params: { entity: light.kitchen } }
trigger: [{ condition: state, entity: binary_sensor.door, state: "on" }]
close_after: 30
```

| Option | What it does |
|---|---|
| `hash` | Letters, digits, `-` and `_`. The pop-up is open while the address ends in `#hash` |
| `header` | Parts side by side before the close button, as in a horizontal [stack](#stack): a [button](#button) with sub-buttons, as Bubble Card's pop-up header. Without it, only the close button. Its first title or entity names the pop-up for screen readers |
| `show_header`, `show_close` | `false` hides the whole header, or only its close button |
| `cards` | Buttons, sliders, lists, badges and card-level tangrams, by this library's names (`type: button`, `type: tangram`), not `custom:tangram-*`; a card of Home Assistant's own goes in `{ type: ha_card, card: {...} }` |
| `trigger` | [Conditions](#conditions): the pop-up opens when they come to hold (not when the page opens while they already hold) |
| `trigger_close` | Closes when the `trigger` conditions stop holding; on unless `false`. So a pop-up that waits for something is `trigger` on "waiting", and closes once it is done |
| `close_when` | [Conditions](#conditions) that close it when they come to hold while it is open, however it was opened; they never open it. Holding already when it opens, they wait for the next change. So a pop-up can close on success and stay open on a failure: `close_when: [{ condition: state, entity: sensor.sign_in, state: success }]` |
| `close_after` | Seconds without a touch or a key, then it closes |
| `close_inside` | `true`: closes after any press on its cards |
| `close_outside` | `false`: a press outside it does not close it |
| `open_action`, `close_action` | [Actions](#actions) run as it opens and as it closes |
| `visibility` | While these do not hold, it does not open |

**Opening it.** Any of these adds an entry to the browser's history, so the back button (or a phone's
back gesture) closes it:

- Home Assistant's own `navigate` action to `"#kitchen"`, from any card.
- `{ action: popup, popup: kitchen }` on one of our components.
- `{ action: popup, tangram: std_room, params: {...}, slots: {...} }`: a tangram that is on no
  dashboard. A pop-up tangram opens as it is; a section's cards, or one card, open in a pop-up
  without a header.
- From Home Assistant's own cards, the same through their `fire-dom-event` action:
  `{ action: fire-dom-event, tangram_popup: { tangram: std_room, params: {...} } }` or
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
It takes no place in the grid; while the dashboard is being edited, and in the Studio, it is drawn
in place. Level: card.

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } } } -->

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
      tangram: std_room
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
- **On and off.** As in Bubble Card, a tint fades over 1.5 s, an icon's colour changes over 0.3 s,
  and a slider's fill and a sub-button's tint over 0.5 s.
- **Less motion.** With the system set to reduce motion, these, icon animations, scrolling text and
  the pulse and blink of subtitles stop.
- **Redrawing.** A component redraws only when an entity it names changes, or something every
  component reads (language, theme, user). A template that picks the entity, or another card inside
  it, makes it redraw on every change.
