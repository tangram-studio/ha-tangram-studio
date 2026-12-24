---
title: The preview
description: Trying a tangram in the Studio with real and made-up states, its variants, and arranging parts by dragging.
sidebar:
  order: 3
---

The preview draws the tangram as a dashboard does, with your entities' real states, or with states
you make up.

## Demo and Live

What a press does depends on **Demo** and **Live**, one switch for the whole Studio:

- **Demo**, the default: the preview works on its own copies of the entities. Pressing a light
  turns the copy on, and a line under the preview says what Home Assistant would have been asked to
  do. Nothing reaches Home Assistant: no action, no page change, no link. **Back to the real
  states** drops the copies.
- **Live**: pressing really does what it says, and the light turns on. The preview is outlined in
  red and marked **Live**. Entities with a made-up state still stay in the preview.

A card that a dashboard would hide right now, by its `visibility` or its `hidden` option, is still
drawn in the preview, so it can be edited: it is outlined with dashes and marked **Hidden**, with
the reason. Home Assistant's dashboard editor shows it the same way.

A [variant](#variants-the-cases-to-check) is always a demo, and so are the small previews in the
list of tangrams and on the Themes page. The switch is kept in the browser.

## Above the preview

- The width menu: **Half**, **Section** and **Wide** set the width it is drawn at.
  **Changes only at this width** makes the options changed from then on apply at that width only
  (see
  [a different look at each width](/ha-tangram-studio/components/tangrams/#a-different-look-at-each-width)).
- **Theme** opens the Home Assistant theme, the tangram theme, the add-ons on top of it, and
  **Light** and **Dark**, which
  change how the preview is drawn, not the dashboard's. Where every view the tangram is on has the
  same Home Assistant theme (`theme:` on the view), the preview starts in it, **Its views' theme**,
  as the dashboard draws it; **This page's theme** shows it in the Studio's own.
- **Arrange** (the ✥ button) turns the preview into a builder (see [Arranging](#arranging-in-the-preview)).
- **Demo** or **Live**, red when live, is the switch described above, and the ↺ button goes back
  to the real states.
- The **variant** menu shows the tangram with **No variant**, one of its
  [variants](#variants-the-cases-to-check), or **All at once**, side by side. **Add a variant**
  saves what the preview shows now as a variant, the values of the first use included; **Update** and **Remove** change the one shown.

## Under the preview

The preview stays in view; under it, in two tabs:

- **Try it with** gives the parameters values to draw with: which light, which name. A tangram
  opens with what its first use gives it, also where that use is inside another tangram; one used
  nowhere, or for an entity that is not in this house, opens on its first variant. What nothing
  gives, the Studio picks, and marks **Picked for the preview**. Where nothing in this house fits a
  parameter, the preview asks you to pick one.
- **Entity states** shows any entity the preview uses as unavailable, unknown, missing, with a
  long name or value, or in a state you make up, and **Make up an entity** adds one that does not
  exist. Only the preview sees these; pressing a part with a made-up state does not reach Home
  Assistant. Unavailable keeps only what Home Assistant keeps for an unavailable entity, such as
  its name, icon and unit. A long name shows where a card uses the entity's own name, not where a
  parameter gives it one.

![The preview with the light shown as unavailable, and the Entity states tab below it](/ha-tangram-studio/studio/states.png)

## Variants: the cases to check

A variant is a named case kept with the tangram: values for its parameters and slots, and made-up
states, such as "Off" or "Unavailable". To make one, set the preview up as you want it (**Try it
with**, **Entity states**), pick **Add a variant** in the variant menu and name it. The variant menu then shows it
again at any time.

**All at once** shows every variant side by side, as many to a row as fit, to check a change
against all of them in one look:

![Every variant of a light card at once: Dimmed, White, Colour, On or off only, Off](/ha-tangram-studio/studio/variants.png)

The [examples](/ha-tangram-studio/examples/) on this site are drawn from the variants of the
tangrams they show.

## Arranging in the preview

![Arranging: a palette of parts above the preview, and the card selected with an outline](/ha-tangram-studio/studio/arrange.png)

With **Arrange** on, the preview is a builder instead of a dashboard:

- a press selects a card, whatever is under the pointer, and opens its options instead of doing what
  it does; a double press selects the part inside it, such as a sub-button, and the card's other
  parts then take a single press;
- a drag moves the card, or the part selected inside it, to another place that takes it, with a line
  where it lands (Escape cancels);
- the palette above the preview has parts to drag in, and **Tangrams** your own tangrams;
- a selected card in a section has a handle on its edge that sets how wide it is, in the section's
  twelve columns (`grid_options.columns`).

Parts go into lists (a button's sub-buttons, a section's cards, a slot); there is no free
positioning. What a repeat draws is one part: a press on any of its copies selects it, and it moves
as one, within its own list. So does what a slot makes.
The structure does all of this from the keyboard too.
Press **Arrange** again to use the preview as a dashboard.
It arranges one preview: with every variant shown at once, it goes to the one last shown.
