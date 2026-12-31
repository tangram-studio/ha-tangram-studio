---
title: Accessibility
description: What works from the keyboard and with a screen reader, how it was checked, and what does not yet.
sidebar:
  order: 4
---

Tangram Studio aims for [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA, in the cards it draws
and in the Studio. This page says what that means in use, how it was checked, and where it falls
short.

## Keys on a card

| Key | On a part (button, row, sub-button, badge) |
|---|---|
| Tab, Shift+Tab | Move from one part to the next. A part with its own icon action, or a slider, is two stops |
| Enter or Space | Tap |
| Enter or Space, held for half a second | Hold |
| Enter or Space, twice quickly | Double tap |
| Shift+F10, or the Menu key | A list of every action the part has ("Tap: Toggle", "Hold: Details", ...), to pick one with the arrow keys and Enter |

| Key | On a slider |
|---|---|
| Arrow keys | One step |
| Page Up, Page Down | Ten steps |
| Home, End | To either end |

| Key | In a menu or the list of actions |
|---|---|
| Arrow keys, Home, End | Move through the choices |
| A letter, or the start of a name | Go to the next choice that starts with it |
| Enter or Space | Pick one |
| Tab | Close it and go on |
| Escape | Close it; focus goes back to what opened it |

A pop-up is a dialog: focus moves into it, Tab stays inside it, and Escape closes it and goes back
to what opened it.

## What a screen reader hears

- **A part** is a button named after its entity, or its `name`, followed by its state as the card
  shows it. A part that is only an icon has its state in its name too ("Kitchen, On"). When a hold or double tap does something, that is read too: "Hold: Details. Shift+F10
  lists the actions." On a touch screen, which has no such key, the last sentence is left out.
- **A press sent by a screen reader or by voice control** is a tap.
- **A disabled part** is read with its state, and said to be unavailable to press.
- **An icon with its own action** is a button of its own, named after what it does ("Kitchen:
  Details"), so the two are not confused.
- **A slider** is a slider with its value in words ("50%", "21 °C"); a stepper's buttons say what
  they do, and the new value is read out after a press.
- **Headings**: a button with `heading_level: 2` (1 to 6) and no tap action is a heading of that level,
  so a dashboard can be moved through by its headings.
- **The nav bar** is a navigation landmark, and the badge for the page you are on says so.
- **Pictures and icons** that only decorate are hidden from screen readers.

## Dragging

A button's slider is set by dragging, unless it has `activation: tap`. WCAG asks for a way
that needs no drag (2.5.7); two are there without changing anything:

- the keys above, and
- the icon's details dialog (`more-info`), whose own controls are pressed, not dragged.

A sub-button's slider and one on its own also need no drag: a single press sets the value where it
lands.

In the Studio, parts are moved and a card's width is set by dragging. Within a list, the same
is done without it: **Move up** and **Move down** in the **⋮** menu of a part move it, the focus goes
with it, and its new place is read out. **Move to**, in the same menu, puts it in another list that
takes it. The card's size options set its width.

## The Studio

Every control can be reached with Tab and has a name. In the editor, the first stop is **Skip to the
options**. F1 on an option says what it does, as a press on its name. Going to another page (New tangram, Import,
a tangram) moves focus to its heading. The Export dialog keeps focus inside it until it is closed.

## Colours and motion

- **[High contrast](/ha-tangram-studio/theming/#high-contrast)** (`high_contrast`), which you add from
  this site, is a theme that goes on top of any other: black or white text,
  a little larger, borders on every card and button, weaker fills and nothing faded. The standard
  tangrams' text then has at least 7:1 contrast (WCAG AAA) in light and dark mode. For every card,
  turn on **Applied** on it in the Studio's **Themes** page: it stays on top of whichever
  look is used, a card's own too. The menu beside it gives it to some people only, on whatever they
  log in with. For one section or card, name it there:
  `theme: [pill, high_contrast]`. A
  slider's fill ends in a line. An icon that is on keeps its state's colour behind it, which can be
  faint; the state is in the text too. See
  [looks and add-ons](/ha-tangram-studio/theming/#how-they-combine).
- Text and controls use your theme's colours. With Home Assistant's default themes, light and dark,
  the names, states and values of the standard tangrams have at least 4.5:1 contrast in every
  shipped theme but Pill in dark mode, and Glass over a picture. These have less: text in or on Home Assistant's primary colour (a
  selected tab, an icon's badge, **Press**), which is 3.26:1 with its blue; white in a tinted
  sub-button, which is 3:1 or more on Home Assistant's blue, red and teal, and on Pill's blue; what is unavailable or
  disabled, which fades; and Pill in dark mode, whose strong colours leave its white text 3:1 or more. A theme of your own can change each, and a button's
  [`contrast`](/ha-tangram-studio/components/button/) turns its text dark or light over a tint, as a
  tinted sub-button's is by itself. `--tangram-sub-brightness-factor: 0.46` picks whichever reads
  better there, as High contrast does. Error messages use
  `--tangram-error-text-color`, which can be set if a theme's error colour is too light (see
  [Theme variables](/ha-tangram-studio/theme-variables/)).
- **The ring around what has the focus** is Home Assistant's primary colour, or the text colour in the
  Soft, Pill, Glass, Midnight, Dusk and Paper themes, and in High contrast. `--tangram-focus-color` changes it.
- With the system's own **forced colours** (Windows' contrast themes), cards, sub-buttons, badges and
  steppers are outlined, a slider's fill and what is on are in the system's highlight, and a fill
  ends in a line.
- With the system set to reduce motion, every [movement](/ha-tangram-studio/components/common/#movement) of a part,
  an icon or a subtitle stops, and so do scrolling text and the fades of turning on and off (the tint,
  the icon's colour, the slider's fill). A part that comes or goes does so at once.
- Whatever has focus is scrolled clear of the nav bar, not hidden behind it.

## How it was checked

On a development Home Assistant, in Chromium:

- [axe-core](https://github.com/dequelabs/axe-core) against WCAG 2.0, 2.1 and 2.2 A and AA, on the
  dashboards and the Studio pages;
- every page walked with Tab, checking each stop can be seen, has a focus ring, and is in order;
- the accessibility tree read for every component, for names, roles, values and descriptions;
- the keys above tried on each kind of part, and a press sent without a pointer;
- text contrast measured for every variant of the standard tangrams, in the shipped themes, light
  and dark, over Home Assistant's default colours. Icons, borders and your own tangrams are not
  measured;
- the parts looked at with forced colours, as Chromium imitates them.

It has **not** been tried with a screen reader (NVDA, JAWS, VoiceOver, TalkBack) by a person who
uses one. If you do, please [open an issue](https://github.com/tangram-studio/ha-tangram-studio/issues)
with what you found.

## Known limits

- **Home Assistant's own parts** are as Home Assistant makes them: its YAML editor in the Studio's
  options pane has no name for screen readers, and some of its fields show focus without an outline.
  The cards of Home Assistant's that a tangram holds ("Other cards") and its card features work as
  they do on any dashboard.
- **Nav bar badges** that go to another view are buttons, not links, so they cannot be opened in a
  new tab.
- **Contrast in your theme** is up to the theme.
- **Text sizes** are in pixels. They grow with the browser's zoom, not with its text size setting.
- **Reduced transparency**, the system setting, is not read. High contrast over the Glass theme gives
  plain backgrounds.
