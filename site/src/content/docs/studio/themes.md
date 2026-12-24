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

- One look is always selected: the page opens on the one in use for every card. Pressing
  another look selects that one, which changes nothing else.
- Add-ons are selected apart from the look, as many as you like: press one to see it on top, and again
  to take it off. One that is on everywhere is always selected. The values below are those of
  the theme pressed last; the preview has the look and the selected add-ons together.
- **Use everywhere** on a look uses it for every tangram card, and that look says **In use**: **Tile**,
  until you choose another. A card's own `theme:` replaces it on that card.
- **On everywhere** on an add-on switches it on or off for every tangram card. It stays on when
  another look is used, and is on top of a card's own look too.
- Each change of what is used everywhere offers **Undo** for a few seconds.
- A look that ships with Tangram Studio, or a theme in a file in `config/tangram/themes/`, is not
  changed here. **New add-on** starts an empty add-on over it, and a press on a value starts one
  with that value, ready to change.
- **Collapse all**, **Expand all** and **Only what is set** choose which settings are listed, for a
  theme you look at and one you change. The choice is kept in your browser. Each group can differ:
  its title opens and closes it, and **Show more** and **Only what is set**, at its end, change what
  it lists. A setting you empty stays in sight until you choose again.
- A setting the theme leaves alone shows its default, or what the look under your add-on gives it,
  dimmed. The button at the end of its line brings that value in, to change from there; the same
  button clears a value of yours.

## Making an add-on or a look

**New add-on** starts an [add-on](/ha-tangram-studio/theming/#looks-and-add-ons): only your changes, on
top of whichever look is used. **New theme** starts a look, and **Duplicate** copies what is shown (Pill
becomes My Pill). The Studio keeps them in Home Assistant's storage.

- The settings are in groups that open, each saying how many it has set. **Find a setting** finds one
  by its name. Each is named with the [variable](/ha-tangram-studio/theming/) it sets.
- A press on a value opens a list of those that suit it: Home Assistant's own colours, which follow
  light and dark, sizes, weights and shadows. As you type, the list finds the CSS variables of this
  Home Assistant and its theme too: `--prim` finds `--primary-color`.
- The dot beside a colour opens a picker, and a percentage has a slider.
- Any CSS value can be typed. One that CSS would not take, such as `16` without its unit, is marked,
  and **Save** goes to it.
- The sun and moon at the end of a line give **Light** and **Dark** values of their own.
- The preview follows as you type. An add-on's is on top of the selected look; press another
  look to see the add-on on that one.
- **Goes on top of another theme** says which of the two kinds it is. For a look of yours, such as a
  copy, **Turn it into an add-on** keeps only what differs from the look you choose.
- **Save**, **Discard** and **Delete** work as for tangrams.

The preview shows every variable: parts in made-up states that draw each one, a few once a menu, the
volume panel or the pop-up is opened, or the Press button pointed at, as their captions say.

## In the editor

**Theme** above the preview shows it in another theme of this library's.
Each add-on is a button there, on or off on top of any of them; one that is on everywhere starts on.
