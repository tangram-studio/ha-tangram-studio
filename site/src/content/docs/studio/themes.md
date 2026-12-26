---
title: The Themes page
description: Choosing, making and changing the themes of every tangram card, in the Studio.
sidebar:
  order: 4
---

![The Themes page: the looks, with Pill shown, and the add-ons under them](/ha-tangram-studio/studio/themes.png)

The **Themes** tab opens the themes: named sets of colours, sizes and corners for
every tangram card (see [Theming](/ha-tangram-studio/theming/#themes)). Six ship with Tangram
Studio: **Tile** (Home Assistant's tile look, and the default), **Pill** (grey
pill cards, filled with each entity's own colour), **Glass** (see-through
cards, for a dashboard with a background picture) and **Bubble** (modelled on Bubble Card's look, with
its blue accent), and two add-ons that go on top of any of them, **High contrast** and
**Small corners**.

The preview is on the left, and the options on the right, as in [the editor](/ha-tangram-studio/studio/editor/).
**Themes** has the looks and the add-ons to choose from, and **Values** the settings of the one pressed
last. On a phone the preview is above them.

## Choosing a theme

- One look is always selected: the page opens on the one your cards have. Pressing another selects
  that one, which changes nothing else.
- Add-ons are selected apart from the look, as many as you like: press one to see it on top, and again
  to take it off. One that is applied is always selected, and one switched off is not. The preview has the look and the selected add-ons together.
- **Switch to** on a look uses it for every tangram card, and that look says **Current**: **Tile**,
  until you choose another. A card's own `theme:` replaces it on that card.
- **Applied** on an add-on switches it on or off for every tangram card. It stays on when you switch
  to another look, and is on top of a card's own look too.
- Each of these offers **Undo** for a few seconds.
- **Collapse all**, **Expand all** and **Only what is set** choose which settings are listed, for a
  theme you look at and one you change; each group has how many of its settings are set, such as **7 / 22**, and a bar in the colours below. The choice is kept in your browser. Each group can differ:
  its title opens and closes it, and **Show more** and **Only what is set**, at its end, change what
  it lists.
- The bar at the start of a setting's line says where its value is from: a full one is set in this
  theme, a pale one in the look under it, and a line without one has its default.

## Changing a theme

Press any value, or **Edit** in the heading above. **Cancel** and **Save** take the place of **Edit**;
**Cancel** or Escape leaves, and asks first when there are changes to lose.

- A press on a value opens a list of those that suit it: Home Assistant's own colours, which follow
  light and dark, sizes, weights and shadows. As you type, the list finds the CSS variables of this
  Home Assistant and its theme too: `--prim` finds `--primary-color`.
- The dot beside a colour opens a picker, and a percentage has a slider. The colour picked is written
  as the one before it: `rgb(...)` and `hsl(...)` stay so, anything else becomes `#rrggbb`.
- The list of a background, a border or a fill has an **Opacity** slider at its top. It keeps the
  colour as it is written, a variable too: `var(--primary-color)` at 50% is
  `color-mix(in srgb, var(--primary-color) 50%, transparent)`. A colour picked later keeps the opacity.
- Any CSS value can be typed. One that CSS would not take, such as `16` without its unit, is marked,
  and **Save** goes to it.
- The button after a value clears it, back to what the look or the default has. On a value that is
  not set, it sets the one shown, so that it stays whichever look is under it.
- The sun and moon at the end of a line give **Light** and **Dark** values of their own.
- The preview follows as you type. To see your changes on another look, press that look.
- **Find a setting** finds one by its name. Each is named with the
  [variable](/ha-tangram-studio/theming/) it sets.

## Saving

A theme that ships with Tangram Studio, or is in a file in `config/tangram/themes/`, is not changed
itself. The first **Save** asks for a name, and what your changes are to be:

- **Keep them on top of any look**: an [add-on](/ha-tangram-studio/theming/#how-they-combine), with
  only what you changed. It stays when you switch to another look.
- **Make a look of its own**: a full copy of the look with your changes. It does not change when the
  look it came from does.

**Apply it now**, or **Switch to it now** for a look, uses it for all your tangram cards at once.
Changes to an add-on that ships, such as High contrast, are kept in a copy of it.

Your own themes are kept in Home Assistant's storage. **Edit**, in the heading or in the **⋮** menu, changes them, and **Save** saves without
asking. The **⋮** menu on the tile of each has:

- **Rename**: the id, which cards name in YAML, stays as it is.
- **Make it a look of its own**, or **Put it on top of any look** for a look: that keeps only what
  differs from the look it is closest to.
- **Copy the id for YAML**.
- **Delete**, which asks first, and says so if the theme is in use. Your cards then go without it.

The preview shows every variable: parts in made-up states that draw each one, a few once a menu, the
volume panel or the pop-up is opened, or the Press button pointed at, as their captions say.

## In the editor

**Theme** above the preview shows it in another theme of this library's, which changes no
dashboard. Each add-on is a button there, on or off on top of any of them; one that is applied to every card starts on.
