---
title: Change the look of every card
description: Choosing a theme for every tangram card, making one of your own, and changing one kind of card, all by clicking.
---

Tangram cards look like Home Assistant's own tile cards until you say otherwise. All of this is in the
Studio, and nothing is written by hand.

## 1. Try a theme

Open **Tangram Studio** in the sidebar, then the **Themes** tab. Press **Pill**, or another name: the
preview shows it, in light and in dark, and no dashboard changes.

![The Themes page: the shipped themes, Pill shown, its values in Both, Light and Dark columns beside its preview](/ha-tangram-studio/studio/themes.png)

## 2. Use it for every card

Press **Use everywhere** beside it. Every tangram card on every dashboard has that look now, and the
theme says **In use**. **Undo** is there for a few seconds; to go back to the
look of Home Assistant's tiles, press **Use everywhere** beside **Tile**.

**High contrast** and **Small corners** are [add-ons](/ha-tangram-studio/theming/#looks-and-add-ons):
they go on top of the theme you use. Turn on **On everywhere** beside one.

## 3. Make it yours

A theme that ships with Tangram Studio is not changed itself, so copy it first:

1. With the theme shown, press **Duplicate**.
2. Give the copy a name.
3. Change its values: **border-radius** is the corners, **background** the card, **active-color** what
   is on. The preview follows as you type. The **Light** and **Dark** columns are for a value that
   should differ between the two.
4. Press **Save**, then **Use everywhere**.

[Theming](/ha-tangram-studio/theming/) says what each value does.

## One card, or one kind of card

- **One card**: edit it on the dashboard and pick a **Theme** under **Appearance**. It keeps that one,
  whatever is used everywhere.
- **Every light card**: open `light` in the Studio's list, change it (another icon, a line of text more,
  what a tap does) and press **Save**. Every card made from it follows, and
  [what you did not change](/ha-tangram-studio/studio/#changing-a-standard-tangram) still gets better
  with each release.

[Designing a dashboard](/ha-tangram-studio/designing/) says which of these a change belongs in.
