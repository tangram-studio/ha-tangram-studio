---
title: The theme editor
description: Choosing, making and changing the themes of every tangram card, in the Studio.
sidebar:
  order: 4
---

![The Themes page: the looks, with Pill shown, and the add-ons under them](/ha-tangram-studio/studio/themes.png)

This is all that the **Themes** tab of the Studio does; [Themes](/ha-tangram-studio/themes/) shows what for.
A theme is a named set of colours, sizes and corners for every tangram card. Nine ship with Tangram
Studio: **Tile** (Home Assistant's tile look, and the default), **Soft** (raised
out of the page by light and shadow, with no lines), **Pill** (grey pill cards, filled with each
entity's own colour), **Glass** (see-through cards, for a dashboard with a background picture),
**Midnight** (thin lines, and pure black in dark mode) and **Dusk** (deep blue cards), and three add-ons that go on top of
any of them, **Glow** (what is on glows), **Paper** (black on white, with no colour) and **Small corners**.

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
- The menu beside **Applied** says whose cards have the add-on: **Everyone**, or the people you pick
  from those who can log in to this Home Assistant. Each has it on every device where they are logged
  in as themselves, so a wall tablet shows what its own user has. Nobody else sees a change, and only
  administrators see who has what. It is for tangram cards: Home Assistant's own cards and menus
  stay as they are. The menu is there once there is more than one person.
- Each of these offers **Undo** for a few seconds.
- **Collapse all**, **Expand all** and **Only what is set** choose which settings are listed, for a
  theme you look at and one you change; each group has how many of its settings are set, such as **7 / 22**, and a bar in the colours below. The choice is kept in your browser. Each group can differ:
  its title opens and closes it, and **Show more** and **Only what is set**, at its end, change what
  it lists.
- The bar at the start of a setting's line says where its value is from: a full one is set in this
  theme, a pale one in the look under it, and a line without one has its default.

## What shapes a piece

The cards in the preview work, on made-up entities: switch a light off, or open a menu, to see the
theme there too. **Show the first states**, over them, puts them back.

To find the value behind something you see, press **Inspect**, the pointer beside **Preview**, then the
piece: a title, an icon, the filled part of a slider, a sub-button. **Values** then lists only what
shapes that piece. Press as many as you like, one after the other. Once you change a value, the cards
work again, to try it.

- What is listed is true of the piece as it is now, so a light that is on has other values than one that
  is off. Switch it, and the list follows.
- Each value says where it is from: this theme, the look under it, or the default. One that the card
  sets for itself says so, as the theme does not reach it.
- While **Inspect** is on, point at a value, and every piece that it shapes lights up in the preview.
- The names over the list, such as **Card › Sub-button › Icon**, go to what the piece stands in.
  **All values** has the whole list back.
- A menu that is open stays open for **Inspect**. Over a pop-up, press Alt+I, which works everywhere on
  the page. Escape, or the same button, stops inspecting.
- With the keyboard, go to a card with Tab and through its pieces with the arrow keys. Enter goes to
  the values.

## Your own cards in the preview

**All parts** shows one of each. To see a theme on the cards you use, press **My cards** and add them:
any tangram, yours or the library's. One with variants asks which, and gives you a card for each, so a
thermostat can stand there heating, idle and unavailable at once.

They are drawn with made-up entities too, so every state can be seen without touching your home.
**Arrange** has the rest: **Up**, **Down**, **Remove** and **Entities**, where a card takes another
made-up entity, or **One of my own**. Your own are only read: a press in the preview changes nothing
at home.

The cards are kept in this browser, for you alone, and **Inspect** works on them as it does on the others.

### When it is the card, not the theme

A card can set a colour or an icon of its own, which no theme changes. Under **My cards**, **Inspect**
the piece and press **Edit tangram**. The Studio opens the card's tangram with that part selected.

A tangram of the library opens ready to change, and what you save is yours. If you have one made from
it already, that one opens. Where the editor says **Read-only**, press **Edit** first.

Change it and press **Save**. This changes the tangram everywhere you use it. Then press the back
arrow, or the theme's name beside it on a wide screen. The theme is as you left it, unsaved changes
included, and the preview has your tangram.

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
  [variable](/ha-tangram-studio/theme-variables/) it sets.

## Name and description

They are the first two lines under **Values**, for a theme and an add-on alike. A press on either
starts changing it, as on any value, so you can name your theme before you save it. The description
is shown on its tile, under the name. The id, which cards name in YAML, stays as it is.

## Saving

A theme that ships with Tangram Studio, or is in a file in `config/tangram/themes/`, is not changed
itself. The first **Save** shows the name once more, and asks what your changes are to be:

- **Keep them on top of any look**: an [add-on](/ha-tangram-studio/theming/#how-they-combine), with
  only what you changed. It stays when you switch to another look.
- **Make a look of its own**: a full copy of the look with your changes. It does not change when the
  look it came from does.

**Apply it now**, or **Switch to it now** for a look, uses it for all your tangram cards at once.
Changes to an add-on that ships, such as High contrast, are kept in a copy of it.

Your own themes are kept in Home Assistant's storage. **Edit**, in the heading or in the **⋮** menu, changes them, and **Save** says what
is about to change, and on whose cards, before it does. The **⋮** menu on the tile of each has:

- **Rename**: the same as **Edit**, with the name ready to be typed.
- **Make it a look of its own**, or **Put it on top of any look** for a look: that keeps only what
  differs from the look it is closest to.
- **Copy the id for YAML**.
- **Delete**, which asks first, and says so if the theme is in use. Your cards then go without it.

One from a file has **Copy the id for YAML**: it is changed in its file.

The preview shows every variable: parts in made-up states that draw each one, a few once a menu, the
volume panel or the pop-up is opened, or the Press button pointed at, as their captions say.

## Sharing

**Export**, the arrow in the heading, gives the theme shown as YAML, to **Copy** or **Download**. It works
for every theme, those that ship too, and while you change one: what you export is what you see,
saved or not. Changes to a look, and any add-on, go **As an add-on**, with only what it changes, or **As a full
look**, with the rest of the look under it too.

**Import**, over the list of themes, reads one, from a file or pasted: the
[Bubble theme](/ha-tangram-studio/compare/bubble-card/#the-bubble-theme), for one. See
[Sharing](/ha-tangram-studio/studio/#sharing).

## In the editor

The palette above the preview shows it in another theme of this library's, which changes no
dashboard. The add-ons that are on are under it, those applied to every card to begin with: the **×** takes one off, and **Add** lists the others.
