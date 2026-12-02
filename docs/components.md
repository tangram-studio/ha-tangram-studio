# Components

Every component, what it is for, its options and an example. The options here are the ones
`src/schema/components.ts` accepts; that file is the authority if they ever differ. Colours, sizes and
fonts that a theme sets are in [`theming.md`](theming.md). The dev tangrams in `dev/config/tangram/`
are larger worked examples, and `dev/screens/` holds a picture of each of their variants.

## Using them

| On a dashboard | Card `type` | Is |
|---|---|---|
| A button | `custom:tangram-button` | the [button](#button) |
| A list | `custom:tangram-list` | the [list](#list) |
| A row of badges | `custom:tangram-badges` | the [badges](#badges) card |
| A pop-up | `custom:tangram-popup` | the [pop-up](#pop-up): cards that open over the dashboard |
| A footer | `custom:tangram-footer` | the [footer](#footer): badges fixed to the bottom of the view |
| A badge (in the dashboard's badges) | `custom:tangram-badge` | the [badge](#badge), or a tangram that renders one |
| A tangram | `custom:tangram-card` | an instance: `tangram`, `params`, `slots` |
| A section made from a tangram | section `strategy: { type: custom:tangram }` | an instance of a section-level tangram |

Inside a tangram's `render`, or a slot, the same components are written without `custom:`, by the
names below (`type: button`, `type: row`...). An instance of another tangram there is
`type: tangram`.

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
| `grid_options` | (cards) Where Home Assistant's grid puts it: `columns` (1 to 12, or `full`) and `rows` (a number or `auto`) |

Any option can be a [value that changes with the state](#values-that-change-with-the-state) or a
[template](#templates).

### Actions

`tap_action`, `hold_action` and `double_tap_action` take Home Assistant's own actions (`toggle`,
`more-info`, `navigate`, `url`, `perform-action`, `assist`, `none`), and one of ours,
`{ action: popup }`, which opens a [pop-up](#pop-up). A slider or menu that already uses a press
makes the action that press would start an error, so nothing is silently ignored.

### Text lines

`title`, `subtitle`, `secondary`, `value`, `content` and `label` are text lines: one item, or a list
of items shown joined by ` · `. An item is:

| Item | Shows |
|---|---|
| `name`, `state`, `last_changed`, `last_updated` | that of the component's own entity, as Home Assistant formats it |
| `{ attribute: brightness }` | an attribute, formatted; `entity:` for another entity's |
| `{ state: sensor.outside }` | another entity's state (`true`: the component's own) |
| `{ name: sensor.outside }` | another entity's name |
| `{ last_changed: true, format: time }` | a time, as `relative`, `time`, `date`, `datetime` or `time_or_date` |
| `{ text: "Hello" }` | fixed text |
| `{ template: "{{ ... }}" }` | a Home Assistant template, kept up to date |
| `{ map: { "on": Open, "off": Shut }, default: "?" }` | a word picked by the state |

Items that read a value also take `prefix` and `suffix`. A missing entity reads "Entity not found"
once, however many items read from it. Each item keeps its own text direction, so a reading such as
"21.5 °C" stays the right way round in a right-to-left language.

```yaml
subtitle: [state, { attribute: current_temperature, suffix: " now" }, { last_changed: true }]
```

### Conditions

Used by `visibility`, `when` and a tangram's conditions. A list means all of them.

| `condition` | Holds while |
|---|---|
| `state` | `entity` (or its `attribute`) is `state` (one or a list), or is not `state_not` |
| `numeric_state` | `entity` (or its `attribute`) is `above` and/or `below` |
| `available` | `entity` (the component's own if left out) is neither unavailable nor missing |
| `user` | the person looking is one of `users` (user ids) |
| `screen` | the `media_query` matches, such as `"(min-width: 768px)"` |
| `width` | the card is wider than `above` and/or narrower than `below` (pixels): its own width, not the screen's, so a half-width card and a full one differ on the same screen |
| `time` | it is `after` and/or `before` a time, on one of `weekdays` |
| `location` | the person of the user looking is in one of `locations` (`home`, `not_home`, a zone's name), in one of the zones in `target`, or `away` |
| `template` | the `template` renders true; it can read the component's entity as `entity` |
| `and`, `or`, `not` | of the `conditions` it holds |

These are checked in the browser. Without `entity`, `state`, `numeric_state` and `available` are
about the component's own entity.

**Home Assistant's conditions.** Any condition in Home Assistant's own format, the one its
automations and its dashboards' Visibility tab use, works too, and Home Assistant checks it
itself: `state` and `numeric_state` with `entity_id` (and `for`, how long it has been so),
`template` with `value_template`, `sun`, `zone`, `device`, `time` with `weekday`, and the
conditions integrations add. A `state` or `numeric_state` among them without `entity_id` is about
the component's own entity. A mistake in one is shown on the card as Home Assistant reports it.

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
kept up to date. An `entity` given by a template is allowed too; the component then redraws on every
change in the house, since what it reads cannot be known in advance. In the Studio and the card
editors, an option holding a template is edited in Home Assistant's own template editor; emptying it
leaves the option without one.

### Colours

`color`, `background`, `value_color` and the like take a colour name from Home Assistant's colour
picker (`primary`, `amber`, `deep-orange`, `disabled`...), which follows the theme, or any CSS colour.
Left out, an icon takes the colour Home Assistant gives its entity's state.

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
| `min`, `max`, `step` | The range; the entity's own when left out |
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
sent), `icon_minus`, `icon_plus`, `haptic` and `position` (`row`, beside the text, or `bottom`).

**`commands`** (buttons): a button for each thing the entity can be told to do: cover and valve
`open`, `stop`, `close` (covers also `open_tilt`, `stop_tilt`, `close_tilt`); lock `lock`, `unlock`,
`open`; vacuum `start`, `pause`, `stop`, `return_to_base`, `clean_spot`, `locate`; fan `oscillate`,
`direction`. Only those the entity supports are shown. `buttons` picks which and in what order,
`icons` changes theirs, and `position` is `row` or `bottom`.

## Button

The main card: an icon, a title and a subtitle, with anything from sub-buttons to a slider. Level:
card.

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture` | Its entity, a name in place of the entity's, its icon and colour (`picture: true` shows the entity's picture) |
| `show_icon`, `icon_animation`, `icon_badge` | Hide the icon; `spin`, `pulse`, `blink` or `shake` it; a small mark on its corner (`{ icon, text, color }`) |
| `title`, `subtitle` | [Text lines](#text-lines); `subtitle: false` leaves none |
| `subtitle_animation`, `scroll_text` | `pulse` or `blink` the subtitle; slide text that does not fit back and forth |
| `heading` | 1 to 6: with no tap action, its title is a heading of that level, so screen readers can move from one to the next |
| `layout` | `horizontal` (default), `vertical` (icon above the text) or `icon` (the icon alone) |
| `tint` | Colour the whole body while the entity is on |
| `slider`, `menu`, `stepper`, `commands` | [As above](#sliders-menus-steppers-and-commands) |
| `features`, `features_position` | Home Assistant's own card features, as a tile card takes them, `bottom` or `inline`; edited in its own features editor, as in a tile card's |
| `sub_buttons`, `bottom_sub_buttons`, `sub_button_rows` | [Sub-buttons](#sub-button) beside the text (in up to 3 rows) and in a row below it |
| `sub_buttons_position` | `bottom` puts the sub-buttons in the row below too, so the text has the whole width; with a `width` condition, only on a narrow card |
| `style` | Sizes and colours without CSS: `border_radius`, `border_width`, `border_color`, `background`, `padding`, `icon_size`, `icon_radius`, `title_size`, `subtitle_size`, `sub_button_radius`, `tint_opacity`, `icon_background`, `slider_color`, `slider_opacity` |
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
| `entity`, `name`, `icon`, `color`, `picture`, `show_icon`, `icon_animation` | As for a button |
| `content` | A [text line](#text-lines) beside the icon |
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

One line of a list: icon, title, secondary line and a value. Level: primitive.

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture`, `show_icon`, `icon_animation` | As for a button |
| `title`, `secondary` | [Text lines](#text-lines) |
| `value`, `value_color` | The value at the end (the state if left out; `false` for none) and its colour |
| `wrap` | Wrap long text instead of cutting it |
| `sub_buttons` | Sub-buttons at its end |
| actions | `tap_action`, `hold_action`, `double_tap_action` |

Rows live in a [list](#list):

<!-- live: { binary_sensor.front_door: { state: "off", attributes: { friendly_name: Front door, device_class: door }, last_changed: 2h }, lock.back_door: { state: locked, attributes: { friendly_name: Back door } } } -->

```yaml
type: custom:tangram-list
title: { text: Doors }
rows:
  - { entity: binary_sensor.front_door, secondary: { last_changed: true } }
  - entity: lock.back_door
    sub_buttons:
      - icon: mdi:lock-open-variant
        tap_action:
          action: perform-action
          perform_action: lock.unlock
          target: { entity_id: lock.back_door }
```

## List

A card of rows under a title. Level: card.

| Option | What it does |
|---|---|
| `title`, `icon`, `color` | The heading; `entity` and `name` give the title items something to read |
| `rows` | The [rows](#row); `type: row` can be left out |
| `style` | As for a button |

<!-- live: { sensor.cpu_temperature: { state: "48.5", attributes: { friendly_name: CPU temperature, unit_of_measurement: °C, device_class: temperature }, last_changed: 5m }, sensor.disk_free: { state: "212", attributes: { friendly_name: Disk, unit_of_measurement: GB } } } -->

```yaml
type: custom:tangram-list
title: { text: Server }
icon: mdi:server
rows:
  - { entity: sensor.cpu_temperature, secondary: { last_changed: true } }
  - { entity: sensor.disk_free, value: [state, { text: free }] }
```

## Badge

A small pill: an icon and a short line, with an optional label above it. Level: primitive; used
alone as `custom:tangram-badge` in a dashboard's badges.

| Option | What it does |
|---|---|
| `entity`, `name`, `icon`, `color`, `picture`, `show_icon`, `icon_animation` | As for a button |
| `label`, `content` | A small line above, and the main line (the state if left out; `false` for none) |
| `background`, `tint` | Its background; colour it while on |
| actions | `tap_action`, `hold_action`, `double_tap_action` |

Badges sit in a [badges](#badges) card, a [footer](#footer), or the dashboard's own badges:

<!-- live: { sensor.outside_temperature: { state: "3.5", attributes: { friendly_name: Outside, unit_of_measurement: °C, device_class: temperature } }, binary_sensor.front_door: { state: "on", attributes: { friendly_name: Front door, device_class: door } } } -->

```yaml
type: custom:tangram-badges
badges:
  - { entity: sensor.outside_temperature, label: { text: Outside } }
  - { entity: binary_sensor.front_door, tint: true }
```

## Badges

A card holding a row of badges. Level: card.

| Option | What it does |
|---|---|
| `badges` | The [badges](#badge); `type: badge` can be left out |
| `end_badges` | Badges pushed to the far end of the row |
| `alignment` | How `badges` share the row: `start`, `center`, `end`, `justify` |

<!-- live: { person.someone: { state: home, attributes: { friendly_name: Alex } }, sensor.outside_temperature: { state: "3.5", attributes: { friendly_name: Outside, unit_of_measurement: °C, device_class: temperature } }, binary_sensor.frost: { state: "on", attributes: { friendly_name: Frost, device_class: cold } } } -->

```yaml
type: custom:tangram-badges
badges:
  - { entity: person.someone, content: name }
  - entity: sensor.outside_temperature
    color: { map: { "on": red }, default: blue, entity: binary_sensor.frost }
end_badges:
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

Minus and plus buttons with a value, on their own. `entity` is required; takes the stepper options
directly, plus `name`. Level: primitive.

<!-- live: { climate.bedroom: { state: heat, attributes: { friendly_name: Bedroom, temperature: 20, current_temperature: 19.5, min_temp: 7, max_temp: 30, target_temp_step: 0.5, hvac_modes: ["off", heat], supported_features: 1 } } } -->

```yaml
type: stepper         # in a tangram or a section
entity: climate.bedroom
name: Bedroom
```

## Icon

An icon on its own: `entity`, `icon`, `color`, `picture`, `animation`, `badge` and actions. Level:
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

## Other cards

`type: ha_card` passes any card, Home Assistant's own or a custom one, on as it is:
`{ type: ha_card, card: { type: entities, entities: [...] } }`. Level: card. Parts inside it are that
card's business; it redraws on every change, since what it reads cannot be known.

## Pop-up

Cards that open over the dashboard, and take no place in its grid. While the dashboard is being
edited, and in the Studio, the pop-up shows its cards in place, with an Open button. Level: card.

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } }, binary_sensor.door: { state: "off", attributes: { friendly_name: Door } } } -->

```yaml
type: custom:tangram-popup
hash: kitchen                 # opened by going to #kitchen
title: { text: Kitchen }
icon: mdi:silverware-fork-knife
entity: light.kitchen         # the header shows its state; a press on the header toggles it
cards:                        # what a section takes, except another pop-up
  - { type: tangram, tangram: std_light, params: { light: light.kitchen } }
trigger: [{ condition: state, entity: binary_sensor.door, state: "on" }]
auto_close: 30
```

| Option | What it does |
|---|---|
| `hash` | Letters, digits, `-` and `_`. The pop-up is open while the address ends in `#hash` |
| `title`, `icon`, `entity` | The header. Without any of them, only the close button is shown |
| `cards` | Buttons, sliders, lists, badges, other cards and card-level tangrams |
| `trigger` | [Conditions](#conditions): the pop-up opens when they come to hold (not when the page opens while they already hold) |
| `auto_close` | Seconds without a touch or a key, then it closes |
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

**Closing it:** the close button, Escape, a click outside it, going back, or, on a narrow screen
where it is a sheet from the bottom, pulling it down by its grip. A pop-up opened from a link that
ends in its hash closes to the same page without the hash. A pop-up in a section tangram is part of
the section, so a room can carry its own pop-up.

It is drawn with the browser's own `<dialog>`: focus stays inside while it is open, the page behind
cannot be used, and its name is its title (or its entity's name). With reduced motion it does not
slide or grow. A more-info dialog opened from inside it opens above it.

## Footer

A bar of [badges](#badge) fixed to the bottom of the view, to move between views and open pop-ups.
It takes no place in the grid; while the dashboard is being edited, and in the Studio, it is drawn
in place. Level: card.

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: color_temp, color_temp_kelvin: 3000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp] } } } -->

```yaml
type: custom:tangram-footer
badges:
  - { icon: mdi:sofa, content: { text: Living }, tap_action: { action: navigate, navigation_path: /home/living } }
  - { icon: mdi:bed, content: { text: Bedroom }, tap_action: { action: navigate, navigation_path: /home/bedroom } }
  - { entity: light.kitchen, tap_action: { action: popup, popup: kitchen } }
order: last_changed
```

| Option | What it does |
|---|---|
| `badges` | The badges, each with its own actions |
| `highlight` | `current` (the default) marks the badge whose view or `#hash` the page is on, or whose pop-up is open; `none` marks nothing |
| `order` | `as_written` (the default), or `last_changed`: the badges whose entity changed last come first, as with a motion sensor per room |

To share one footer between views, make it a tangram and put an instance of it on each view. One
footer is drawn per page: a second shows in the editor with a note and draws nothing. On a wide
screen the bar sits beside the sidebar, as wide as the view, and the view leaves room at its end
so its last cards are not under it; on a narrow one it spans the screen and scrolls sideways when
the badges do not fit. It is a navigation landmark, and the marked badge says so to screen readers
(`aria-current`). An open pop-up covers it.

## Section

`type: section` with `cards`: buttons, sliders, lists, badges, pop-ups, footers, other cards and instances of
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

`{ $param: name }` stands for a parameter's value and `{ $slot: name }` for whatever an instance puts
in the slot. `variants` are the cases the Studio shows: parameters, slot contents, and made-up states
for the entities they use, so a tangram can be tried as "off" or "unavailable" without touching the
real one. The architecture (`architecture.md`) says how tangrams are resolved and kept up to date.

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
its place from 1. An item's own list can be repeated inside (`$each: { $item: device.parts }`).
Errors name the item: `parameter "devices 2" needs "switch"`. In the dashboard editor and the
Studio's "Try it with", a list is edited as rows that are added, moved and removed;
`socket_gangs` and `std_device_group` are the dev examples.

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
