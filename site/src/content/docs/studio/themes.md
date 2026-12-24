---
title: The Themes page
description: Choosing, making and changing the themes of every tangram card, in the Studio.
sidebar:
  order: 4
---

![The Themes page: the shipped themes, Pill shown, its values in Both, Light and Dark columns beside its preview](/ha-tangram-studio/studio/themes.png)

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
  to take it off. One that is on everywhere is always selected. The values below are those of the theme pressed last; the preview has the look and
  the selected add-ons together.
- **Use everywhere** on a look uses it for every tangram card, and that look says **In use**: **Tile**,
  until you choose another. A card's own `theme:` replaces it on that card.
- **On everywhere** on an add-on switches it on or off for every tangram card. It stays on when
  another look is used, and is on top of a card's own look too.
- Each change of what is used everywhere offers **Undo** for a few seconds.
- A theme shown has its values for each [theme variable](/ha-tangram-studio/theming/), named with
  what it is by default,
  in **Both** modes or only **Light** or **Dark**, with a preview in it, in light or dark mode, as
  you type. **Goes on top of another theme** makes it an
  [add-on](/ha-tangram-studio/theming/#looks-and-add-ons), which changes only what it lists and
  keeps the rest of the theme a card already has; its preview is drawn on top of the selected look. Add-ons are listed under the looks, and those that are on show in every preview. The preview shows every variable: parts in made-up states that draw each one, a few
  once a menu, the volume panel or the pop-up is opened, or the Press button pointed at, as their
  captions say.
- Under the theme's name, **Duplicate** copies it (Pill becomes My Pill) and **New theme** starts an empty one; the Studio keeps them in Home
  Assistant's storage. **Save**, **Discard** and **Delete** work as for tangrams. A value that CSS
  would not take, such as `16` without its unit, is marked, and **Save** goes to it. A shipped
  theme, or one in a file in `config/tangram/themes/`, is changed only by duplicating it.

In the editor, **Theme** above the preview shows it in another theme of this library's.
Each add-on is a button there, on or off on top of any of them; one that is on everywhere starts on.
