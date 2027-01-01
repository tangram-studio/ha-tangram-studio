---
title: Testing
description: Trying a tangram in the Studio with real and made-up states, at every width, in every look, and in its variants.
sidebar:
  order: 3
---

The card in the editor is drawn as a dashboard does it, with your entities' real states, or with
states you make up.

## Testing

While you build, a press on the card selects a part. **Test**, above the card, makes it a card
again: a press does what it would on a dashboard, but only on [the preview's own copies](#what-a-press-does). On the right are then
**Live**, what the last press did, and the states of its entities, to make up others. **Done**, or
**Test** again, goes back to building; so does picking a part from the list.

![The card while it is tested, with the light shown as unavailable and the entity states on the right](/ha-tangram-studio/studio/states.png)

**Entity states** shows any entity the card uses in another of its own states, such as **Off** for a
light, as unavailable, unknown or missing, with a long name or value, or **Made up**: any state you
type, with any attribute changed or added, and **Make up an
entity** adds one that does not exist. Only the preview sees these; pressing a part with a made-up
state does not reach Home Assistant. Unavailable keeps only what Home Assistant keeps for an
unavailable entity, such as its name, icon and unit. A long name shows where a card uses the
entity's own name, not where an input gives it one.

## What a press does

While you test, the switch **Live** says how far a press goes:

- **Off**, as it starts: the preview works on its own copies of the entities. Pressing a light
  turns the copy on, and **Last press** says what Home Assistant would have been asked to
  do. Nothing reaches Home Assistant: no action, no page change, no link. **Back to the real
  states**, under it, drops the copies.
  What takes time at home takes it here. A cover or a valve moves a tenth of the way every second; a press on
  the way stops it, or turns it round where it cannot stop. A lock takes two seconds to turn, and a vacuum
  or a lawn mower drives back before it is docked.
- **On**: pressing really does what it says, and the light turns on. The preview is outlined in
  red and marked **Live**. Entities with a made-up state still stay in the preview.
  It goes off again when you stop testing.

A card that a dashboard would hide right now, by its `visibility` or its `hidden` option, is still
drawn in the preview, so it can be edited: it is outlined with dashes and marked **Hidden**, with
the reason. Home Assistant's dashboard editor shows it the same way.

A [variant](#variants-the-cases-to-check) is always a demo, and so are the small previews in the
list of tangrams and on the Themes page.

## Above the card

- The width menu: **Half**, **Section** and **Wide** set the width it is drawn at.
  Options that change with the width are the part's
  [rules](/ha-tangram-studio/studio/editor/#rules-options-that-change).
- The palette opens the looks and the add-ons on top of them, over the card, and stays open while you go through them. **Light** and **Dark** are beside it. They change how the preview is drawn, not the dashboard's. Where every view the tangram is on has the
  same Home Assistant theme (`theme:` on the view), the preview is in it, as the dashboard
  draws it. A part with a theme of its own keeps that one: the palette names it, and a press there opens its **Style**.
- **Variant**, on the line under them, is a list of the tangram's
  [variants](#variants-the-cases-to-check). **Your home** is the card with the entities you have.
  **Show all** beside it shows every variant at once.
- **Test** is described above.

## Variants: the cases to check

A variant is a named case kept with the tangram: values for its inputs and slots, and made-up
states, such as "Off" or "Unavailable". To make one, set the card up as you want it (its **Inputs**,
and the states under **Test**), press the **+** at the end of the **Variant** line and name it. Picked
from the list, it is shown again at any time.

With a variant shown, the **⋮** at the end of the line keeps what you changed in it, moves it, or removes
it. In the list, drag a variant by its handle to put it elsewhere. The order is saved with the tangram.
**Use as the thumbnail**, in the **⋮** too, makes the shown variant the one on the tangram's tile, wherever it stands in the list.

**Show all** shows every variant at once, beside the options: change an option or an input and see it in
all of them. They have most of the height, and two columns where the window is wide enough. Pressed
again, it goes back to the one shown before:

![Every variant of a light card at once: White, Dimmed, Colour, On or off only](/ha-tangram-studio/studio/variants.png)

The [examples](/ha-tangram-studio/examples/) on this site are drawn from the variants of the
tangrams they show.
