# What every component takes

| Option | What it does |
|---|---|
| `visibility` | A list of [conditions](#conditions); the component shows only while all hold. Not access control: hidden parts are still in the page |
| `hidden` | `true` hides it |
| `when` | Options that change while conditions hold: `[{ if: <condition or list>, set: { option: value } }]`. Later entries win |
| `disabled` | (button, sub-button, row, badge, slider, stepper and list) Shown greyed and does nothing when pressed |
| `theme` | A [theme](theming.md#themes) for this part and everything in it: one of this library's, or else one of Home Assistant's by name. Or a list, each over those before it: `theme: [pill, small_corners]` ([looks and add-ons](theming.md#looks-and-add-ons)) |
| `style` | [Theme variables](theming.md) for this part and everything in it, inline, so they beat its `theme`: the name less `--tangram-`, `_` for `-`, as `title_size: 16` or `background: amber`. A number is in px, an opacity's in %; `padding` takes up to four, as `"16 16 13"`; `title_style` and `subtitle_style` are `normal` or `italic` |
| `grid_options` | (cards) Where Home Assistant's grid puts it: `columns` (1 to 12, or `full`) and `rows` (a number or `auto`). Left out, a card takes the whole width of the section, as Home Assistant's own cards do |

A tangram's instance (`custom:tangram-card`, or `type: tangram` inside another) takes
`visibility`, `theme` (over the tangram's own), `style` (laid over the tangram's own, key by key),
`grid_options`, `hidden` and `when`. `hidden` and `when` apply to the tangram's outer part, after its own `when`, so they
win. For a part further in, give the tangram a parameter.

```yaml
type: custom:tangram-card
tangram: light
params: { entity: light.kitchen }
when:
  - if: { condition: state, state: "on" }
    set: { style: { background: amber } }
```

Most options can be a [value that changes with the state](#values-that-change-with-the-state) or a
[template](#templates). `type`, `card`, `when`, `visibility`, `grid_options` and the lists of parts
(`sub_buttons`, `bottom`, `rows`, `badges`, `cards`, `parts`, `header` and `tabs`) cannot. A
[text line](#text-lines) takes a template as an item of its own: `{ template: "{{ ... }}" }`.

### Actions

`tap_action`, `hold_action` and `double_tap_action` take Home Assistant's own actions (`toggle`,
`more-info`, `navigate`, `url`, `perform-action`, `assist`, `none`), and one of ours,
`{ action: popup }`, which opens a [pop-up](components.md#pop-up). The action is handed to Home Assistant as its
own cards hand theirs, so `fire-dom-event` (used by browser_mod and similar) passes on too. A slider or menu that already uses a press
makes the action that press would start an error, so nothing is silently ignored.

An action that arms or disarms an alarm panel asks for its code first when the panel wants one, as
Home Assistant's own cards do: not when the action's `data` gives a `code`, nor when the entity's
settings in Home Assistant have a default one.

A lock's code is asked for only where the button or sub-button says `ask_code: true`: before a press,
or one of its `commands`, locks, unlocks or opens a lock that takes a code. The same two exceptions
hold, and the code is kept nowhere. Without it, a lock that needs a code refuses the press.

**Defaults.** An action left out does what Home Assistant's own cards do: a tap and a hold open the
entity's more-info, and a double tap does nothing. A part without an entity does nothing unless an
action is set, a part with a [menu](#sliders-menus-steppers-and-commands) opens it on a tap, and a
heading does nothing unless set. `{ action: none }` turns one off.

### Text lines

`title`, `subtitle` and `value` are text lines: one item, or a list
of items shown joined by ` · `. `false` shows no line, also where one would come by itself. An item is:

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

Items that read a time take `format`, as `last_changed` does, also an `attribute` or a `state` that is
one. Items that read a value also take `prefix` and `suffix`, and any item takes `italic: true`. A missing entity reads "Entity not found"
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
colour Home Assistant gives the entity's state: grey while off, a light's own
colour while on ([the light shade](theming.md#icon); `light_color: false` draws an on light, and its
sub-buttons', in Home Assistant's amber, or the theme's one colour). Off, it is `--state-icon-color`, as on the entities card's
rows. What Home Assistant draws in its one amber, such as a switch, is blue here
([`--tangram-plain-active-color`](theming.md#card)). It is on for buttons, sub-buttons, badges and icons, and off for a list's rows.

### Sliders, menus, steppers and commands

Several components can carry these. Each takes `enabled: false` to switch one off that a tangram
turned on.

**`slider`**: drag on the component to set a value.

| Option | What it does |
|---|---|
| `control` | What it sets, by the entity's kind (below) |
| `activation` | What starts it: `swipe`, `hold` or `tap` (below) |
| `hold_time` | How long `hold` waits, 50 to 2000 ms |
| `direction` | Which way it grows: `right`, `left`, `up`, `down`. Left out, it grows the way the text reads (`left` in a right-to-left language) |
| `stops`, `free` | The only values to choose from, and whether a double tap frees the slider from them ([below](#slider-stops)) |
| `min`, `max`, `step` | The range; the entity's own when left out. On a light's brightness the track still spans 0 to 100 % and fills to the brightness exactly; `min` and `max` only limit what a drag can set |
| `invert`, `relative`, `live` | Fill from the other end; drag from the current value instead of jumping to the finger; send while dragging, not only on release |
| `show_value`, `value_position` | `dragging`, `always` or `never`; in a button, `start`, `end` or `center` |
| `saturation` | With `control: hue`, the saturation every hue is set with, so a white light takes the colour |
| `transition`, `haptic`, `read_only` | A light's transition in seconds; haptic feedback in the app while dragging; show only |

`activation` decides what else a press can do:

- `swipe`: a drag along the slider slides at once. A tap still does the tap action. The default on a
  button, so that a touch while scrolling sets nothing;
- `hold`: press, wait, then drag. A tap still does the tap action;
- `tap`: any press or drag sets the value, so the component cannot also have a tap, hold or
  double-tap action, or a menu. The default on a sub-button and for a [slider](components.md#slider)
  on its own, which are there only to be set.

| Entity | `control`, the first by default |
|---|---|
| light | `brightness`, `color_temp`, `hue`, `saturation`, and `color` with [stops](#slider-stops) |
| cover | `position`, `tilt` |
| valve | `position` |
| fan | `speed` |
| media_player | `volume` |
| climate | `temperature`, `target_temp_low`, `target_temp_high`, `humidity` |
| water_heater | `temperature` |
| humidifier | `humidity` |
| number, input_number | `value` |

Anything else is shown but cannot be dragged.

The keyboard works too: the arrow keys move it a step, Page Up and Down ten steps, Home and End to
the ends. Screen readers read it as a slider with its value.

#### Slider stops

`stops` lists the values a slider can be set to. A tap goes to the stop under the finger, a drag from
stop to stop, and the arrow keys to the one before or after:

<!-- live: { light.lamp: { state: "on", attributes: { friendly_name: Lamp, brightness: 153, color_mode: brightness, supported_color_modes: [brightness] } } } -->

```yaml
type: slider
entity: light.lamp
name: Lamp
show_value: always
stops: [1, 25, 60, 100]
```

- The stops are evenly spaced, so 1 % is as easy to reach as 100 %. An entity set elsewhere to a value
  between two shows it, and stays there until the slider is touched.
- A stop can have a name, shown in place of its value: `{ value: 2700, name: Warm }`.
- `control: color` mixes whites and colours in one list, in the order given: `2700K`, `"#ff8800"` (in
  quotes, or YAML reads a comment), or a name: `white`, `red`, `salmon`, `orange`, `gold`, `yellow`,
  `green`, `turquoise`, `cyan`, `skyblue`, `blue`, `purple`, `magenta`, `violet` or `pink`.
- A stop the entity cannot take, such as a white outside a lamp's range or a colour on a lamp without
  colours, is left out.
- **A double tap, or Enter, frees the slider from its stops**, for any value in `min`, `max` and `step`;
  a colour slider then slides over every hue. It goes back to its stops 5 seconds after it is let go.
  A single tap waits a quarter of a second to see whether a second one comes. `free: false` leaves
  this out, and so does a `double_tap_action` of the component's own.

<!-- live: { light.strip: { state: "on", attributes: { friendly_name: Strip, brightness: 200, color_mode: color_temp, color_temp_kelvin: 2700, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: [color_temp, hs] } } } -->

```yaml
type: slider
entity: light.strip
name: Strip
control: color
stops:
  - { value: 2700K, name: Warm }
  - { value: 5000K, name: Daylight }
  - orange
  - magenta
  - "#3366ff"
```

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

**`commands`** (buttons): a button for each thing the entity can be told to do. Only those the entity
supports are shown, and those that would do nothing are greyed out. `buttons` picks which and in what
order, `icons` changes theirs, and `position` is `side` or `bottom`. The names, by entity:
cover and valve `open`, `stop`, `close`; cover also `open_tilt`, `stop_tilt`, `close_tilt`;
lock `lock`, `unlock`, `open`;
alarm panel `arm_home`, `arm_away`, `arm_night`, `arm_vacation`, `arm_custom_bypass` while it is
disarmed, and otherwise only `disarm`;
vacuum `start`, `pause`, `stop`, `return_to_base`, `clean_spot`, `locate`;
fan `oscillate`, `direction`;
media player `previous`, `play_pause`, `next`, `stop`, `mute`, `power`, `volume`.

A media player that is off shows only `power`, and an unavailable one shows none. Its `volume` opens a
panel over the card with mute, a slider and close; the slider takes the `min`, `max` and `step` of
the button's own `slider`. Their look is on the [Theming](theming.md) page.
