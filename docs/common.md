# What every component takes

<!-- options: common -->

A button, sub-button, row, badge, slider, stepper and list also take `disabled`: greyed out, and a
press does nothing.

A tangram's instance (`custom:tangram-card`, or `type: tangram` inside another) takes
`visibility`, `theme` (over the tangram's own), `style` (laid over the tangram's own, key by key),
`grid_options`, `hidden` and `when`. `hidden` and `when` apply to the tangram's outer part, after its own `when`, so they
win. For a part further in, give the tangram an input.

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
(`sub_buttons`, `bottom`, `rows`, `badges`, `cards`, `parts`, `header`, `tabs` and `elements`) cannot. A
[text line](#text-lines) takes a template as an item of its own: `{ template: "{{ ... }}" }`.

### Actions

`tap_action`, `hold_action` and `double_tap_action` take Home Assistant's own actions (`toggle`,
`more-info`, `navigate`, `url`, `perform-action`, `assist`, `none`), and these of ours:

- `{ action: popup }` opens a [pop-up](components.md#pop-up).
- `{ action: run }` runs a scene, script, automation or button. Where `toggle` stops a script that is
  running, `run` never does: it starts again as the script's own mode says. `entity:` runs another.
- `perform-action` with a `filter` in its `target` acts on every entity that
  [fits it](filters.md#what-a-filter-asks) at the moment of the press, and does nothing where none
  does. This one turns off the kitchen's lights but for one:

```yaml
tap_action:
  action: perform-action
  perform_action: light.turn_off
  target: { filter: { domain: light, area: kitchen, exclude: light.hood } }
```

An action's `confirmation: { text: … }` can say what it is about: `{names}` stands for the names of what
the action acts on, `{count}` for how many they are. With this one, the press above asks
"Turn off Kitchen table, Kitchen counter?":

```yaml
confirmation: { text: "Turn off {names}?" }
```

Any other action is handed to Home Assistant as its
own cards hand theirs, so `fire-dom-event` (used by browser_mod and similar) passes on too. A slider or menu that already uses a press
makes the action that press would start an error, so nothing is silently ignored.

An action that arms or disarms an alarm panel asks for its code first when the panel wants one, as
Home Assistant's own cards do: not when the action's `data` gives a `code`, nor when the entity's
settings in Home Assistant have a default one.

A lock's code is asked for only where the button or sub-button says `ask_code: true`: before a press,
or one of its `commands`, locks, unlocks or opens a lock that takes a code. The same two exceptions
hold, and the code is kept nowhere. Without it, a lock that needs a code refuses the press.

The buttons that a lock's `commands` give to unlock it or open the door ask "Unlock Front door?"
first. `confirm_unlock: false` on the button turns that off, and `confirm_unlock: { text: "Is the dog inside?" }` asks in your words. A code that is typed is answer enough.

**Defaults.** An action left out does what Home Assistant's own cards do: a tap and a hold open the
entity's more-info, and a double tap does nothing. A part without an entity does nothing unless an
action is set, a part with a [menu](#menu-options) opens it on a tap, and a
heading does nothing unless set. `{ action: none }` turns one off.

### Text lines

`title`, `subtitle` and `value` are text lines: one item, or a list
of items shown joined by ` · `. `false` shows no line, also where one would come by itself. An item is:

| Item | Shows |
|---|---|
| `name`, `state`, `last_changed`, `last_updated` | that of the component's own entity, as Home Assistant formats it |
| `device` | the name of the device the entity belongs to, or its own where it has none; `{ device: sensor.outside }` for another entity's |
| `{ attribute: brightness }` | an attribute, formatted as Home Assistant shows it, with its unit where it has one (so a `suffix` is not for the unit); `entity:` for another entity's |
| `{ state: sensor.outside }` | another entity's state (`true`: the component's own) |
| `{ name: sensor.outside }` | another entity's name |
| `{ last_changed: true, format: time }` | a time, as `relative`, `time`, `date`, `datetime` or `time_or_date` |
| `{ text: "Hello" }` | fixed text; `italic: true` sets it in italics |
| `{ template: "{{ ... }}" }` | a Home Assistant template, kept up to date |
| `{ count: { domain: light, state: "on" } }` | how many entities fit a [filter](filters.md#counting-what-fits); `many` is what it says after their number, or around it: `"Lights: {count}"`; `one` and `none` are what it says for one and for none, whole, and `none: ""` leaves the item out |
| `{ combine: { domain: sensor, device_class: temperature }, to: mean }` | the `mean` (their average, the default), `min` (the lowest), `max` (the highest) or `sum` of the numbers that fit, with their unit; `attribute:` for that of an attribute, `none` for when there are none |
| `{ area: living_room }`, `{ floor: ground }` | the name of an area or a floor |
| `{ temperature: living_room }` | an area's temperature: that of the sensor chosen in the area's settings in Home Assistant, or else its thermostats', or else the average of its temperature sensors, without diagnostic ones |
| `{ map: { "on": Open, "off": Shut }, default: "?" }` | a word picked by the state |

Items that read a time take `format`, as `last_changed` does, also an `attribute` or a `state` that is
one. A relative time counts on by itself. Every state counts as new when Home Assistant starts, so
`last_changed` and `last_updated` show nothing for what has not changed since: how long it has been so is
not known. Items that read a value also take `prefix` and `suffix`, and any item takes `italic: true`. A missing entity reads "Entity not found"
once, however many items read from it. Each item keeps its own text direction, so a reading such as
"21.5 °C" stays the right way round in a right-to-left language.

```yaml
subtitle: [state, { attribute: current_temperature, suffix: " now" }, { last_changed: true }]
```

### Conditions

Used by `visibility`, `when` and a tangram's conditions. A list means all of them.

| `condition` | Holds while |
|---|---|
| `state` | `entity` (or its `attribute`) is `state` (one or a list), or is not `state_not`. Text, a number or `true`/`false`, compared as text: with an `attribute`, `state: true` matches `true`. Without one, `on` and `off` need no quotes |
| `numeric_state` | `entity` (or its `attribute`) is `above` and/or `below` |
| `count` | the number of entities that fit `filter` is `above` and/or `below`; with neither, at least one. See [filters](filters.md#counting-what-fits) |
| `available` | `entity` (the component's own if left out) is neither unavailable nor missing |
| `user` | the person looking is one of `users` (user ids) |
| `screen` | the `media_query` matches, such as `"(min-width: 768px)"` |
| `width` | the card is wider than `above` and/or narrower than `below` (pixels): its own width, not the screen's, so a half-width card and a full one differ on the same screen. A card in a [group](components.md#group) or a [stack](components.md#stack) goes by its own part of it, and a sub-button by its button |
| `time` | it is `after` and/or `before` a time, on one of `weekdays` |
| `location` | the person of the user looking is in one of `locations` (`home`, `not_home`, a zone's name), in one of the zones in `target`, or `away` |
| `template` | the `template` renders true; it can read the component's entity as `entity`, and, written in a tangram, its inputs as `params` |
| `and`, `or`, `not` | of the `conditions` it holds |

These are checked in the browser. Without `entity`, `state`, `numeric_state` and `available` are
about the component's own entity.

The `visibility` of a card on the dashboard itself (`custom:tangram-card` and the other
`custom:tangram-…` cards and badges) is checked by Home Assistant, which does not know `available`,
`count`, `width` or `template` and would keep the card hidden: there they are an error. Put them on a part
inside the tangram, or on a `type: tangram` inside another, where this library checks them.

An attribute that holds a list reads as its items joined by commas, and an empty or missing one as
nothing, so `state: ""` holds while a list is empty. To test a list some other way, such as its
length, use a template: `{{ state_attr(params.log, 'recent') | length > 3 }}`.

**Home Assistant's conditions.** Any condition in Home Assistant's own format, the one its
automations and its dashboards' Visibility tab use, works too, and Home Assistant checks it
itself: `state` and `numeric_state` with `entity_id` (and `for`, how long it has been so),
`template` with `value_template`, `sun`, `zone`, `device`, `time` with `weekday`, and the
conditions integrations add. A `state` or `numeric_state` among them without `entity_id` is about
the component's own entity. A `value_template` written in a tangram reads its inputs as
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
library's editor stays for a value an input gives, a condition about the component's own entity,
and a template that reads `entity`; the button under each list switches between the two.

### Changing options with `when`

`when` is a list of rules. While the [conditions](#conditions) in `if` hold, the options in `set` replace
the part's own; where several rules hold, the later one wins. It suits a change of several options at
once, or one that depends on more than a state:

```yaml
type: custom:tangram-button
entity: binary_sensor.front_door
name: Front door
when:
  - if: { condition: state, state: "on" }
    set: { icon: mdi:door-open, color: red, tint: true }
  - if: { condition: screen, media_query: "(max-width: 600px)" }
    set: { subtitle: false }
```

`style`, `slider`, `menu`, `stepper` and `commands` are laid over the part's own, key by key; every
other option is replaced whole, a list too. `set: { hidden: true }` hides the part. A rule cannot
change `type`, `visibility`, `grid_options` or `when` itself. In the Studio and the card editors it is
**Changes when**. For one option that follows a state, a map is shorter:

### Values that change with the state

Any single value (a colour, an icon, a number, a choice, a line of text) can be picked by an entity's
state: `{ map: { <state>: <value> }, default: <value>, entity: <id>, attribute: <name> }`. Without
`entity`, it reads the component's own; with `attribute`, that attribute instead of the state.
`unavailable` and `missing` can be keys. In the editor, the button beside an option, shown when the
pointer is on its row, has **Change with the state**: rows of "while the state is X, then Y".

```yaml
icon: { map: { open: mdi:door-open, closed: mdi:door-closed }, default: mdi:door }
color: { map: { heat: deep-orange, cool: blue }, default: disabled, attribute: hvac_action }
```

### Templates

`{ template: "{{ states('sensor.x') }}" }` in place of a value is worked out by Home Assistant and
kept up to date. It reads the component's entity as `entity`, and, written in a tangram, that
tangram's inputs as `params`: `{{ states(params.door ~ '_last_detected') }}`. An `entity` given by a template is allowed too; the component then redraws on every
change in the house, since what it reads cannot be known in advance. In the Studio and the card
editors, the button beside an option has **A template**, edited in Home Assistant's own template
editor, and **One value** to go back.

### Movement

Move something only when it says something. There are three reasons to, each an option of its own, in
**Style** under **Movement** in the Studio and the card editors.

- **When its state changes**: `change_animation`. Start here: a door that opens draws the eye once,
  then the card is still again. `flash` lights the part up in its colour, `bump` makes it a little
  larger for a moment, and `roll` slides its new text in, from below where a number went up and from
  above where it went down. Every new state plays, so for a reading that changes all the time, such as
  a power meter's, leave it out or take `roll`, the quietest.
- **Coming and going**: `appear_animation`, for a part with `visibility` or `hidden`: `fade`, `slide`
  (up from a little below, and back down) or `grow`. The part keeps its place until it has gone.
- **All the time**: `animation`. Put it in a [`when`](#values-that-change-with-the-state), so that it
  says something: a washing machine that runs, an alarm that waits for its code.
  `glow` shines around a card, a badge or a sub-button, inside the edges of a part within a card, and
  around the letters of a text and the
  outline of a shape. `float` lifts the part up and down, `flow` runs a light over it, or a [shape](components.md#shape)'s dashes along it, and
  `spin`, `pulse`, `blink` and `shake` do what they say. An icon has them all but `flow`: `animation`
  on an `icon` part, `icon_animation` on a button, a sub-button, a row or a badge.

<!-- live: { sensor.washer: { state: "running", attributes: { friendly_name: Washing machine, icon: "mdi:washing-machine" } } } -->

```yaml
type: button
entity: sensor.washer
color: blue
change_animation: flash
when:
  - if: { condition: state, state: running }
    set: { animation: flow, icon_animation: shake }
```

What counts as a change:

- the state of the part's `entity`, not its attributes, and not going to or coming from `unavailable`
  or `unknown`;
- for a part without an `entity`, the state of every entity named in it, its conditions included, but
  not of those that a filter or a template finds;
- for `roll`, the text itself, whatever it reads. On a card, a list or a group it is for the names,
  states and lines in it, except in a part with a `change_animation` of its own.

Its colour is the part's `color`, or else that of its entity's state, so a lamp that goes off flashes
grey. Give it a `color` to flash the same each time.

Coming and going plays for what the part's own options hide. On a dashboard card's own `visibility` it
does not, as Home Assistant hides the card itself: use `hidden` in a `when` there. Rows and cards that a
filter adds or takes away come and go at once, and nothing plays as a page opens.

A theme, or a part's `style`, sets how fast things move, and how far and how brightly
([the two variables](theme-variables.md#movement)). Nothing moves for someone whose system asks for
less motion. A pop-up, a nav bar, a section, a tab, a divider and a spacer take none of the three.

### Custom CSS

`css` is the last resort. Look for an option first, then for a [theme variable](theme-variables.md): they
follow the theme, light and dark, and are in the editors by name. If CSS does something for you that a
variable should do, [ask for the variable](https://github.com/tangram-studio/ha-tangram-studio/issues).

In the Studio and the card editors it is the last box in **Style**:

```yaml
type: button
css: |
  letter-spacing: 1px;
  .title { text-transform: uppercase; }
```

A line on its own is about the part itself, and so is `&`, as in `&:hover` or `&::before`. For a card, that
is the card. A piece of the part goes by its name:

| Part | Its pieces |
|---|---|
| `button` | `.title`, `.subtitle`, `.icon`, `.value`, `.arrow`, `.artwork`, `.sub_buttons` |
| `row` | `.title`, `.subtitle`, `.icon`, `.value`, `.bullet`, `.press`, `.field`, `.sub_buttons` |
| `badge` | `.title`, `.subtitle`, `.icon`, `.arrow` |
| `sub_button` | `.title`, `.icon`, `.arrow` |
| `heading` | `.title`, `.icon`, `.line`, `.sub_buttons` |
| `text` | `.title`, `.subtitle` |
| `icon` | `.icon` |
| `slider` | `.fill`, `.value` |

With both, a garage door can show hazard stripes while it is open:

<!-- live: { cover.garage: { state: "open", attributes: { friendly_name: Garage door, device_class: garage, supported_features: 3 } } } -->

```yaml
type: button
entity: cover.garage
css: |
  .title { letter-spacing: 1px; text-transform: uppercase; }
when:
  - if: { condition: state, state: open }
    set:
      css: |
        .title { letter-spacing: 1px; text-transform: uppercase; }
        &::before {
          content: "";
          position: absolute;
          inset: 0 0 auto;
          height: 6px;
          background: repeating-linear-gradient(-45deg, #222 0 10px, #ffc107 10px 20px);
        }
```

Rules can stand in one another (`&:hover { .title { … } }`). `@media`, `@supports`, `@container`,
`@starting-style` and `@keyframes` work; other at-rules do not. What moves stops for someone whose system
asks for less motion.

From 1.0 the names in the table stay the same. What they are drawn with can change with any version, so CSS
cannot reach it: a rule is about the part or one of its pieces. The card says what it cannot use, and the
editor also says which properties your browser does not know.

- The colour of an icon is an option, such as `color`, not CSS.
- A part inside another has `css` of its own: a sub-button's goes on the sub-button.
- Theme variables work in it, as `var(--tangram-title-size)`, and so do inputs, as `${size}`.
- A rule that sets `css` replaces all of it, as with any other option.
- A pop-up, a nav bar, a section, a tab, a divider and a spacer take none, nor does what Home Assistant
  draws in an `ha_card`, beyond the box around it.

### Colours

`color`, `background`, `value_color` and the like take a colour name from Home Assistant's colour
picker (`primary`, `amber`...), which follows the theme, or any CSS colour. Left out,
or empty, an icon's colour follows `state_color`, as on Home Assistant's own cards. On, it is the
colour Home Assistant gives the entity's state: grey while off, a light's own
colour while on ([the light shade](theme-variables.md#icon); `use_light_color: false` draws an on light, and its
sub-buttons', in Home Assistant's amber, or the theme's one colour). Off, it is `--state-icon-color`, as on the entities card's
rows. What Home Assistant draws in its one amber, such as a switch, is blue here
([`--tangram-plain-active-color`](theme-variables.md#card)). It is on for buttons, sub-buttons, badges and icons, and off for a list's rows.

### Sliders, menus, steppers and commands

Several components can carry these, each as a block of options. `{}` takes every default, and
`enabled: false` switches one off that a tangram turned on.

#### Slider options

In `slider`: drag on the component to set a value.

<!-- options: slider block -->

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

On a button or sub-button the slider shows and sets the value of its own entity. `entity` in the
slider's options is another's: a washing machine's button filled by the sensor of its progress.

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
  between two shows it, and stays there until the slider is touched. `show_ticks: true` draws a small
  line where each begins.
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

#### Menu options

In `menu`: a press opens a list to pick from.

<!-- options: menu block -->

#### Stepper options

In a button's `stepper`: minus and plus buttons with the value between.

<!-- options: stepper block -->

#### Command options

In a button's `commands`: a button for each thing the entity can be told to do. Only those the entity
supports are shown, and those that would do nothing are greyed out.

<!-- options: commands block -->

| Entity | Its commands |
|---|---|
| cover | `open`, `stop`, `close`, `open_tilt`, `stop_tilt`, `close_tilt` |
| valve | `open`, `stop`, `close` |
| lock | `lock`, `unlock`, `open` |
| alarm panel | `disarm` while armed; `arm_home`, `arm_away`, `arm_night`, `arm_vacation`, `arm_custom_bypass` while disarmed |
| vacuum | `start`, `pause`, `stop`, `return_to_base`, `clean_spot`, `locate` |
| lawn mower | `start_mowing`, `pause`, `dock` |
| timer | `start`, `pause`, `cancel`, `finish` |
| fan | `oscillate`, `direction` |
| media player | `previous`, `play_pause`, `next`, `stop`, `mute`, `power`, `volume` |

A command that can do nothing now is faded and takes no press: all but `power` while a media player is
off. They stay, so nothing moves when it is turned on. A media player's `volume` opens a panel over the
card with mute, a slider and close; the slider takes the `min`, `max` and `step` of the button's own
`slider`. Their look is on the [theme variables](theme-variables.md) page.
