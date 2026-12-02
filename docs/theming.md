# Theming

Every colour and size the components draw can be changed with a `--tangram-*` CSS variable. Set one
in a Home Assistant theme to change every card, or in a button's `style` block to change one card.
A `style` option sets the variable of the same name, with `_` for `-`: `title_size: 16` sets
`--tangram-title-size: 16px`. Sizes in `style` are in pixels and opacities in percent.

Left unset, each falls back to Home Assistant's own theme variable where there is one, so cards
follow the theme as they are.

```yaml
# In a theme
my_theme:
  tangram-border-radius: 20px
  tangram-sub-button-background: "rgba(0, 0, 0, 0.12)"
  tangram-title-color: var(--primary-color)
```

The tables list each variable, what it changes and its default. "Style" marks the ones a `style`
block also takes.

## Card

| Variable | Changes | Default | Style |
|---|---|---|---|
| `--tangram-background` | Card background | `--ha-card-background`, then `--card-background-color` | yes |
| `--tangram-border-color` | Card border colour | `--ha-card-border-color`, then `--divider-color` | yes |
| `--tangram-border-width` | Card border width | `--ha-card-border-width`, then 1px | yes |
| `--tangram-border-radius` | Card corners, and the slider's | `--ha-card-border-radius`, then 12px | yes |
| `--tangram-padding` | Space inside a button or row | 8px | yes |
| `--tangram-min-height` | Lowest height of a button | 56px | |
| `--tangram-gap` | Space between a button's lines (main line, sub-buttons below, card features) | 8px | |
| `--tangram-content-gap` | Space between the icon, text and controls on a button's main line | 10px | |
| `--tangram-tint-opacity` | Strength of the colour behind a tinted button, sub-button or badge | 30% | yes |
| `--tangram-error-text-color` | Text of an error message on a part | the theme's error colour, 70% towards the text colour (4.5:1 on cards) | |
| `--tangram-off-opacity` | How far an unavailable or disabled part fades | 50% | |
| `--tangram-surface-color` | Faint fill behind controls (sub-buttons, plus and minus, icon circle, hover) | the text colour at 7% | |

## Icon

| Variable | Changes | Default | Style |
|---|---|---|---|
| `--tangram-icon-size` | Icon size on a button | 24px | yes |
| `--tangram-icon-radius` | Corners of the circle behind the icon | 50% | yes |
| `--tangram-icon-background` | Circle behind the icon | `--tangram-surface-color` | yes |
| `--tangram-icon-badge-size` | Height of the small badge on an icon's corner | 16px | |

## Text

| Variable | Changes | Default | Style |
|---|---|---|---|
| `--tangram-title-size` | Title (name) size, on buttons and rows | 14px | yes |
| `--tangram-title-color` | Title colour | the text colour | |
| `--tangram-subtitle-size` | Subtitle (state) size, on buttons and rows | 12px | yes |
| `--tangram-subtitle-color` | Subtitle colour | `--secondary-text-color` | |
| `--tangram-value-size` | A slider's or stepper's value beside the text | 13px | |

## Sub-buttons, plus and minus

| Variable | Changes | Default | Style |
|---|---|---|---|
| `--tangram-sub-button-height` | Height of a sub-button, and size of the plus and minus buttons. A stacked sub-button is 16px taller | 36px | |
| `--tangram-sub-button-radius` | Their corners | 18px | yes |
| `--tangram-sub-button-background` | Their fill | `--tangram-surface-color` | |
| `--tangram-sub-button-color` | Their text and icon colour | the text colour | |
| `--tangram-sub-button-icon-size` | Their icon size | 18px | |
| `--tangram-sub-button-text-size` | Their text size | 13px | |

A sub-button's own `width` and `height` options win over these.

## Slider

| Variable | Changes | Default | Style |
|---|---|---|---|
| `--tangram-slider-color` | Fill colour | the entity's colour | yes |
| `--tangram-slider-opacity` | Fill strength | 35% | yes |
| `--tangram-slider-handle-color` | The handle | `--primary-text-color` | |
| `--tangram-value-background` | Behind the value shown over the slider | `--card-background-color` | |

## Menu

| Variable | Changes | Default | Style |
|---|---|---|---|
| `--tangram-menu-background` | The open list | `--card-background-color` | |
| `--tangram-menu-border-color` | Its border | `--divider-color` | |
| `--tangram-menu-radius` | Its corners | 14px | |
| `--tangram-menu-selected-color` | Behind the chosen entry | `--primary-color` at 18% | |

## Rows and badges

| Variable | Changes | Default | Style |
|---|---|---|---|
| `--tangram-row-height` | Lowest height of a row | 44px | |
| `--tangram-badge-height` | Height of a badge | `--ha-badge-size`, then 36px | |
| `--tangram-badge-radius` | Its corners | `--ha-badge-border-radius`, then 18px | |
| `--tangram-badge-background` | Its fill | `--ha-card-background`, then `--card-background-color` | |
| `--tangram-badge-border-color` | Its border | `--divider-color` | |

## Pop-ups

A pop-up is drawn at the end of the page, not inside the card it is in, so variables set only on
that card (by its `style` or by card-mod) do not reach it. Set them in the theme instead.

| Variable | Changes | Default | Style |
|---|---|---|---|
| `--tangram-popup-background` | Behind the pop-up's cards | `--card-background-color` | |

## Footer

The footer's bar is drawn at the end of the page too, so the same holds for it.

| Variable | Changes | Default | Style |
|---|---|---|---|
| `--tangram-footer-background` | Behind the footer's badges | `--card-background-color` | |
| `--tangram-footer-shadow` | The shadow under the bar | `0 2px 12px` at 20% black | |

## Card features

Home Assistant's own card features (`features` on a button) are drawn by Home Assistant and take its
variables, such as `--ha-card-feature-gap`. Their colour is the button's `color`, or the entity's.
