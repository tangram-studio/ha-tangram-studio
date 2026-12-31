# How themes work

Out of the box, cards follow your Home Assistant theme. To change how they look:

- **For every card,** choose a [theme of this library's](#themes) in the Studio's **Themes** page, or
  make one there.
- **For one card,** give it a `style`: `style: { border_radius: 20 }`.
- **With the rest of Home Assistant,** set the same variables in a Home Assistant theme.

All three set the same things: every colour and size the components draw is a `--tangram-*` CSS
variable, [listed on a page of their own](theme-variables.md), with Home Assistant's own as its default where there is one. In a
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

Six ship with Tangram Studio, [drawn live beside each other](https://tangram-studio.github.io/ha-tangram-studio/themes/#six-looks):

| Look | Id | What it looks like |
|---|---|---|
| Tile | `tile` | Home Assistant's tile look: plain cards, with the entity's colour in the circle behind its icon. What has no colour of its own, as a switch, is blue rather than Home Assistant's amber, which is left to lights. The default: every card has it until another is chosen |
| Soft | `soft` | Cards in the page's own colour, raised out of it by light and shadow, with no lines |
| Pill | `pill` | Grey pill cards with round icons and buttons, filled with each entity's own colour while it is on, and blue for what has none and for sub-buttons. Strong colours in dark mode, with white text of at least 3:1; add [High contrast](#high-contrast) for more |
| Glass | `glass` | See-through cards that blur what is behind them, for a dashboard with a background picture; on a plain page they are only paler. Its text is as easy to read as the picture allows: with a busy one, look at it in light and dark, or add [High contrast](#high-contrast), which puts plain white or black behind each card. A heading has no card: it stands on the picture itself. Many cards of it can be slow on a weak tablet |
| Midnight | `midnight` | Plain cards drawn with thin lines, the colour of what is on only in its icon's circle and its slider. Pure black in dark mode, for OLED screens |
| Dusk | `dusk` | Deep blue cards in dark mode and pale blue ones in light mode, with clear colours for what is on. With the Glow add-on on top it looks like neon |

Bubble Card's look is one more, to [add yourself](bubble-card.md#the-bubble-theme).

### Add-ons

Three ship with Tangram Studio. Put one on a single card, as `theme: [pill, small_corners]`, or apply it to
every card in the Studio:

| Add-on | Id | What it changes |
|---|---|---|
| Glow | `glow` | A card whose light or device is on has a line and a soft glow around it, in its own colour. The rest of the look stays, its own shadow too |
| Paper | `paper` | Ink on paper: black lines on white, or white on black in dark mode, with no colour and no shadow, for an e-ink screen or a calm wall. What is on has a filled icon. Pictures and a light's colour slider are grey too. It keeps the look's corners and sizes |
| Small corners | `small_corners` | Slightly rounded corners on cards, icons, sub-buttons, menus, badges, pictures, tabs and input boxes, in place of round ones |

### How they combine

A theme is one of two kinds:

- **A look** is the whole look of a card. It starts afresh: whatever theme was there before is
  cleared, and what the look leaves out goes back to its default. So `theme: tile` is Tile
  everywhere, also when every other card is in Midnight. Tile, Soft, Pill, Glass, Midnight and Dusk are looks, and
  so is every theme that does not say otherwise.
- **An add-on** has `add_on: true`. It changes only what it lists, on top of the theme the card
  already has. `small_corners` gives a Pill card small corners, and a Glass one too;
  `paper` takes the colour from either.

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
top of every look: the global one, whichever that is, and a card's own. With Paper
applied, a card with `theme: pill` is Pill with Paper on top. An add-on the card names itself
goes on top of it.

It can also be for some people only, such as [High contrast](#high-contrast) for someone who reads better with it: the
menu beside **Applied**, on the **Themes** page, has everyone who can log in. They then have it on every
tangram card, on every device where they are logged in as themselves. A look is always everyone's.

### High contrast

An add-on for whoever needs clearer text. It does not come with Tangram Studio, so add it once: press
**Add to my Studio**, then **Import it**. It has black or white text, a little larger, borders on every
card and button, weaker fills and nothing faded. Text reaches 7:1 in light and dark, over Glass too.

<!-- theme: high_contrast -->

**Paper** comes close by itself, without the colour. For the same fills in grey, open Paper on the
**Themes** page and set **Tint opacity** to 20%.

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
