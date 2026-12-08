# Components

Every component, what it is for, its options and an example. Colours, sizes and fonts that a theme
sets are on the [Theming](theming.md) page. The examples are larger worked tangrams, each with
pictures of its variants.

## Using them

| On a dashboard | Card `type` | Is |
|---|---|---|
| A button | `custom:tangram-button` | the [button](#button) |
| A list | `custom:tangram-list` | the [list](#list) |
| A row of badges | `custom:tangram-badges` | the [badges](#badges) card |
| A group of cards under a title | `custom:tangram-group` | the [group](#group) |
| A camera, artwork or image | `custom:tangram-picture` | the [picture](#picture) |
| A pop-up | `custom:tangram-popup` | the [pop-up](#pop-up): cards that open over the dashboard |
| A nav bar | `custom:tangram-nav-bar` | the [nav bar](#nav-bar): badges fixed to the bottom of the view |
| A badge (in the dashboard's badges) | `custom:tangram-badge` | the [badge](#badge), or a tangram that renders one |
| A tangram | `custom:tangram-card` | an instance: `tangram`, `params`, `slots` |
| A section made from a tangram | section `strategy: { type: custom:tangram }` | an instance of a section-level tangram |

Inside a tangram's `render`, a slot, or a pop-up's, a group's or a section's `cards`, the same components are
written without `custom:tangram-`, by the names below (`type: button`, `type: row`...). An instance of
another tangram there is `type: tangram`, and a card of Home Assistant's own goes in
[`ha_card`](#other-cards).

The **standard tangrams**, `std_light`, `std_climate`, `std_cover` and the rest (one for each kind
of entity, plus a heading, a room and a device group), ship with Tangram Studio. Use them by name
as they are, as below; they are read-only and updated with the integration, and the Studio
duplicates one to make your own. Their pages are under Examples.

```yaml
type: custom:tangram-card
tangram: std_light
params: { light: light.kitchen, name: Kitchen }
slots:
  extra:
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
| `theme` | A [theme](theming.md#themes) for this part and everything in it: one of this library's, or else one of Home Assistant's by name |
| `grid_options` | (cards) Where Home Assistant's grid puts it: `columns` (1 to 12, or `full`) and `rows` (a number or `auto`). Left out, a card takes the whole width of the section, as Home Assistant's own cards do |

A tangram's instance (`custom:tangram-card`, or `type: tangram` inside another) takes
`visibility`, `theme` and `grid_options`, but not `when` or `hidden`: those go on the parts inside
the tangram, or become a parameter. This is on purpose: behaviour written on one use is behaviour the
other uses cannot share, while a parameter keeps it in the tangram for every use that wants it (see
[Designing a dashboard](/ha-tangram-studio/designing/)).

Any option can be a [value that changes with the state](#values-that-change-with-the-state) or a
[template](#templates).

### Actions

`tap_action`, `hold_action` and `double_tap_action` take Home Assistant's own actions (`toggle`,
`more-info`, `navigate`, `url`, `perform-action`, `assist`, `none`), and one of ours,
`{ action: popup }`, which opens a [pop-up](#pop-up). The action is handed to Home Assistant as its
own cards hand theirs, so `fire-dom-event` (used by browser_mod and similar) passes on too. A slider or menu that already uses a press
makes the action that press would start an error, so nothing is silently ignored.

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
picker (`primary`, `amber`, `deep-orange`, `disabled`...), which follows the theme, or any CSS colour.
Left out, or empty (a template that gives `""`), an icon's colour follows `state_color`, as on Home
Assistant's own cards. On, it takes the colour Home Assistant gives its entity's state, as a tile
card does: grey while off, a light's own colour while on (see
[the light shade](theming.md#icon)). Off, it is `--state-icon-color`, as on the entities card's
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
`activity_list`); the first the entity has when left out. `options` offers only those values, in
that order, `labels` and `icons` rename and mark them, `items` offers entries of your own
(`{ name, icon, action }`) instead, and `show_arrow` adds a ▾.

**`stepper`** (buttons): minus and plus buttons with the value between. The `control`, `min`, `max`
and `step` of a slider, plus `show_value`, `delay` (how long after the last press the value is
sent), `icon_minus`, `icon_plus`, `haptic` and `position`: `row` (the default) beside the text and before the sub-buttons, `end`
after the sub-buttons, or `bottom`, a line of its own.

**`commands`** (buttons): a button for each thing the entity can be told to do: cover and valve
`open`, `stop`, `close` (covers also `open_tilt`, `stop_tilt`, `close_tilt`); lock `lock`, `unlock`,
`open`; vacuum `start`, `pause`, `stop`, `return_to_base`, `clean_spot`, `locate`; fan `oscillate`,
`direction`; media player `previous`, `play_pause` (pause while playing), `next`, `stop`, `mute`,
`power`, `volume` (opens a panel over the card with mute, a slider and close, as on Bubble Card; its slider takes the `min`, `max` and `step` of the button's own `slider`, as Bubble Card's `min_volume` and `max_volume` limit both). Only those the entity supports are shown; those that would do nothing are greyed out.
As on Bubble Card, a media player that is off shows only `power`, an unavailable one shows none,
`play_pause` is drawn round and filled, and the others have no background and their icon in the
text colour, `power` in Home Assistant's accent colour while the player is not off (see
[Theming](theming.md)). `buttons` picks
which and in what order, `icons` changes theirs, and `position` is `row` or `bottom`.

## Button

The main card: an icon, a title and a subtitle, with anything from sub-buttons to a slider. Level:
card.

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture` | Its entity, a name in place of the entity's, its icon and colour (`picture: true` shows the entity's picture) |
| `state_color` | `false`: without a `color`, the icon is `--state-icon-color`, not its state's colour ([Colours](#colours)) |
| `show_icon`, `icon_animation`, `icon_badge` | Hide the icon; `spin`, `pulse`, `blink` or `shake` it; a small mark on its corner (`{ icon, text, color }`) |
| `title`, `subtitle` | [Text lines](#text-lines); `subtitle: false` leaves none |
| `subtitle_animation`, `scroll_text` | `pulse` or `blink` the subtitle; slide text that does not fit back and forth |
| `heading` | 1 to 6: with no tap action, its title is a heading of that level, so screen readers can move from one to the next, drawn at `--tangram-heading-size` and `--tangram-heading-weight` |
| `layout` | `horizontal` (default), `vertical` (icon above the text) or `icon` (the icon alone) |
| `tint` | Colour the whole body while the entity is on |
| `artwork_background` | `true`: the entity's picture, such as a media player's artwork, blurred behind the card, as Bubble Card's `cover_background`. A new picture fades in over the old one (`--tangram-artwork-blur`, `--tangram-artwork-opacity`) |
| `slider`, `menu`, `stepper`, `commands` | A slider, menu, stepper or command buttons, each a block of options: see [Sliders, menus, steppers and commands](#sliders-menus-steppers-and-commands) |
| `features`, `features_position` | Home Assistant's own card features, as a tile card takes them, `bottom` or `inline`; edited in its own features editor, as in a tile card's |
| `sub_buttons`, `bottom_sub_buttons`, `sub_button_rows` | [Sub-buttons](#sub-button) beside the text (in up to 3 rows) and in a row below it |
| `sub_buttons_position` | `bottom` puts the sub-buttons in the row below too, so the text has the whole width; with a `width` condition, only on a narrow card |
| `style` | Sizes and colours without CSS, for this card only: `border_radius`, `border_width`, `border_color`, `background`, `padding`, `icon_size`, `icon_radius`, `title_size`, `title_weight`, `subtitle_size`, `subtitle_weight`, `heading_size`, `heading_weight`, `heading_padding`, `sub_button_radius`, `sub_button_background`, `sub_button_text_size`, `tint_color`, `tint_opacity`, `tinted_icon_color`, `sub_button_tinted_icon_color`, `icon_background`, `slider_color`, `slider_opacity`, `icon_off_opacity`, `row_height`, `row_gap`, `row_line_height`, `row_subtitle_size`, `title_style`, `subtitle_style`, `bullet_size`, `bullet_color`. The two styles are normal or italic; padding takes a number for every side, or up to four, as CSS does, such as "16 16 13". Each sets the [theme variable](theming.md) of the same name |
| actions | `tap_action`, `hold_action`, `double_tap_action`; with any `icon_tap_action`, `icon_hold_action` or `icon_double_tap_action`, the icon becomes a button of its own |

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

A small button inside a button or a row. Level: primitive.

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture`, `state_color`, `show_icon`, `icon_animation` | As for a button |
| `title` | A [text line](#text-lines) beside the icon; `false` for the icon alone |
| `content_layout` | Where the icon goes beside the text: `left`, `right`, `top`, `bottom` |
| `slider`, `menu` | A slider inside it, or a list to pick from |
| `tint`, `background`, `show_background` | Colour it while on; its own background; or none |
| `fill_width`, `width`, `height` | Take the room left in its row; a fixed size in pixels |
| `hide_with_parent` | Hide while the button's entity is unavailable or missing |
| actions | `tap_action`, `hold_action`, `double_tap_action` |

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

One line of a list: icon, title, subtitle and a value. Level: primitive.

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture`, `state_color`, `show_icon`, `icon_animation` | As for a button, except that `state_color` is off unless set to `true` |
| `title`, `subtitle` | [Text lines](#text-lines): the main line, and a smaller one under it |
| `input` | An `input_text` or `text` row, or an `input_number` or `number` row in box mode, shows a box to type its value in, as on Home Assistant's entities card. It is sent on Enter or when the box loses focus, once it is the right length, matches the entity's pattern, and is within its minimum and maximum; what is wrong is said under the row. A `button` or `input_button` row shows a Press button, as there too, greyed out while unavailable. `false` shows the value instead |
| `press_confirmation` | Asks before the Press button presses, as Home Assistant asks for an action's `confirmation`: `true`, or `{ text: "Restart the router?" }` |
| `value`, `value_color` | The value at the end (the state if left out; `false` for none) and its colour |
| `wrap` | Wrap long text instead of cutting it |
| `bullet`, `bullet_color` | A bullet before the title, as a list in Home Assistant's markdown card: `true` for •, another character such as `"–"`, or an icon such as `mdi:check`, and its colour. Wrapped lines start under the text, not under the bullet. Either can be a [template](#templates) |
| `sub_buttons` | Sub-buttons at its end |
| actions | `tap_action`, `hold_action`, `double_tap_action` |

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
| `rows` | The [rows](#row); `type: row` can be left out |
| `rows_from` | More rows after them, one per item of a list in an entity's attribute, as it is now: `entity`, `attribute`, `max`, and `row`, every row's other options. A text item is the row's title; for items that are mappings, `title` and `subtitle` name the fields shown. Rows are made while the card is drawn, so `$each`, which repeats when the tangram is read, cannot do this |
| `visible_rows` | Rows shown before the rest scroll, such as `5`: the list is as tall as its first five, and scrolls when there are more |
| `bullet`, `bullet_color` | Every row's [bullet](#row) and its colour, unless the row gives its own |
| `style` | As for a button |

<!-- live: { sensor.cpu_temperature: { state: "48.5", attributes: { friendly_name: CPU temperature, unit_of_measurement: °C, device_class: temperature }, last_changed: 5m }, sensor.disk_free: { state: "212", attributes: { friendly_name: Disk, unit_of_measurement: GB } } } -->

```yaml
type: custom:tangram-stack
style: { heading_size: 16, heading_weight: 500 }
parts:
  - { type: heading, heading_style: card, title: { text: Server }, icon: mdi:server }
  - type: list
    rows:
      - { entity: sensor.cpu_temperature, subtitle: { last_changed: true } }
      - { entity: sensor.disk_free, value: [state, { text: free }] }
```

The last events an alarm keeps in an attribute, newest first:

```yaml
type: custom:tangram-list
rows: []
rows_from:
  entity: sensor.last_events
  attribute: recent          # ["08 Dec 21:04:12 · Armed · Ido", ...]
  max: 10
  row: { icon: mdi:shield-outline }
```

A template in `row` reads its own item as `item` and its place as `index`, from 0, so each row can
have its own bullet, icon or colour:

```yaml
type: custom:tangram-list
rows: []
rows_from:
  entity: sensor.last_events
  attribute: recent
  row:
    show_icon: false
    bullet: { template: "{{ 'mdi:alert' if 'Alarm' in item else 'mdi:circle-small' }}" }
    bullet_color: { template: "{{ 'red' if 'Alarm' in item else 'grey' }}" }
```

## Badge

A small pill: an icon and a short line, with an optional smaller line above it. Level: primitive; used
alone as `custom:tangram-badge` in a dashboard's badges.

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture`, `state_color`, `show_icon`, `icon_animation` | As for a button |
| `title`, `subtitle` | The main line (the state if left out; `false` for none), and a smaller line above it |
| `background`, `tint` | Its background; colour it while on |
| actions | `tap_action`, `hold_action`, `double_tap_action` |

Badges sit in a [badges](#badges) card, a [nav bar](#nav-bar), or the dashboard's own badges:

<!-- live: { sensor.outside_temperature: { state: "3.5", attributes: { friendly_name: Outside, unit_of_measurement: °C, device_class: temperature } }, binary_sensor.front_door: { state: "on", attributes: { friendly_name: Front door, device_class: door } } } -->

```yaml
type: custom:tangram-badges
badges:
  - { entity: sensor.outside_temperature, subtitle: { text: Outside } }
  - { entity: binary_sensor.front_door, tint: true }
```

## Badges

A card holding a row of badges. Level: card.

| Option | What it does |
|---|---|
| `badges` | The [badges](#badge) (`type: badge` can be left out) and [spacers](#spacer) |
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

A slider as a card of its own, a wide bar. `entity` is required. It takes the [slider
options](#sliders-menus-steppers-and-commands) directly (not under `slider:`), plus `name` and
`color`. Level: primitive, usable as a card.

<!-- live: { media_player.living_room: { state: playing, attributes: { friendly_name: Living room speaker, volume_level: 0.4, supported_features: 4 } } } -->

```yaml
type: slider          # in a tangram or a section
entity: media_player.living_room
name: Volume
show_value: always
```

## Stepper

Minus and plus buttons with a value, on their own. `entity` is required; takes the [stepper
options](#sliders-menus-steppers-and-commands) directly (not under `stepper:`), plus `name`. Level: primitive.

<!-- live: { climate.bedroom: { state: heat, attributes: { friendly_name: Bedroom, temperature: 20, current_temperature: 19.5, min_temp: 7, max_temp: 30, target_temp_step: 0.5, hvac_modes: ["off", heat], supported_features: 1 } } } -->

```yaml
type: stepper         # in a tangram or a section
entity: climate.bedroom
name: Bedroom
```

## Icon

An icon on its own: `entity`, `icon`, `color`, `picture`, `state_color`, `animation`, `badge` and actions. Level:
primitive.

<!-- live: { fan.bedroom: { state: "on", attributes: { friendly_name: Bedroom fan, percentage: 50 } } } -->

```yaml
type: icon            # in a tangram or a section
entity: fan.bedroom
animation: spin
tap_action: { action: toggle }
```

## Text

A line on its own: `entity`, `name`, `title` and `subtitle`. Level: primitive.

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
| `heading_style` | `title` (16px, the default) or `subtitle` (14px, secondary colour), as Home Assistant's heading card; or `card`, first in a [stack](#stack) or [group](#group), as Home Assistant's cards draw their `title`: 24px, 20px down, 16px in (a stack's or group's `style` sets `heading_size`, `heading_weight`, `heading_padding`) |
| actions | `tap_action`, `hold_action` and `double_tap_action`; none by default |
| `visibility`, `hidden`, `when`, `grid_options` | As every card; the whole width of a section unless `grid_options` says |

## Other cards

`type: ha_card` passes any card, Home Assistant's own or a custom one, given as `card`, on as it is:
`{ type: ha_card, card: { type: entities, entities: [...] } }`. Level: card. Parts inside it are that
card's business; it redraws on every change, since what it reads cannot be known. Where it stands is
the `ha_card`'s: a `grid_options` or `visibility` given to the card inside, as on a dashboard, is
moved to the `ha_card` (both `visibility` lists hold).

## Picture

A picture with parts of this library over it: a camera, a media player's artwork, any entity's
picture, or an image at an address. It covers Home Assistant's picture-entity, picture-glance and
picture-elements cards. Level: card.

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
| `state_filter_entity` | Whose state picks the filter, if not the picture's own: a camera's sleep sensor, say |
| `progress` | `true`: a media player's progress through what it plays, along the bottom edge |
| `elements` | Icons, texts, badges, sub-buttons and [buttons](#button), each with `position: { top, left }`, in percent (as picture-elements) or any CSS length; left out, the middle. `position: bottom`: in a band along the bottom, over a gradient, in white, as picture-glance's line, one above another, the progress last |
| `more_info_entity` | The entity a press opens in more-info, if not the picture's own: a camera's full-quality stream where the picture shows a lighter one, `more_info_entity: camera.front_door_hd`. It applies to every more-info action that names no `entity` of its own (Home Assistant's `camera_image` is something else: the camera shown for an entity that is not one) |
| `tap_action`, `hold_action`, `double_tap_action` | A press on the picture; more-info unless set. A more-info action may also name its own `entity` |
| `style` | As for a button |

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
  - { type: tangram, tangram: std_light, params: { light: light.living_room }, grid_options: { columns: 6 } }
  - { type: button, entity: binary_sensor.living_room_window, grid_options: { columns: 6 } }
```

| Option | What it does |
|---|---|
| `cards` | What a section takes, headings and other groups among them, except pop-ups and nav bars, by this library's names (`type: button`, `type: tangram`) |
| `style` | The [style](#button) of every card in it, such as `heading_size`, `heading_weight` and `heading_padding` for its headings |
| `visibility`, `hidden`, `when`, `grid_options` | As every card |

While every card in it but its headings is hidden, a group is hidden too and takes no place.

## Stack

Parts one after another in one card: a list with a footer row under a line, two buttons side by
side, a picture over a list. Level: card. Where a [group](#group) places cards, each in its own
frame, a stack is one card: a part that is a card on its own, such as a list or a button, is drawn
here without its frame, and a primitive, such as a row or a text, in the padding it would have as a
card.

| Option | What it does |
|---|---|
| `parts` | Buttons, lists, rows, texts, icons, sliders, steppers, sub-buttons, badges, headings, pictures, [dividers](#divider), other stacks, and instances of tangrams that make one of these |
| `direction` | `vertical`, one under another (the default), or `horizontal`, side by side in equal widths |
| `gap` | Space between the parts, in px |
| `align` | Where the parts stand across the stack: `stretch` (the default), `start`, `center` or `end` |
| `style` | As for a button: the card's background, border, corners |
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

A line between two parts of a [stack](#stack), as Home Assistant's entities card draws above its
footer: 1px of `--divider-color` across the card, standing up between parts side by side. Level:
primitive. It is drawn only where a part shows on each side of it, and once between them, so a part
that hides takes its line with it.

| Option | What it does |
|---|---|
| `visibility`, `hidden`, `when` | As every component |

Its colour, thickness and spacing are the [theme variables](theming.md#stacks)
`--tangram-divider-color`, `--tangram-divider-width` and `--tangram-divider-spacing`.

## Spacer

`{ type: spacer }` grows: in a horizontal [stack](#stack) or among [badges](#badges) it pushes what
follows to the far end, small parts as wide as they draw; vertically, it takes the height left.
Level: primitive.

## Graph

A history line edge to edge, Home Assistant's own graph as its entities card draws in its footer:
put it in a [stack](#stack) under a list (with `padding: "8 8 0"`, as there) or a button. Level:
primitive. `entity` is required; `hours_to_show` (24), `detail` (1, a point an hour, or 2, more),
`color` (the accent unless given) and `limits: { min, max }` are Home Assistant's. A press opens
more-info. It draws real history, not the Studio's made-up states.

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
  - { type: tangram, tangram: std_light, params: { light: light.kitchen } }
trigger: [{ condition: state, entity: binary_sensor.door, state: "on" }]
auto_close: 30
```

| Option | What it does |
|---|---|
| `hash` | Letters, digits, `-` and `_`. The pop-up is open while the address ends in `#hash` |
| `header` | Parts side by side before the close button, as in a horizontal [stack](#stack): a [button](#button) with sub-buttons, as Bubble Card's pop-up header. Without it, only the close button. Its first title or entity names the pop-up for screen readers |
| `show_header`, `show_close_button` | `false` hides the whole header, or only its close button |
| `cards` | Buttons, sliders, lists, badges and card-level tangrams, by this library's names (`type: button`, `type: tangram`), not `custom:tangram-*`; a card of Home Assistant's own goes in `{ type: ha_card, card: {...} }` |
| `trigger` | [Conditions](#conditions): the pop-up opens when they come to hold (not when the page opens while they already hold) |
| `trigger_close` | Closes when the `trigger` conditions stop holding; on unless `false`. So a pop-up that waits for something is `trigger` on "waiting", and closes once it is done |
| `close_when` | [Conditions](#conditions) that close it when they come to hold while it is open, however it was opened; they never open it. Holding already when it opens, they wait for the next change. So a pop-up opened by hand can close on success and stay open on a failure, to show it: `close_when: [{ condition: state, entity: sensor.sign_in, state: success }]` |
| `auto_close` | Seconds without a touch or a key, then it closes |
| `close_on_click` | `true`: closes after any press on its cards |
| `close_by_clicking_outside` | `false`: a press outside it does not close it |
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

**Closing it:** the close button, Escape, a click outside it (unless `close_by_clicking_outside: false`), its trigger stopping, `close_on_click`, `auto_close`, going back, or, on a narrow screen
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
order: last_changed
```

| Option | What it does |
|---|---|
| `badges` | The badges, each with its own actions |
| `highlight` | `current` (the default) marks the badge whose view or `#hash` the page is on, or whose pop-up is open; `none` marks nothing |
| `order` | `as_written` (the default), or `last_changed`: the badges whose entity changed last come first, as with a motion sensor per room |

To share one nav bar between views, make it a tangram and put an instance of it on each view. One
nav bar is drawn per page: a second shows in the editor with a note and draws nothing. On a wide
screen the bar sits beside the sidebar, as wide as the view, and the view leaves room at its end
so its last cards are not under it; on a narrow one it spans the screen and scrolls sideways when
the badges do not fit. It is a navigation landmark, and the marked badge says so to screen readers
(`aria-current`). An open pop-up covers it.

## Section

`type: section` with `cards`: buttons, sliders, lists, badges, groups, stacks, pop-ups, nav bars, other cards and instances of
card-level tangrams, each placed with `grid_options`. Level: section. A section-level tangram is put
on a dashboard as a section whose strategy is `custom:tangram`:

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

## Tangrams

A tangram is a component made of others, kept in `config/tangram/` as YAML and edited in the Studio:

```yaml
tangram: std_light
level: card              # primitive, card, section or dashboard
params:
  light: { type: entity, domain: light, required: true }
  name: { type: string }
slots:
  extra: { accepts: sub_button }
render:
  type: button
  entity: { $param: light }
  name: { $param: name }
  tint: true
  sub_buttons: [{ $slot: extra }]
variants:
  "Off":
    params: { light: light.demo_lamp }
    states: { light.demo_lamp: "off" }
```

A made-up state is a preset (`unavailable`, `unknown`, `missing`, `long_name`, `long_value`) or
`{ state, attributes, last_changed }`, where `last_changed` is a time or how long ago (`15m`, `2h`,
`3d`; now if left out). Templates are worked out by Home Assistant, which does not see made-up
states; the Studio says when a template reads one.

**Parameter types.** Each takes `description`, `required` and a `default`. Inside `{ }`, a text with a
comma needs quotes, `description: "Lights, fans and the rest"`: without them, YAML ends the value at
the comma.

| `type` | Takes | Also |
|---|---|---|
| `entity` | an entity id | `domain`: one or a list, for the picker and the check |
| `string` | text | |
| `number` | a number | `min`, `max` |
| `boolean` | `true` or `false` | |
| `icon` | an icon, `mdi:name` | |
| `color` | a [colour](#colours) | |
| `enum` | one of `options` | `options`: the list |
| `line` | a [text line](#text-lines), or `false` (or `[]`) for no line, where the option it fills takes `false`, as `subtitle` does | |
| `template` | a template's text, for a `{ template: ... }` | |
| `action` | an [action](#actions) | |
| `conditions` | a list of [conditions](#conditions) | |
| `style`, `slider`, `menu`, `stepper`, `commands` | that block of options; given ones are laid over the default one by one | `options`: which of the block's options the instance may set |
| `list` | any number of items | `of`, `min`, `max`: see [Lists and loops](#lists-and-loops) |

`entity`, `string`, `number`, `boolean`, `icon`, `color` and `enum` also take a [value that changes
with the state](#values-that-change-with-the-state) or a [template](#templates), whose results are
checked like the value itself.

`{ $param: name }` stands for a parameter's value and `{ $slot: name }` for whatever an instance puts
in the slot. A slot `accepts` a component type, `card` (what a section takes), or a list,
`[card, divider]`; an item may leave out its `type` where it takes one type. `max` and `required`
limit the count. `variants` are the cases the Studio shows: parameters, slot contents, and made-up states
for the entities they use, so a tangram can be tried as "off" or "unavailable" without touching the
real one.

### Lists and loops

A `list` parameter holds any number of items: plain values (`of: { type: entity }`) or a few fields
each, declared like parameters. `$each` repeats part of the render once per item, wherever a list
stands (cards, sub-buttons, rows, badges, an action's `entity_id`):

```yaml
params:
  devices:
    type: list
    min: 1                   # and max, optional
    of:
      switch: { type: entity, required: true }
      name: { type: string }
render:
  type: section
  cards:
    - $each: devices
      as: device             # the source's name if left out
      render:
        type: tangram
        tangram: std_switch
        params: { switch: { $item: device.switch }, name: { $item: device.name } }
```

`{ $item: device.switch }` reads a field, `{ $item: device }` the whole item, `{ $index: device }`
its place from 1. `{ $item: zone.words, default: { $param: words } }` falls back to the default, here a
parameter of the whole list, for items that leave the field out. An item's own list can be repeated inside (`$each: { $item: device.parts }`).
Errors name the item: `parameter "devices 2" needs "switch"`. In the dashboard editor and the
Studio's "Try it with", a list is edited as rows that are added, moved and removed;
`socket_gangs` and `std_device_group` are examples.

`{ $if: name, render: part }` draws the part only while the parameter is given (a list: has
items), anywhere a value or a list item stands. The `socket` tangram's second outlet is one, so the
same tangram is a single socket when `right` is left out.

### A different look at each width

A `when` entry with a `width` condition changes options only on a card of that width:

```yaml
when:
  - if: { condition: width, below: 275 }
    set: { sub_buttons_position: bottom }
```

In the Studio, "Only at this width" writes these entries: pick Half, Section or Wide, turn it on,
and every option changed in the inspector applies only at that width (Half: narrower than 275 px;
Section: 275 to 565 px; Wide: wider than 565 px). The Conditions tab shows the entries as they are.

"Arrange" turns the Studio's preview into a builder. A press on a part selects it in the inspector
instead of doing what it does; dragging a part moves it to another place that takes it (a button's
sub-buttons, a list's rows, a section's or a pop-up's cards, a tangram's slot), with a line where it
lands and Escape to cancel. Above the preview, a palette holds the components and the tangrams that
fit somewhere in this one: drag one into the preview, or press it to add it to the selected part, or
the nearest one around it that takes it. A card selected in a section has a handle on its far edge
that sets its width in the section's twelve columns (`grid_options.columns`, at every width). Parts
go only into lists; there is no free positioning. Where a list is made by `$each`, `$if` or a slot,
its parts are not moved from the preview; the structure tree does that, and stays the way to do all
of this from the keyboard.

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
- **Less motion.** With the system set to reduce motion, icon animations, scrolling text, the
  slider's glide and the pulse and blink of subtitles stop.
- **Redrawing.** A component redraws only when an entity it names changes, or something every
  component reads (language, theme, user). A template that picks the entity, or another card inside
  it, makes it redraw on every change.
