# Theming

Out of the box, cards follow your Home Assistant theme. To change how they look:

- **For every card,** choose a [theme of this library's](#themes) in the Studio's **Themes** page, or
  make one there.
- **For one card,** give it a `style`: `style: { border_radius: 20 }`.
- **With the rest of Home Assistant,** set the same variables in a Home Assistant theme.

All three set the same things: every colour and size the components draw is a `--tangram-*` CSS
variable, [listed below](#card), with Home Assistant's own as its default where there is one. In a
Home Assistant theme they are written without the dashes in front:

```yaml
my_theme:
  tangram-border-radius: 20px
  tangram-sub-background: color-mix(in srgb, var(--primary-text-color) 12%, transparent)
  tangram-title-color: var(--primary-color)
```

A `style` key is the variable's name without `--tangram-`, with `_` for `-`: `title_size: 16` sets
`--tangram-title-size: 16px`, for that part and everything inside it. A number is in pixels, an
opacity's in percent, and a weight's or a factor's as it is; text is taken as written, a colour
picker's name (`primary`) as its colour.

## Themes

A tangram theme is a named set of values for these variables, with light and dark ones if wanted,
and nothing else. There are two kinds: a **look** is the whole look of a card, and an **add-on**
changes a few things on top of any look. A card has one look, and as many add-ons as you like.

### Looks

Six ship with Tangram Studio:

| Look | Id | What it looks like |
|---|---|---|
| Tile | `tile` | Home Assistant's tile look: plain cards, with the entity's colour in the circle behind its icon. What has no colour of its own, as a switch, is blue rather than Home Assistant's amber, which is left to lights. The default: every card has it until another is chosen |
| Soft | `soft` | Cards in the page's own colour, raised out of it by light and shadow, with no lines |
| Pill | `pill` | Grey pill cards with round icons and buttons, filled with each entity's own colour while it is on, and blue for what has none and for sub-buttons. Strong colours in dark mode, with white text of at least 3:1; add `high_contrast` for more |
| Glass | `glass` | See-through cards that blur what is behind them, for a dashboard with a background picture; on a plain page they are only paler. Its text is as easy to read as the picture allows: with a busy one, look at it in light and dark, or add `high_contrast`, which puts plain white or black behind each card. A heading has no card: it stands on the picture itself. Many cards of it can be slow on a weak tablet |
| Midnight | `midnight` | Plain cards drawn with thin lines, the colour of what is on only in its icon's circle and its slider. Pure black in dark mode, for OLED screens |
| Dusk | `dusk` | Deep blue cards in dark mode and pale blue ones in light mode, with clear colours for what is on. With the Glow add-on on top it looks like neon |

<!-- live: looks -->

Bubble Card's look is one more, to [add yourself](bubble-card.md#the-bubble-theme).

### Add-ons

Four ship with Tangram Studio. Put one on a single card, as `theme: [pill, small_corners]`, or apply it to
every card in the Studio. Here they are on top of Tile:

| Add-on | Id | What it changes |
|---|---|---|
| Glow | `glow` | A card whose light or device is on has a line and a soft glow around it, in its own colour. The rest of the look stays, its own shadow too |
| High contrast | `high_contrast` | Black or white text, a little larger, borders on every card and button, weaker fills and nothing faded. Text reaches 7:1 in light and dark, over Glass too |
| Paper | `paper` | Ink on paper: black lines on white, or white on black in dark mode, with no colour and no shadow, for an e-ink screen or a calm wall. What is on has a filled icon. Pictures and a light's colour slider are grey too. It keeps the look's corners and sizes |
| Small corners | `small_corners` | Slightly rounded corners on cards, icons, sub-buttons, menus, badges, pictures, tabs and input boxes, in place of round ones |

<!-- live: add-ons -->

### How they combine

A theme is one of two kinds:

- **A look** is the whole look of a card. It starts afresh: whatever theme was there before is
  cleared, and what the look leaves out goes back to its default. So `theme: tile` is Tile
  everywhere, also when every other card is in Midnight. Tile, Soft, Pill, Glass, Midnight and Dusk are looks, and
  so is every theme that does not say otherwise.
- **An add-on** has `add_on: true`. It changes only what it lists, on top of the theme the card
  already has. `small_corners` gives a Pill card small corners, and a Glass one too;
  `high_contrast` makes either easier to read.

A card takes one theme, or a list. The first is at the bottom, and each goes on top of those before
it:

```yaml
type: custom:tangram-card
tangram: light
theme: [pill, small_corners]
params: { entity: light.kitchen }
```

What a card looks like while **Midnight** is the current look:

| The card says | It is drawn as |
|---|---|
| nothing | Midnight |
| `theme: pill` | Pill, with nothing left of Midnight |
| `theme: small_corners` | Midnight with small corners |
| `theme: [pill, small_corners]` | Pill with small corners |
| `theme: [small_corners, pill]` | Pill: a look clears what is before it, so put it first |

The same holds at every step inwards. In a section with `theme: pill`, a card with
`theme: small_corners` is Pill with small corners, and one with `theme: midnight` is Midnight. Where a
tangram has a theme of its own, the `theme` given where it is used goes on top of that one: an
add-on keeps the tangram's look, a look replaces it. A `when` rule's `set: { theme: ... }` replaces
the part's `theme` instead, so it names the whole list.

In the editors, **Theme** is the look, and the add-ons that are on are under it, with **Add** for another. In the Studio's
**Themes** page, changes to a look are saved as one, or as a look of its own; the **⋮** menu on its tile
makes the one the other later. In an add-on, the value `initial` takes a variable back to its
default.

An add-on can be applied to every card, beside the current look. It then stays on
top of every look: the global one, whichever that is, and a card's own. With High contrast
applied, a card with `theme: pill` is Pill with High contrast. An add-on the card names itself
goes on top of it.

It can also be for some people only, such as High contrast for someone who reads better with it: the
menu beside **Applied**, on the **Themes** page, has everyone who can log in. They then have it on every
tangram card, on every device where they are logged in as themselves. A look is always everyone's.

### Making your own

**Start with an add-on.** It holds only what you want different, so it stays when you change looks, and
the look under it still gets better with each release. A look of your own is for when you want to
design all of it. Make either in the Studio's **Themes** page
([step by step](https://tangram-studio.github.io/ha-tangram-studio/change-the-look/)), or as a file in `config/tangram/themes/`, read
like a tangram file (no tags such as `!include`, at most 256 KB):

```yaml
theme: sea                  # its id: lower-case letters, digits and _
name: Sea
add_on: true                # without this line it is a look
values:                     # the variable without --tangram-, for both modes
  slider-color: "#2a7ad5"
  border-radius: 20px
modes:                      # only in light, or only in dark
  dark:
    slider-color: "#3d8fe8"
```

Two more to start from. The first is another add-on: one colour for everything that
is on, lights too. A thermostat keeps its heating and cooling colours, and a `color` given to a part
still wins:

```yaml
theme: one_colour
add_on: true
values:
  active-color: "#2a7ad5"
  light-color: var(--tangram-active-color)
modes:
  dark:
    active-color: "#3d8fe8"
```

The second is a look in black, white and grey, for an e-ink screen or a dashboard without colour. What
is on has a solid icon in place of a coloured one. Only what a thermostat is doing keeps its colour,
and what is given a `color`:

```yaml
theme: mono
values:
  border-width: 1px
  box-shadow: none
  active-color: var(--primary-text-color)
  light-color: var(--tangram-active-color)
  accent-color: var(--primary-text-color)
  icon-color: var(--primary-text-color)
  icon-tint-opacity: 0%
  icon-on-tint-opacity: 100%
  icon-on-color: var(--card-background-color)
  sub-background: transparent
  sub-border-width: 1px
  sub-icon-color: var(--primary-text-color)
  slider-opacity: 12%
  slider-tint-opacity: 0%
  main-command-background: var(--primary-text-color)
  main-command-color: var(--card-background-color)
  menu-selected-color: color-mix(in srgb, var(--primary-text-color) 10%, transparent)
  progress-color: var(--primary-text-color)
```

### Which wins

From weakest to strongest:

1. each variable's default, from Home Assistant's own theme;
2. the **global** tangram theme, chosen in the Studio's Themes page, for every tangram card: a look,
   and the add-ons applied to every card;
3. a **Home Assistant theme** that sets `--tangram-*` variables: the user's own, or a view's
   `theme:`;
4. a part's **`theme:`**, on a section, a card, a part inside one, or a tangram used anywhere. It
   reaches everything inside the part, and a `theme:` further in goes over it. A look here clears
   steps 2 and 3, the `--tangram-*` variables of a Home Assistant theme included, but not the
   add-ons applied to every card; an add-on keeps them;
5. **`style`** on the part: it beats the part's own `theme:`. Further in, a `style`, an add-on that
   sets the same variable, or any look wins over it. A tangram's use lays its `style` over the
   tangram's own, key by key.

A card's `theme:` names a tangram theme. If there is none of that name but Home Assistant has a
theme of it, that one is applied to the card, as Home Assistant's own cards apply `theme:`. It sets
only its own variables, as an add-on does, and can be in a list too.

```yaml
type: custom:tangram-card
tangram: light
theme: pill
params: { entity: light.kitchen }
```

**A theme or a `style`?** A theme is kept once and named, for many cards to share. A
`style` is one change on one part, written where it is used, with no theme to make: the variables
without `--tangram-`, `_` for `-`. Both can be on the same part; the `style` wins.

```yaml
type: custom:tangram-card
tangram: light
theme: pill
style: { title_color: amber, border_radius: 20 }   # this card only, over its theme
params: { entity: light.kitchen }
```

A `style` used on many cards is an add-on waiting to be made: give it a name in the Themes page, so
the next change is made once.

**One dashboard styled apart from the rest:** give its views a Home Assistant theme with `theme:`
on each view, and set the `--tangram-*` variables in that theme. That is step 3 above, so it beats
the global tangram theme.

## Colours in light and dark mode

A colour written out as a value, such as `rgb(75, 177, 254)` or `#4bb1fe`, is the same in both
modes, so it is only right in the mode it was picked in. In a card's or tangram's options (`color`,
`background`, `tint_color`, a `when`'s `set`, maps) it also wins over every theme. Give colours as
variables instead:

- Home Assistant's own, such as `var(--primary-color)` or `var(--state-light-active-color)`.
- A colour used in several places, such as an accent, defined once in the theme and referred to
  with `var(--my-accent)`.
- A mix with the page's background, which follows the mode:
  `color-mix(in srgb, rgb(0 145 255) 70%, var(--primary-background-color))`.

The tables list each variable, what it changes and its default. A `style` block takes every one.

## Card

| Variable | Changes | Default |
|---|---|---|
| `--tangram-background` | Card background | `--ha-card-background`, then `--card-background-color` |
| `--tangram-border-color` | Card border colour | `--ha-card-border-color`, then `--divider-color` |
| `--tangram-border-width` | Card border width | `--ha-card-border-width`, then 1px |
| `--tangram-border-radius` | Card corners, and the slider's | `--ha-card-border-radius`, then 12px |
| `--tangram-box-shadow` | Card shadow | `--ha-card-box-shadow`, then none |
| `--tangram-on-shadow` | Shadow of a card while what it shows is on: a button, a slider, or a stack in which one of them is, but for those with conditions of their own. `currentcolor` in it is the colour of what is on, so `0 0 14px currentcolor` glows in it | `--tangram-box-shadow` |
| `--tangram-backdrop-filter` | What a see-through card does to what is behind it, such as `blur(20px)`: the card, a pop-up, an open menu and a bar. Shows only where their background lets it through. A part with `background: transparent` and `border_width: 0` has none, and no shadow. Many blurred cards can be slow on a weak tablet | `--ha-card-backdrop-filter`, then none; none on a pop-up, a menu and a bar |
| `--tangram-filter` | What a whole card is drawn through, its pictures and every colour in it, such as `grayscale(1)` for no colour at all: the card, a badge, an open menu and a pop-up's header. In the `style` of a part of a stack, that part | none |
| `--tangram-padding` | Space inside a button or row, one length for every side. A `style` block's `padding` also takes up to four, as `"16 16 13"` | 8px |
| `--tangram-min-height` | Lowest height of a button | 56px |
| `--tangram-gap` | Space between a button's lines (main line, sub-buttons below, card features) | 8px |
| `--tangram-content-gap` | Space between the icon, text and controls on a button's main line | 10px |
| `--tangram-tint-opacity` | Strength of the colour behind a tinted button (`tint: true`). 0% draws none: the default look shows the colour in the icon's circle; `style: { tint_opacity: 30 }` colours one card | 0% |
| `--tangram-light-tint-opacity` | The same behind a button tinted in its light's own colour | `--tangram-tint-opacity` |
| `--tangram-tint-color` | The colour behind a tinted button, sub-button or badge, for every entity | the part's colour, else the entity's |
| `--tangram-artwork-blur` | How far `artwork` blurs the picture, as Bubble Card's cover background | 50px |
| `--tangram-artwork-opacity` | How strong that picture is | 50% |
| `--tangram-accent-color` | The theme's accent, for the theme's other colours to refer to (`var(--tangram-accent-color)`), as the [Bubble theme](bubble-card.md#the-bubble-theme) does; no part reads it itself | `--accent-color` |
| `--tangram-active-color` | One colour for every entity that is on, as Bubble Card's accent, in place of Home Assistant's colour for its state. A number's slider takes it too. Not a light with a colour of its own, nor climate, which shows what it is doing, nor a forecast's weather | Home Assistant's colour for the state |
| `--tangram-plain-active-color` | An entity that is on and has no colour of its own in Home Assistant, which draws it amber as a light: a switch, a helper, an automation, a script, a motion or a door sensor; and a number's slider. Not a light, and not what is coloured by its kind or state, such as a fan, a blind, a lock or a smoke alarm. Home Assistant gives most of these one general variable, `--state-active-color` or `--state-switch-active-color`, which is its amber unless a Home Assistant theme says otherwise, so it is not read here: a Home Assistant theme that gives them a colour sets this variable too. One for a single state, such as `--state-switch-on-color`, is used. A sub-button's fill has the darker of the two blues in both modes, for the white on it | `#2673cc`, in dark mode `#3d8fe8` |
| `--tangram-error-text-color` | Text of an error message on a part | the theme's error colour, 70% towards the text colour (4.5:1 on cards) |
| `--tangram-off-opacity` | How far what is unavailable or disabled fades: the icon and the controls of an unavailable part, whose words stay readable, and all of a disabled one | 50% |
| `--tangram-surface-color` | Faint fill behind controls (sub-buttons, plus and minus, icon circle, hover) | the text colour at 7% |
| `--tangram-focus-color` | The ring around what the keyboard is on. A selected tab and an open menu's choices have their own | `--primary-color` |

## Icon

| Variable | Changes | Default |
|---|---|---|
| `--tangram-icon-size` | Icon size on a button; the circle behind it is 18px wider, 42px by default as Bubble Card's | 24px |
| `--tangram-icon-radius` | Corners of the circle behind the icon, and of the one behind a menu's arrow | 50% |
| `--tangram-icon-background` | Circle behind the icon: a colour or a gradient. The icon's own colour goes over it, by `--tangram-icon-tint-opacity` | `--tangram-surface-color` |
| `--tangram-icon-tint-opacity` | How much of the icon's own colour is in that circle, unless the entity is off | 20% |
| `--tangram-icon-badge-size` | Height of the small badge on an icon's corner | 16px |
| `--tangram-tinted-icon-color` | The icon's colour while its button is tinted | the icon's own colour |
| `--tangram-plain-icon-color` | A button's icon with `state_color: false`; a list's rows keep Home Assistant's, as its entities card | `--state-icon-color` |
| `--tangram-icon-color` | The icon of an entity that is neither on nor off (a sensor, a number, a button, a scene), unless a `color` is given. Not on list rows, which keep Home Assistant's icon colour | `--state-icon-color`, as Home Assistant's |
| `--tangram-icon-on-color` | A button's icon while its entity is on, such as one that stands out from a filled circle. `--tangram-tinted-icon-color` goes over it on a tinted button | the icon's own colour |
| `--tangram-icon-on-tint-opacity` | How much of the icon's own colour is in the circle while its entity is on: 100% fills it | `--tangram-icon-tint-opacity` |
| `--tangram-icon-off-color` | The icon of an entity that is off, unavailable or missing, unless a `color` is given, as Bubble Card's. Not on list rows, which keep Home Assistant's icon colour | the text colour; a locked lock's is Home Assistant's green |
| `--tangram-icon-off-opacity` | How far that icon fades, with a `color` given too; as `style.icon_off_opacity` in %, 100 for no fade | 0.6; a locked lock does not fade |
| `--tangram-light-color` | Every light that is on, in place of its own colour: `var(--tangram-active-color)` draws lights as any entity | the light's own |
| `--tangram-plain-light-color` | A light that is on and reports no colour, such as one that only dims, as icon and tint | Home Assistant's amber; `--tangram-active-color` where a theme sets it |
| `--tangram-plain-light-fill-color` | The same light's slider and a button's tint | `--tangram-plain-light-color` |
| `--tangram-sub-active-color` | One colour for every sub-button that is on, in place of its own: its icon and, tinted, its fill. Not a light, nor a thermostat, which keeps the colour of what it does | `--tangram-active-color` |
| `--tangram-sub-light-color` | A light that is on, for sub-buttons only | `--tangram-light-color` |
| `--tangram-light-icon-factor` | A light's colour, as icon: its `rgb_color` times this | 0.8, in dark mode 1 |

A light that is on is drawn in its own colour, shaded as Bubble Card shades it: each channel of its
`rgb_color` times `--tangram-light-icon-factor`, rounded, for the icon and the
sub-buttons; that times `--tangram-light-fill-factor`, rounded, for a slider's fill and a button's tint. A light within
40 of white on every channel uses `rgb(225, 225, 210)` instead. Set both factors to 1 to draw the
colour as the light reports it. A light that reports no colour is drawn in Home Assistant's amber, or in the
theme's `--tangram-active-color` (`--tangram-plain-light-color` changes it). A part's `light_color: false` draws its light so too, over these variables; `true` keeps the light's own colour.

## Text

As in HTML, a **heading** is a title at a level from 1 to 6 (`--tangram-heading-*`): a
[heading](components.md#heading), or a button with `heading_level`. A **header** is a card's top
part (`--tangram-header-*`): a heading drawn as a card's title, with `heading_style: card`.

| Variable | Changes | Default |
|---|---|---|
| `--tangram-title-size` | Title (name) size, on buttons and rows | 14px |
| `--tangram-title-color` | Title colour. Over a colour, the second line and the percentage follow it | the text colour |
| `--tangram-title-weight` | Title weight, a number from 100 to 900 | 500 on buttons, 400 on rows |
| `--tangram-subtitle-size` | Subtitle (state) size, on buttons and rows | 12px |
| `--tangram-subtitle-weight` | Subtitle weight, on buttons and rows | 400 |
| `--tangram-subtitle-color` | Subtitle colour, also of a forecast's days and lows, a badge's second line and the tabs not picked | `--secondary-text-color`; over a button's tint or its slider's fill, the text colour at 92% |
| `--tangram-title-style` | Title (and a row's title) in italics: `normal` or `italic` | normal |
| `--tangram-subtitle-style` | Subtitle (and a row's second line) in italics | normal |
| `--tangram-value-size` | A slider's value beside the text | 13px |
| `--tangram-text-min-width` | The least room a button's or a heading's text keeps beside its sub-buttons; with less, they all move to the row below (unless `sub_position: side`) | 72px |
| `--tangram-line-color` | The line after a button's or heading's text (`line: true`) | `--tangram-divider-color` |
| `--tangram-line-width` | Its thickness | 6px |
| `--tangram-line-opacity` | Its opacity | 100% |
| `--tangram-header-size` | The title of a [heading](components.md#heading) drawn as a card's header (`heading_style: card`) | 24px |
| `--tangram-header-weight` | Its weight | 400 |
| `--tangram-header-padding` | Space around a [heading](components.md#heading) drawn as a card's header (`heading_style: card`), in px as CSS `padding` takes it | `20px 16px 8.2px`: the title 20px from the card's top and 16px in, and with a list's 8px under it, its first row 16.2px below, as Home Assistant's cards |
| `--tangram-heading-title-color` | A [heading](components.md#heading)'s text, as a title | `--primary-text-color` |
| `--tangram-heading-title-size` | Its size, and the title of a button that is a heading (`heading_level`) | 16px, as Home Assistant's heading card; the title size on a button |
| `--tangram-heading-title-weight` | Its weight, and that button's | 400; the title weight on a button |
| `--tangram-heading-subtitle-color` | A heading's text, as a subtitle | `--secondary-text-color` |
| `--tangram-heading-subtitle-size` | Its size | 14px |
| `--tangram-heading-subtitle-weight` | Its weight | 500 |

## Sub-buttons, plus and minus

| Variable | Changes | Default |
|---|---|---|
| `--tangram-sub-height` | Height of a sub-button, and size of the plus and minus buttons. A stacked sub-button is 16px taller | 36px |
| `--tangram-sub-radius` | Their corners | 18px |
| `--tangram-sub-background` | Their fill | `--tangram-surface-color` |
| `--tangram-sub-border-width` | A border around them, in `--tangram-border-color` | 0 |
| `--tangram-sub-tint-opacity` | Strength of the colour behind a tinted sub-button; below 100% what is behind it shows through | 100% |
| `--tangram-sub-color` | Their text and icon colour | the text colour |
| `--tangram-sub-icon-size` | Their icon size, without text beside it | 20px |
| `--tangram-sub-text-size` | Their text size, and that of the number between plus and minus | 12px |
| `--tangram-sub-brightness-factor` | How bright a tinted sub-button's fill is, from 0 (black) to 1 (white), where its text and icon turn from white to near black. Amber, cyan and green are over the default; blue, red and teal are under it. At 0.46, whichever reads better | 0.55 |
| `--tangram-sub-tinted-color` | A tinted sub-button's text and icon colour, whatever its fill | white; near black on a bright fill (`--tangram-sub-brightness-factor`) |
| `--tangram-sub-tinted-icon-color` | Its icon's, apart from its text's and from the button's (`--tangram-tinted-icon-color`) | `--tangram-sub-tinted-color` |
| `--tangram-sub-icon-color` | Their icons' colour, in place of the state's colour, unless the entity is off or unavailable (sensors and menus too), as Bubble Card draws them in the text colour. A sub-button's own `color` still wins | the state's colour |
| `--tangram-sub-gap` | Space between sub-buttons, and from the last to the card's menu arrow | 8px |
| `--tangram-sub-divider-height` | Height of a [divider](components.md#divider) between sub-buttons; its colour and thickness are the [stack's](#stacks) | 24px |
| `--tangram-sub-divider-spacing` | Space on each side of it, added to the space between sub-buttons | 0 |
| `--tangram-sub-icon-off-opacity` | How far a sub-button's icon fades when off; Bubble Card fades only the card's own | 1 |
| `--tangram-sub-text-icon-size` | A sub-button's icon beside its text, as Bubble Card's | 16px |
| `--tangram-arrow-size` | A menu's arrow, `mdi:chevron-down` | 24px |
| `--tangram-arrow-background` | The circle behind a button's menu arrow; a sub-button's arrow has none, as on Bubble Card | `--tangram-icon-background` |
| `--tangram-main-command-background` | The main command button, a media player's play and pause: round, 42px, filled, as on Bubble Card | `--tangram-tint-color`, then `--primary-color` |
| `--tangram-main-command-color` | Its icon | the text colour, as Bubble Card paints it |
| `--tangram-media-command-background` | A media player's other command buttons, drawn with a 20px icon in the text colour, as on Bubble Card | `transparent` |
| `--tangram-media-power-on-color` | A media player's power icon while it is not off | the text colour, as Bubble Card paints it |
| `--tangram-volume-background` | The slider in a media player's volume panel (the `volume` command) | `--card-background-color` |
| `--tangram-volume-color` | Its fill, whatever the player's state | the slider's colour (`--tangram-slider-color`, then the entity's) |
| `--tangram-volume-radius` | Its corners | 28px |

A sub-button's own `width` and `height` options win over these.

A tinted sub-button whose colour comes within 15 of its card's fill (its slider's, else its tint),
added over red, green and blue, is drawn 8% lighter, or 8% darker when the text is light, so it
stands apart from the card, as on Bubble Card.

## Slider

| Variable | Changes | Default |
|---|---|---|
| `--tangram-slider-color` | Fill colour | the entity's colour |
| `--tangram-slider-opacity` | Fill strength | 20% |
| `--tangram-light-slider-opacity` | A light's fill strength | `--tangram-slider-opacity` |
| `--tangram-slider-colors-opacity` | The colours of a `hue`, `saturation` or `color_temp` slider, and of a slider's [stops](common.md#slider-stops). Behind a card's text they are at `--tangram-slider-opacity` instead, but never under 35%, or 60% for stops | 100%, in dark mode 80% |
| `--tangram-slider-tint-opacity` | A tinted button's tint under its slider, whose fill already shows the state | `--tangram-tint-opacity` |
| `--tangram-number-slider-color` | The fill of a number's slider, which has no colour of its own | `--tangram-active-color`; without it, `--tangram-plain-active-color` |
| `--tangram-slider-handle-color` | The handle, and the line at the end of the fill | `--primary-text-color` |
| `--tangram-slider-edge-width` | A line where the fill ends, for a fill too faint to show its end, as `high_contrast` has | 0px |
| `--tangram-value-background` | Behind the value shown over the slider | `--card-background-color` |
| `--tangram-light-fill-factor` | A light's fill and tint: its icon colour times this, see [Icon](#icon) | 1.16, in dark mode 0.84 |

## Menu

| Variable | Changes | Default |
|---|---|---|
| `--tangram-menu-background` | The open list, and the box that asks for an alarm's code | `--card-background-color` |
| `--tangram-menu-border-color` | Its border | `--divider-color` |
| `--tangram-menu-radius` | Its corners | 14px |
| `--tangram-menu-selected-color` | Behind the chosen entry | `--primary-color` at 18% |

## Rows and badges

| Variable | Changes | Default |
|---|---|---|
| `--tangram-row-height` | Lowest height of a row, padding included; taller when its text needs it | 40px, as Home Assistant's entities card |
| `--tangram-row-gap` | Space between a list's rows | 8px, as Home Assistant's entities card |
| `--tangram-row-line-height` | A row's lines of text; `22.4px` with a 14px second line draws template-entity-row's 45px two-line rows | `normal`, as Home Assistant's rows |
| `--tangram-row-subtitle-size` | A row's subtitle | `--tangram-subtitle-size`, then 12px |
| `--tangram-row-icon-width` | The space a row's icon is centred in | 40px, as Home Assistant's entities card |
| `--tangram-row-icon-gap` | Space between that space and the row's text | 16px, as Home Assistant's entities card |
| `--tangram-bullet-size` | A row's bullet: the disc's width (`bullet: true`), a character's size, or an icon's | a 4px disc, as Home Assistant's markdown list; a character the title's size; an icon 16px |
| `--tangram-bullet-indent` | Where a bulleted row's text starts, the bullet in the space before it; wrapped lines start there too | 40px, as Home Assistant's markdown list |
| `--tangram-bullet-gap` | Space between the bullet and the text | 11px, as Home Assistant's markdown list |
| `--tangram-bullet-color` | A row's bullet colour, unless the row gives `bullet_color` | the text colour |
| `--tangram-press-radius` | The Press button's corners in a row | 9999px (a pill, as Home Assistant's) |
| `--tangram-press-color` | Its text | `--ha-color-on-primary-normal`, then `--primary-color` |
| `--tangram-input-background` | A row's box for typing a value | `--tangram-surface-color` |
| `--tangram-input-border-color` | Its border | `--divider-color` |
| `--tangram-input-radius` | Its corners | 10px |
| `--tangram-badge-height` | Height of a badge | `--ha-badge-size`, then 36px |
| `--tangram-badge-radius` | Its corners | `--ha-badge-border-radius`, then 18px |
| `--tangram-badge-background` | Its fill | `--ha-card-background`, then `--card-background-color` |
| `--tangram-badge-border-color` | Its border | `--divider-color` |
| `--tangram-badge-tint-opacity` | Strength of the colour behind a tinted badge | 20% |
| `--tangram-badge-tinted-icon-color` | A tinted badge's icon colour, so it stays visible on a strong tint | the icon's own colour |

## Stacks

| Variable | Changes | Default |
|---|---|---|
| `--tangram-divider-color` | A divider's line | `--divider-color`, as the line over the footer of Home Assistant's entities card |
| `--tangram-divider-width` | Its thickness | 1px |
| `--tangram-divider-spacing` | Space on each side of it, added to what the parts beside it leave | 8px |

## Pictures

| Variable | Changes | Default |
|---|---|---|
| `--tangram-picture-radius` | A picture card's corners, in place of the card radius | Home Assistant's card radius (`--ha-card-border-radius`, 12px), as its camera and picture cards |
| `--tangram-picture-border-width` | A picture card's border, in place of the card border | Home Assistant's (`--ha-card-border-width`, 1px) |
| `--tangram-picture-background` | Behind the icon of a player without artwork | `var(--secondary-background-color)` |
| `--tangram-picture-overlay` | Behind the button along a picture's bottom | a gradient to 70% black |
| `--tangram-picture-text-color` | That button's text and icons | white |
| `--tangram-progress-height` | A media player's progress bar | 4px |
| `--tangram-progress-color` | Its filled part | `--primary-color` |
| `--tangram-progress-background` | The rest of it | 30% white |

## Pop-ups

A pop-up is drawn at the end of the page, not inside the card it is in. Its own `style` and `theme`
reach it, but variables set only on a card around it (by its `style` or by card-mod) do not.

| Variable | Changes | Default |
|---|---|---|
| `--tangram-popup-background` | Behind the pop-up's cards | `--card-background-color` |
| `--tangram-popup-width` | Its width, never more than the screen's. On a phone it is always as wide as the screen | 640px |
| `--tangram-popup-radius` | Its corners | `--ha-dialog-border-radius`, then 24px |
| `--tangram-popup-backdrop-color` | Over the page behind it | black at 45% |

## Nav bar

The nav bar is drawn at the end of the page too, so the same holds for it. A `badges` card with
`bar` is drawn in its place, with the same two variables.

| Variable | Changes | Default |
|---|---|---|
| `--tangram-nav-bar-background` | Behind the nav bar's badges, and a `badges` card's `bar` | `--card-background-color` |
| `--tangram-nav-bar-shadow` | The shadow under the bar | `0 2px 12px` at 20% black |

## Tabs

| Variable | Changes | Default |
|---|---|---|
| `--tangram-tabs-background` | Behind a tabs card's bar, at 20% | `--disabled-color`, as Home Assistant's segmented control |
| `--tangram-tabs-selected-color` | The tab picked: its fill, or its underline and name; a tab's `color` wins. The name on the fill is white, or dark on a light colour | `--tangram-active-color`, then `--primary-color` |
| `--tangram-tabs-height` | The bar | 42px, Home Assistant's card feature height (`--feature-height`); 48px with `bar: underline` |
| `--tangram-tabs-radius` | The bar's corners, and the tab picked | 12px, Home Assistant's card feature radius (`--feature-border-radius`) |
| `--tangram-tabs-border-width` | A line around the bar, in `--tangram-border-color`; not with `bar: underline`, which has its own | 0px |

## Card features

Home Assistant's own card features (`features` on a button) are drawn by Home Assistant and take its
variables, such as `--ha-card-feature-gap`. Their colour is the button's `color`, or the entity's.
