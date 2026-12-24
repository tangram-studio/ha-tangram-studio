---
title: Bubble Card
description: How Tangram Studio compares with Bubble Card, and how to move Bubble Card's cards to Tangram Studio's components.
sidebar:
  order: 3
---

[Bubble Card](https://github.com/Clooos/Bubble-Card) was the starting point for Tangram Studio's
look: the shipped `bubble` [theme](/ha-tangram-studio/theming/#themes) draws its components as
Bubble Card does, measured against Bubble Card 3.4.3. What is said here about Bubble Card is from
its README, read on 2026-12-09.

## How they compare

|  | Bubble Card | Tangram Studio |
|---|---|---|
| What it is | One card, `custom:bubble-card`, in about a dozen `card_type`s | [Components](/ha-tangram-studio/components/) that fit inside one another (a slider in a sub-button, a list in a pop-up), and [tangrams](/ha-tangram-studio/components/tangrams/) made of them |
| Reuse | Modules: styles and templates applied to cards, many shared in its Module Store | Tangrams with typed parameters and slots, used on any dashboard, and themes |
| Look | Its own, set with `--bubble-*` variables and `styles` (CSS, with JavaScript in `${ }`) | Home Assistant's theme by default; `--tangram-*` [variables](/ha-tangram-studio/theming/), set by a theme for every card, for one card, or by `style` on one part. No CSS or JavaScript in the configuration |
| Logic | Jinja in names, icons and `styles`; JavaScript in `styles` | [`when`](/ha-tangram-studio/components/common/), [values that change with the state](/ha-tangram-studio/components/common/#values-that-change-with-the-state), conditions, and Home Assistant's templates in any value |
| Building and trying | Its card editor | An editor for every card, and the [Studio](/ha-tangram-studio/studio/), with variants in made-up states |
| Home Assistant versions | From 2023.9 | From 2026.10: see [Updating and removing](/ha-tangram-studio/updating/#when-home-assistant-updates) |
| Age | Years, with a large community | New, at 0.x |

**Where Bubble Card is the better fit:** card types Tangram Studio has no counterpart for (its
calendar), its pop-up styles, the modules others have shared, support for older Home Assistant
releases, and the maturity of a widely used card.

## Moving cards over

Start with the [standard tangrams](/ha-tangram-studio/examples/): each is a card for one kind of
entity, much like a Bubble Card type, and needs only the entity. Where a card needs more, write it
with the components below, and once two cards share a shape, make the shape a tangram.

For the look, put `theme: bubble` on a card, or choose **Bubble** as the global theme in the
Studio's Themes page, for every card.

### Card types

| Bubble Card `card_type` | Tangram Studio |
|---|---|
| `button`, `button_type: switch` | [`custom:tangram-button`](/ha-tangram-studio/components/button/) with `tap_action: { action: toggle }` and `tint: true`, or the `switch` or `light` tangram |
| `button`, `button_type: slider` | A button with a [`slider`](/ha-tangram-studio/components/common/#slider-options), or the tangrams `light`, `cover`, `fan`, `number` |
| `button`, `button_type: state` | A button; its tap opens more-info unless set. The `sensor` tangram for sensors |
| `button`, `button_type: name` | A button without an entity, or a [heading](/ha-tangram-studio/components/heading/) |
| `pop-up` | [`custom:tangram-popup`](/ha-tangram-studio/components/pop-up/) |
| `horizontal-buttons-stack` | [`custom:tangram-nav-bar`](/ha-tangram-studio/components/nav-bar/) |
| `separator` | A [button](/ha-tangram-studio/components/button/) with `line: true`, a `name` and an `icon`, and sub-buttons if you like; or a [heading](/ha-tangram-studio/components/heading/), without the line |
| `cover` | The `cover` tangram, or a button with `commands: { buttons: [open, stop, close] }` |
| `media-player` | The `media` tangram (with `artwork: true` for `cover_background`), or `media_artwork` |
| `climate` | The `climate` tangram, or a button with a `stepper` and a `menu` of `hvac_modes` |
| `select` | The `select` tangram, or a button with a `menu` |
| `sub-buttons` | A horizontal [stack](/ha-tangram-studio/components/stack/) of sub-buttons, or a [badges](/ha-tangram-studio/components/badges/) card |
| `empty-column` | No counterpart: give the card beside it `grid_options: { columns: 6 }`, or keep Bubble Card's in [`ha_card`](/ha-tangram-studio/components/other-cards/). Between the parts of a [stack](/ha-tangram-studio/components/stack/), a [spacer](/ha-tangram-studio/components/spacer/) |
| `calendar` | No counterpart: keep Bubble Card's in [`ha_card`](/ha-tangram-studio/components/other-cards/) |

### Different unless set

What the same card does differently here when nothing is said:

- **A tap** on a button opens more-info. Bubble Card's `switch` button, the default, toggles: here
  that is `tap_action: { action: toggle }`, which the standard tangrams `switch` and `light` have.
- **`tap_action`, `hold_action` and `double_tap_action` at the top of a Bubble Card button are its
  icon's**, and `button_action` is the button's. Here they are the button's, and the icon's are
  `icon_tap_action`, `icon_hold_action` and `icon_double_tap_action`. Copied over as they are, they
  move from the icon to the whole card.
- **Text that does not fit** ends in "...". Bubble Card slides it: `scroll_text: true`.
- **`tint: true` colours the card as strongly as the theme says**, which in Tile, the default, is not
  at all: Tile colours the circle behind the icon. In Bubble and Pill it fills the card, or for
  one card set `style: { tint_opacity: 30 }`.

### A button's options

| Bubble Card | Tangram Studio |
|---|---|
| `entity`, `name`, `icon`, `show_icon` | The same names |
| `state_content: [state, brightness, last-changed]` | `subtitle: [state, { attribute: brightness }, last_changed]`, a [text line](/ha-tangram-studio/components/common/#text-lines) |
| `scrolling_effect` | `scroll_text` |
| `button_action: { tap_action, double_tap_action, hold_action }` | `tap_action`, `double_tap_action`, `hold_action` on the button itself |
| `tap_action`, `double_tap_action`, `hold_action` at the top | `icon_tap_action`, `icon_double_tap_action`, `icon_hold_action` |
| `card_layout: large-2-rows` | `sub_rows: 2` |
| `card_layout: normal`, `large` | No counterpart, and none needed: a button is as high as Bubble Card's `large`. Shorter, set `style: { min_height: 50 }` |
| `use_accent_color` | `light_color: false` on one card, or `--tangram-active-color` in a theme for every card |
| `sub_button` (or its `main` section) | `sub_buttons` |
| `sub_button`'s `bottom` section | `bottom` |
| A sub-button's `sub_button_type: slider` or `select` | The sub-button's `slider` or `menu` |
| `select_attribute: hvac_modes` | `menu: { list: hvac_modes }` |
| `show_background`, `fill_width`, `width` | The same names on a sub-button |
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
theme: bubble
sub_buttons:
  - entity: light.kitchen
    icon: mdi:thermometer
    slider: { control: color_temp }
```
