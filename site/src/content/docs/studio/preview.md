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
again: a press does what it would on a dashboard, in a [demo](#demo-and-live). Under the card are
**Live** and the states of its entities, to make up others. Press **Test** again to go on building.

![The card while it is tested, with the light shown as unavailable and the entity states under it](/ha-tangram-studio/studio/states.png)

**Entity states** shows any entity the card uses in another of its own states, such as **Off** for a
light, as unavailable, unknown or missing, with a long name or value, or **Made up**: any state you
type, with any attribute changed or added, and **Make up an
entity** adds one that does not exist. Only the preview sees these; pressing a part with a made-up
state does not reach Home Assistant. Unavailable keeps only what Home Assistant keeps for an
unavailable entity, such as its name, icon and unit. A long name shows where a card uses the
entity's own name, not where an input gives it one.

## Demo and Live

What a press does depends on **Demo** and **Live**, a switch that is there while you test:

- **Demo**, the default: the preview works on its own copies of the entities. Pressing a light
  turns the copy on, and a line under the card says what Home Assistant would have been asked to
  do. Nothing reaches Home Assistant: no action, no page change, no link. **Back to the real
  states**, above the card, drops the copies.
- **Live**: pressing really does what it says, and the light turns on. The preview is outlined in
  red and marked **Live**. Entities with a made-up state still stay in the preview.
  It goes back to **Demo** when you stop testing.

A card that a dashboard would hide right now, by its `visibility` or its `hidden` option, is still
drawn in the preview, so it can be edited: it is outlined with dashes and marked **Hidden**, with
the reason. Home Assistant's dashboard editor shows it the same way.

A [variant](#variants-the-cases-to-check) is always a demo, and so are the small previews in the
list of tangrams and on the Themes page.

## Above the card

- The **variant** menu shows the tangram with **No variant**, one of its
  [variants](#variants-the-cases-to-check), or **All at once**, side by side. **Add a variant**
  saves what the preview shows now as a variant, the values of the first use included; **Update** and **Remove** change the one shown.
- The width menu: **Half**, **Section** and **Wide** set the width it is drawn at.
  Options that change with the width are the part's
  [rules](/ha-tangram-studio/studio/editor/#rules-options-that-change).
- **Theme** opens the Home Assistant theme, the tangram theme, the add-ons on top of it, and
  **Light** and **Dark**, which
  change how the preview is drawn, not the dashboard's. Where every view the tangram is on has the
  same Home Assistant theme (`theme:` on the view), the preview starts in it, **Its views' theme**,
  as the dashboard draws it; **This page's theme** shows it in the Studio's own.
- **Test** is described above.

## Variants: the cases to check

A variant is a named case kept with the tangram: values for its inputs and slots, and made-up
states, such as "Off" or "Unavailable". To make one, set the card up as you want it (its **Inputs**,
and the states under **Test**), pick **Add a variant** in the variant menu and name it. The variant menu then shows it
again at any time.

**All at once** shows every variant side by side across the page, to check a change against all of
them in one look:

![Every variant of a light card at once: Dimmed, White, Colour, On or off only, Off](/ha-tangram-studio/studio/variants.png)

The [examples](/ha-tangram-studio/examples/) on this site are drawn from the variants of the
tangrams they show.
