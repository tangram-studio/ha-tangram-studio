---
editUrl: https://github.com/tangram-studio/ha-tangram-studio/edit/main/docs/bubble-card.md
title: Bubble Card
description: How Tangram Studio compares with Bubble Card, and how to move Bubble Card's cards to Tangram Studio's components.
sidebar:
  order: 3
---

[Bubble Card](https://github.com/Clooos/Bubble-Card) was the starting point for Tangram Studio's
look, and has gone its own way since. To have Bubble Card's look, add the
[Bubble theme](#the-bubble-theme). What is said here about Bubble Card is from
its README, read on 2026-12-09.

## How they compare

|  | Bubble Card | Tangram Studio |
|---|---|---|
| What it is | One card, `custom:bubble-card`, in about a dozen `card_type`s | [Components](/ha-tangram-studio/components/) that fit inside one another (a slider in a sub-button, a list in a pop-up), and [tangrams](/ha-tangram-studio/components/tangrams/) made of them |
| Reuse | Modules: styles and templates applied to cards, many shared in its Module Store | Tangrams with typed inputs and slots, used on any dashboard, and themes |
| Look | Its own, set with `--bubble-*` variables and `styles` (CSS, with JavaScript in `${ }`) | Home Assistant's theme by default; `--tangram-*` [variables](/ha-tangram-studio/theme-variables/), set by a theme for every card, for one card, or by `style` on one part. No CSS or JavaScript in the configuration |
| Logic | Jinja in names, icons and `styles`; JavaScript in `styles` | [`when`](/ha-tangram-studio/components/common/), [values that change with the state](/ha-tangram-studio/components/common/#values-that-change-with-the-state), conditions, and Home Assistant's templates in any value |
| Building and trying | Its card editor | An editor for every card, and the [Studio](/ha-tangram-studio/studio/), with variants in made-up states |
| Home Assistant versions | From 2023.9 | From 2026.10: see [Updating and removing](/ha-tangram-studio/updating/#when-home-assistant-updates) |
| Age | Years, with a large community | New, at 0.x |

**Where Bubble Card is the better fit:** card types Tangram Studio has no counterpart for (its
calendar), its pop-up styles, the modules others have shared, support for older Home Assistant
releases, and the maturity of a widely used card.

## The Bubble theme

This theme draws Tangram Studio's cards as Bubble Card does: grey pill cards, its blue accent for
everything that is on, solid backgrounds, and its sizes. It is measured against Bubble Card 3.4.3. It
does not come with Tangram Studio, so add it once:

<script type="module" src="/ha-tangram-studio/live/live.js"></script>

<div class="examples">
<section>
<h4>Bubble</h4>
<tangram-live component="{&quot;type&quot;:&quot;section&quot;,&quot;cards&quot;:[{&quot;type&quot;:&quot;tangram&quot;,&quot;tangram&quot;:&quot;light&quot;,&quot;params&quot;:{&quot;entity&quot;:&quot;light.demo_lamp&quot;,&quot;name&quot;:&quot;Lamp&quot;},&quot;grid_options&quot;:{&quot;columns&quot;:12}},{&quot;type&quot;:&quot;tangram&quot;,&quot;tangram&quot;:&quot;cover&quot;,&quot;params&quot;:{&quot;entity&quot;:&quot;cover.demo_blind&quot;,&quot;name&quot;:&quot;Blind&quot;},&quot;grid_options&quot;:{&quot;columns&quot;:12}},{&quot;type&quot;:&quot;tangram&quot;,&quot;tangram&quot;:&quot;lock&quot;,&quot;params&quot;:{&quot;entity&quot;:&quot;lock.demo_door&quot;,&quot;name&quot;:&quot;Front door&quot;},&quot;grid_options&quot;:{&quot;columns&quot;:12}},{&quot;type&quot;:&quot;tangram&quot;,&quot;tangram&quot;:&quot;climate&quot;,&quot;params&quot;:{&quot;entity&quot;:&quot;climate.demo_thermostat&quot;,&quot;name&quot;:&quot;Thermostat&quot;},&quot;grid_options&quot;:{&quot;columns&quot;:12}}]}" states="{&quot;light.demo_lamp&quot;:{&quot;state&quot;:&quot;on&quot;,&quot;attributes&quot;:{&quot;brightness&quot;:230,&quot;color_mode&quot;:&quot;color_temp&quot;,&quot;color_temp_kelvin&quot;:2700,&quot;min_color_temp_kelvin&quot;:2000,&quot;max_color_temp_kelvin&quot;:6500,&quot;rgb_color&quot;:[255,167,87],&quot;supported_color_modes&quot;:[&quot;color_temp&quot;]}},&quot;cover.demo_blind&quot;:{&quot;state&quot;:&quot;open&quot;,&quot;attributes&quot;:{&quot;current_position&quot;:50,&quot;supported_features&quot;:15,&quot;device_class&quot;:&quot;blind&quot;}},&quot;lock.demo_door&quot;:{&quot;state&quot;:&quot;locked&quot;,&quot;attributes&quot;:{&quot;supported_features&quot;:1}},&quot;climate.demo_thermostat&quot;:{&quot;state&quot;:&quot;heat&quot;,&quot;attributes&quot;:{&quot;hvac_modes&quot;:[&quot;off&quot;,&quot;heat&quot;,&quot;cool&quot;],&quot;hvac_action&quot;:&quot;heating&quot;,&quot;current_temperature&quot;:19.5,&quot;temperature&quot;:21,&quot;min_temp&quot;:7,&quot;max_temp&quot;:30,&quot;target_temp_step&quot;:0.5,&quot;supported_features&quot;:385}}}" look="{&quot;values&quot;:{&quot;background&quot;:&quot;var(--secondary-background-color)&quot;,&quot;border-width&quot;:&quot;0px&quot;,&quot;border-radius&quot;:&quot;28px&quot;,&quot;picture-radius&quot;:&quot;28px&quot;,&quot;tabs-radius&quot;:&quot;28px&quot;,&quot;padding&quot;:&quot;8px&quot;,&quot;tint-opacity&quot;:&quot;100%&quot;,&quot;sub-tint-opacity&quot;:&quot;100%&quot;,&quot;badge-tint-opacity&quot;:&quot;100%&quot;,&quot;light-tint-opacity&quot;:&quot;70%&quot;,&quot;accent-color&quot;:&quot;color-mix(in srgb, rgb(0 145 255) 70%, var(--primary-background-color))&quot;,&quot;active-color&quot;:&quot;var(--tangram-accent-color)&quot;,&quot;surface-color&quot;:&quot;var(--card-background-color)&quot;,&quot;icon-background&quot;:&quot;var(--card-background-color)&quot;,&quot;icon-tint-opacity&quot;:&quot;0%&quot;,&quot;title-size&quot;:&quot;13px&quot;,&quot;title-weight&quot;:&quot;600&quot;,&quot;subtitle-size&quot;:&quot;12px&quot;,&quot;subtitle-color&quot;:&quot;color-mix(in srgb, var(--primary-text-color) 70%, transparent)&quot;,&quot;value-size&quot;:&quot;12px&quot;,&quot;line-color&quot;:&quot;var(--ha-card-background-color, var(--card-background-color, var(--secondary-background-color)))&quot;,&quot;line-opacity&quot;:&quot;60%&quot;,&quot;sub-background&quot;:&quot;var(--card-background-color)&quot;,&quot;sub-icon-size&quot;:&quot;20px&quot;,&quot;sub-text-size&quot;:&quot;12px&quot;,&quot;sub-tinted-color&quot;:&quot;var(--primary-text-color)&quot;,&quot;badge-tinted-icon-color&quot;:&quot;var(--primary-text-color)&quot;,&quot;sub-icon-color&quot;:&quot;var(--primary-text-color)&quot;,&quot;main-command-background&quot;:&quot;var(--tangram-accent-color)&quot;,&quot;volume-color&quot;:&quot;var(--tangram-accent-color)&quot;,&quot;icon-off-color&quot;:&quot;var(--primary-text-color)&quot;,&quot;icon-off-opacity&quot;:&quot;60%&quot;,&quot;plain-icon-color&quot;:&quot;var(--primary-text-color)&quot;,&quot;icon-color&quot;:&quot;var(--primary-text-color)&quot;,&quot;slider-opacity&quot;:&quot;100%&quot;,&quot;light-slider-opacity&quot;:&quot;70%&quot;,&quot;slider-tint-opacity&quot;:&quot;0%&quot;,&quot;focus-color&quot;:&quot;var(--primary-text-color)&quot;},&quot;modes&quot;:{&quot;light&quot;:{&quot;plain-light-color&quot;:&quot;rgb(180 180 168)&quot;,&quot;plain-light-fill-color&quot;:&quot;rgb(209 209 195)&quot;},&quot;dark&quot;:{&quot;plain-light-color&quot;:&quot;rgb(225 225 210)&quot;,&quot;plain-light-fill-color&quot;:&quot;rgb(189 189 176)&quot;,&quot;slider-colors-opacity&quot;:&quot;90%&quot;}}}" bare tangrams="/ha-tangram-studio/live/tangrams.json"></tangram-live>
</section>
</div>

<div><tangram-add yaml="lVbLbus4DN3nK4hbFGkB23DS27T1rjOLmc2s5v4AbdG2EFkyJDlp5usHlPJ03DZ3YbShaT7OOaR0B79aAmXMGkwNfwxlqQj-RCvgKfuZPSVQGwu_UDcWO_jXD0KaDP4hdIMlAUbD36YjeHdOOo_awzJfrrLFMpv5ljoqoAwRZxr5Rww_E-QqK3svjS7OU85dKCSDvyztoJdKQYVWuASkd1CqgQCrirQPRdGG7M63UjfgW_QgHRidAGoBzigpwHn0BCVW68aaQQuXzTaoBnLFDM7MBWzQPqSpo8pogXaXnt6llVHGPrK_sYJsupXCtwXk_cfJZlHIwRWwfA3WXlZ-sDQ2eyzdlSsKIXVTwN5Fap-aHivpdwUs8vx-BuCGMp18UaJoaPrVHbyDkk3rQeqAndlq4FYGmwC6C5qFxa0D6bMZxG9GIV_2ES95ijwUR2IS9gOzIQu-Jeixobk7AzkBZ0AycUqZrQtOnRHEWWOsCHURyrRpJz8epAZnmzIB25QPOSx-PsPy-fmRMyV7znoru0nGHkNcLzd0iBs_8FHJ6XnOx4CyrbEaObP4JsUgK6PTawV97X8Ja0DVS68odfI_KmDxtNcAm7bETBTwY5XnP6IILnyXwfdo_Ry6S5g8fRx6jih6i9r1aEl7rjOMx2WOMfGOerToOR1zWEVr1Bagh1V-H5WkR2C2OI1P8hV4yfezGagO6Y7Yro6D8xscsXvgKba_zA8QR9TGwAc6SVz2OIHzfhrDsEL8hmGqB6XAeUu64X3CY8TJeV4ZVg5wHFhjeXKEdNj3hNaB1N4Et1oqlV2sAhKxiZvKGjHLeA3ecxWV0Q7Q0kQ9sG3R02HQw47NzuH73cz7BYTQkZAIvcId2bmD3mzJcv7LA2Yel1mc3wS08ccdlE00xeHCkdDj4CieDuy_MWroeE9pUnMXgExiw_6w3D5ptEPJTXYdajGhr88WTEx42zK6g3cNpL30u9PRVtcJIChTrUmEP-CNGW_zuSuu9VOjIJEd1pCp61s4OvqOpuoC4IIr4k21h5CVnWcvDPMOjG8prIRFhF2boH8YtGA7OCUF2ezQb5D_VvrWDJHSeHzHJorJwRj3zrF6xfzcrsR3cKSdsXPH8OqhK4P6DFcYp2EeRzMBTTK0ZDRoY5mR4raabq0mInJ1msdTefwynst768TZchcudpavR6YOda5pV5rA2tVIhbuV5OuX89wfRsthv9SmGtz3HZyuHUG1lnpjvWPiP0OHBbRF20FjaRdeh1lrURBL_kxHIW424ztDuL-F3_zPgfKI0r5GvjEsXnMIz-r18cqPOzt3XuZvwM_i7ZmdBdr1l8GXy2cIzyL_Pvji9Q3C87KKznvWgos78faW38_-Bw"></tangram-add></div>

<details>
<summary>Its YAML</summary>

```yaml
# The look of Bubble Card 3.4.3, for Tangram Studio. Measured on Home Assistant 2026.12.
theme: bubble
name: Bubble
description: Bubble Card's look. Grey pill cards, its blue accent for everything that is on, and solid state backgrounds.
values:
  background: var(--secondary-background-color)
  border-width: 0px
  border-radius: 28px
  picture-radius: 28px
  tabs-radius: 28px
  padding: 8px
  tint-opacity: 100%
  sub-tint-opacity: 100%
  badge-tint-opacity: 100%
  # A light in its own colour, as Bubble Card draws it.
  light-tint-opacity: 70%
  # Bubble Card's accent: its blue, 70% over the page's background, so it follows the mode.
  accent-color: color-mix(in srgb, rgb(0 145 255) 70%, var(--primary-background-color))
  active-color: var(--tangram-accent-color)
  surface-color: var(--card-background-color)
  icon-background: var(--card-background-color)
  icon-tint-opacity: 0%
  title-size: 13px
  title-weight: "600"
  subtitle-size: 12px
  subtitle-color: color-mix(in srgb, var(--primary-text-color) 70%, transparent)
  value-size: 12px
  # Bubble Card's separator: the card's colour at 60%.
  line-color: var(--ha-card-background-color, var(--card-background-color, var(--secondary-background-color)))
  line-opacity: 60%
  sub-background: var(--card-background-color)
  sub-icon-size: 20px
  sub-text-size: 12px
  sub-tinted-color: var(--primary-text-color)
  # A badge tinted at full strength: its icon in the text colour, or it disappears into the fill.
  badge-tinted-icon-color: var(--primary-text-color)
  # Bubble Card's sub-button icons are in the text colour whatever the state.
  sub-icon-color: var(--primary-text-color)
  # Bubble Card draws a media player's power in Home Assistant's own accent, not its blue.
  # Bubble Card's play and pause, and its volume panel's fill, are its accent whatever the state.
  main-command-background: var(--tangram-accent-color)
  volume-color: var(--tangram-accent-color)
  # An entity that is off, a locked lock too, as Bubble Card's: the text colour, faded.
  icon-off-color: var(--primary-text-color)
  icon-off-opacity: 60%
  # Bubble Card: a light's fill at 0.7, any other at 1, and no tint under a slider.
  # An icon without its state colour: in the text colour, as Bubble Card's.
  plain-icon-color: var(--primary-text-color)
  # A sensor's, a number's or a button's icon, neither on nor off: the text colour, as Bubble Card's.
  icon-color: var(--primary-text-color)
  slider-opacity: 100%
  light-slider-opacity: 70%
  slider-tint-opacity: 0%
  # The ring of the keyboard: Home Assistant's blue is lost on a blue fill.
  focus-color: var(--primary-text-color)
# A light that reports no colour, as Bubble Card's: a warm grey, as the shades of any other light.
modes:
  light:
    plain-light-color: rgb(180 180 168)
    plain-light-fill-color: rgb(209 209 195)
  dark:
    plain-light-color: rgb(225 225 210)
    plain-light-fill-color: rgb(189 189 176)
    slider-colors-opacity: 90%
```

</details>

1. Press **Add to my Studio**. It opens the Studio's **Import** page in your Home Assistant, with the
   theme filled in. Or copy the YAML above, press **Import** on the
   [Themes page](/ha-tangram-studio/studio/themes/), and paste it.
2. Press **Import it**. The theme is saved, and opens on the Themes page.
3. Press **Switch to Bubble** to use it for every tangram card. For some cards only, leave the
   global theme and put `theme: bubble` on each.

It is then a theme of your own: change any of its values, or delete it, on the Themes page. A new release of
Tangram Studio does not change it. Without the Studio, save the YAML as
`config/tangram/themes/bubble.yaml` and call the action `tangram_studio.reload`.

Its text over a colour is as faint as Bubble Card's: in dark mode the second line of a light that is
on, or of a media player with a picture behind it, is under 2:1. The [High contrast](/ha-tangram-studio/theming/#high-contrast)
add-on on top, or a button's [`contrast`](/ha-tangram-studio/components/button/), changes that.

## Using them together

You need not choose. A Bubble Card goes inside a tangram whole, with every option it has, in
[`ha_card`](/ha-tangram-studio/components/other-cards/). The tangram adds what Bubble Card has no
option for: inputs with a picker each, a list that makes a sub-button for each of its items, and
a place where each use adds cards of its own.

This room is one Bubble Card. Its slider dims all the lights, the list makes the row of lamps under
it, and the temperature is there only in a room that has a sensor.

![A living room as one Bubble Card with a sub-button for each of three lamps and the temperature, and a media player under it](/ha-tangram-studio/together/bubble-card.png)

<!-- together: { light.living_room: { state: "on", attributes: { friendly_name: Living room, brightness: 150, color_mode: brightness, supported_color_modes: [brightness] } }, light.sofa: { state: "on", attributes: { friendly_name: Sofa, brightness: 150, color_mode: brightness, supported_color_modes: [brightness] } }, light.shelf: { state: "off", attributes: { friendly_name: Shelf, supported_color_modes: [brightness] } }, light.window: { state: "on", attributes: { friendly_name: Window, brightness: 90, color_mode: brightness, supported_color_modes: [brightness] } }, sensor.living_room_temperature: { state: "21.5", attributes: { friendly_name: Temperature, unit_of_measurement: °C, device_class: temperature } }, media_player.living_room: { state: playing, attributes: { friendly_name: Speaker, volume_level: 0.4, media_title: Clair de lune, media_artist: Debussy, supported_features: 21437 } } } -->

```yaml
# config/tangram/bubble_room.yaml, or pasted into the Studio's Import
tangram: bubble_room
description: A room as one Bubble Card, with a sub-button for each of its lamps.
params:
  name: { type: string, required: true }
  icon: { type: icon, default: mdi:sofa }
  lights: { type: entity, domain: light, required: true, description: "The light group its slider dims" }
  temperature: { type: entity, domain: sensor }
  lamps:
    type: list
    of:
      light: { type: entity, domain: light, required: true }
      icon: { type: icon, default: mdi:lightbulb }
slots:
  more: { accepts: card, description: "Cards under it" }
render:
  type: group
  cards:
    - type: ha_card
      grid_options: { columns: full, rows: auto }
      card:
        type: custom:bubble-card
        card_type: button
        button_type: slider
        card_layout: large
        rows: 2
        entity: { $param: lights }
        name: { $param: name }
        icon: { $param: icon }
        sub_button:
          main:
            - $if: temperature
              render: { entity: { $param: temperature }, show_state: true, show_icon: false }
          bottom:
            - $each: lamps
              as: lamp
              render:
                entity: { $item: lamp.light }
                icon: { $item: lamp.icon }
                show_name: true
                fill_width: true
                tap_action: { action: toggle }
    - { $slot: more }
```

```yaml
# Each room is then a list of what is in it
type: custom:tangram-card
tangram: bubble_room
params:
  name: Living room
  lights: light.living_room
  temperature: sensor.living_room_temperature
  lamps:
    - { light: light.sofa, icon: mdi:floor-lamp }
    - { light: light.shelf, icon: mdi:led-strip-variant }
    - { light: light.window }
slots:
  more:
    - { type: tangram, tangram: media, theme: bubble, params: { entity: media_player.living_room } }
```

In the card editor, each room is a form: a picker for each entity, a row for each lamp, and a list for
the cards under it.

![Home Assistant's card editor open on that card: fields for the name and icon, pickers for the lights and the temperature, a row for each lamp, and the finished card beside them](/ha-tangram-studio/together/bubble-card-editor.png)

- **The Bubble Card stays a Bubble Card**: its `styles` and modules work as before, and
  its own look is set as it always was. `theme: bubble`, the [Bubble theme](#the-bubble-theme) once added, makes
  the player under it match.
- **One change reaches every room.** Give the lamps a slider each (`sub_button_type: slider`) in the
  tangram, and every room has them.

## Moving cards over

Start with the [standard tangrams](/ha-tangram-studio/examples/): each is a card for one kind of
entity, much like a Bubble Card type, and needs only the entity. Where a card needs more, write it
with the components below, and once two cards share a shape, make the shape a tangram.

For the look, add the [Bubble theme](#the-bubble-theme).

### Card types

| Bubble Card `card_type` | Tangram Studio |
|---|---|
| `button`, `button_type: switch` | [`custom:tangram-button`](/ha-tangram-studio/components/button/) with `tap_action: { action: toggle }`, or the `switch` or `light` tangram |
| `button`, `button_type: slider` | A button with a [`slider`](/ha-tangram-studio/components/common/#slider-options), or the tangrams `light`, `cover`, `fan`, `number` |
| `button`, `button_type: state` | A button; its tap opens more-info unless set. The `sensor` tangram for sensors |
| `button`, `button_type: name` | A button without an entity, or a [heading](/ha-tangram-studio/components/heading/) |
| `pop-up` | [`custom:tangram-popup`](/ha-tangram-studio/components/pop-up/); for a room, the ready-made [`room_card`](/ha-tangram-studio/examples/room_card/), which opens everything in it |
| `horizontal-buttons-stack` | [`custom:tangram-nav-bar`](/ha-tangram-studio/components/nav-bar/) |
| `separator` | A [heading](/ha-tangram-studio/components/heading/) with `line: true`, an `icon`, and `sub_buttons` if you like |
| `cover` | The `cover` tangram, or a button with `commands: { buttons: [open, stop, close] }` |
| `media-player` | The `media` tangram (with `artwork: true` for `cover_background`), or `media_artwork` |
| `climate` | The `climate` tangram, or a button with a `stepper` and a `menu` of `hvac_modes` |
| `select` | The `select` tangram, or a button with a `menu` |
| `sub-buttons` | A horizontal [stack](/ha-tangram-studio/components/stack/) of sub-buttons, or a [badges](/ha-tangram-studio/components/badges/) card |
| `empty-column` | No counterpart: give the card beside it `grid_options: { columns: 6 }`, or keep Bubble Card's in [`ha_card`](/ha-tangram-studio/components/other-cards/). Between the parts of a [stack](/ha-tangram-studio/components/stack/), a [spacer](/ha-tangram-studio/components/spacer/) |
| `calendar` | No counterpart: keep Bubble Card's in [`ha_card`](/ha-tangram-studio/components/other-cards/) |

### Different unless set

What the same card does differently here when nothing is said:

- **A template** is written `{ template: "{{ … }}" }`, in [most options](/ha-tangram-studio/components/common/#templates). Bubble Card takes one as a
  plain text; here that is an error, which says so.
- **A tap** on a button opens more-info. Bubble Card's `switch` button, the default, toggles: here
  that is `tap_action: { action: toggle }`, which the standard tangrams `switch` and `light` have.
- **`tap_action`, `hold_action` and `double_tap_action` at the top of a Bubble Card button are its
  icon's**, and `button_action` is the button's. Here they are the button's, and the icon's are
  `icon_tap_action`, `icon_hold_action` and `icon_double_tap_action`. Copied over as they are, they
  move from the icon to the whole card.
- **Text that does not fit** ends in "...". Bubble Card slides it: `overflow: scroll`.
- **A button is coloured while its light or switch is on** unless `tint: false`, as strongly as the
  theme says. In Tile, the default, that is not at all: Tile colours the circle behind the icon. In
  Pill, and in the Bubble theme, it fills the card, or for one card set `style: { tint_opacity: 30 }`.

### A button's options

| Bubble Card | Tangram Studio |
|---|---|
| `entity`, `name`, `icon`, `show_icon` | The same names |
| `state_content: [state, brightness, last-changed]` | `subtitle: [state, { attribute: brightness }, last_changed]`, a [text line](/ha-tangram-studio/components/common/#text-lines) |
| `scrolling_effect` | `overflow: scroll` |
| `button_action: { tap_action, double_tap_action, hold_action }` | `tap_action`, `double_tap_action`, `hold_action` on the button itself |
| `tap_action`, `double_tap_action`, `hold_action` at the top | `icon_tap_action`, `icon_double_tap_action`, `icon_hold_action` |
| `card_layout: large-2-rows` | `sub_rows: 2` |
| `card_layout: normal`, `large` | No counterpart, and none needed: a button is as high as Bubble Card's `large`. Shorter, set `style: { min_height: 50 }` |
| `use_accent_color` | `light_color: false` on one card, or `--tangram-active-color` in a theme for every card |
| `sub_button` (or its `main` section) | `sub_buttons` |
| `sub_button`'s `bottom` section | `bottom` |
| A sub-button's `sub_button_type: slider` or `select` | The sub-button's `slider` or `menu` |
| `select_attribute: hvac_modes` | `menu: { list: hvac_modes }` |
| `show_background: false`, `fill_width: true`, `width` | `background: transparent`, `width: fill`, `width` on a sub-button |
| A sub-button coloured while its entity is on | `tint: true` on the sub-button: off unless set |

### A slider's options

On Tangram Studio they sit in the button's `slider` block.

| Bubble Card | `slider:` |
|---|---|
| `min_value`, `max_value`, `step` | `min`, `max`, `step` |
| `light_slider_type: brightness`, `hue`, `saturation`, `white_temp` | `control: brightness`, `hue`, `saturation`, `color_temp` |
| `hue_force_saturation` | `saturation` |
| `relative_slide`, `slider_live_update`, `read_only_slider` | `relative`, `live`, `read_only` |
| `invert_slider_value` | `invert` |
| `slider_fill_orientation` | `direction` |
| `slider_value_position` | `value_position`, with `show_value` |
| `light_transition_time` (milliseconds) | `transition` (seconds) |
| `tap_to_slide` | `activation`: `tap`, `hold` or `swipe` |

### A pop-up's options

| Bubble Card | `custom:tangram-popup` |
|---|---|
| `hash: '#kitchen'` | `hash: kitchen`, opened the same way, by going to `#kitchen` |
| The header's button options | `header`: a [button](/ha-tangram-studio/components/button/), or any parts side by side |
| `cards` | `cards` |
| `trigger` (`trigger_entity`, `trigger_state`), `trigger_close` | `trigger`, a list of [conditions](/ha-tangram-studio/components/common/#conditions); `trigger_close` |
| `auto_close` (milliseconds) | `close_after` (seconds) |
| `close_on_click`, `close_by_clicking_outside` | `close_inside`, `close_outside` |
| `open_action`, `close_action`, `show_header`, `show_close_button` | `open_action`, `close_action`, `show_header`, `show_close` |
| `bg_color` | `--tangram-popup-background` |
| `width_desktop` | `--tangram-popup-width` |
| `hide_backdrop` | `--tangram-popup-backdrop-color: transparent` |

### A nav bar's options

| Bubble Card `horizontal-buttons-stack` | `custom:tangram-nav-bar` |
|---|---|
| `1_link`, `1_name`, `1_icon`, `1_entity` | One [badge](/ha-tangram-studio/components/badge/) in `badges`: `tap_action` (`navigate`, or `popup`), `title`, `icon`, `entity` |
| `auto_order` with `1_pir_sensor` | `sort: last_changed`, by each badge's own entity |
| `highlight_current_view` | `highlight: current`, the default |

### Variables

| Bubble Card | Tangram Studio |
|---|---|
| `--bubble-border-radius` | `--tangram-border-radius` |
| `--bubble-main-background-color` | `--tangram-background` |
| `--bubble-accent-color` | `--tangram-active-color` |
| `--bubble-icon-background-color`, `--bubble-icon-border-radius` | `--tangram-icon-background`, `--tangram-icon-radius` |
| `--bubble-sub-button-background-color`, `--bubble-sub-button-border-radius` | `--tangram-sub-background`, `--tangram-sub-radius` |

`styles` has no counterpart: what it is used for, colouring by state, greying out, tinting one
sub-button, is done with a `color` that [changes with the state](/ha-tangram-studio/components/common/#values-that-change-with-the-state),
`when`, `disabled`, `tint` and `style`.

### An example

```yaml
# Before
type: custom:bubble-card
card_type: button
button_type: slider
entity: light.kitchen
name: Kitchen
state_content: [state, last-changed]
min_value: 1
step: 5
sub_button:
  - entity: light.kitchen
    icon: mdi:thermometer
    sub_button_type: slider
    light_slider_type: white_temp
```

```yaml
# After
type: custom:tangram-button
entity: light.kitchen
name: Kitchen
subtitle: [state, last_changed]
slider: { min: 1, step: 5 }
theme: bubble # once added, as above
sub_buttons:
  - entity: light.kitchen
    icon: mdi:thermometer
    slider: { control: color_temp }
```
