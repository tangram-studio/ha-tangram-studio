---
title: Glossary
description: The words Tangram Studio uses, such as tangram, part, input, slot and variant, in a line or two each.
---

## The building blocks

- **Component**: one of the building blocks, such as a [button](/ha-tangram-studio/components/button/),
  a [list](/ha-tangram-studio/components/list/) or a [badge](/ha-tangram-studio/components/badge/).
- **Part**: a component inside another, such as a button's sub-buttons or a list's rows.
- **Card**: a component that stands on a dashboard on its own. Each has an editor in Home
  Assistant's dashboard editor.
- **Sub-button**: a small button inside a [button](/ha-tangram-studio/components/button/) card, beside
  its text or in a row below it.

## Tangrams

- **Tangram**: a blueprint made of components, with a name. Every place that uses it follows when it
  changes.
- **Instance**: one place that uses a tangram, such as a card on a dashboard.
- **Level**: how big a tangram is. A **part** is a piece of a card, such as a sub-button; a **card**
  is a whole card; a **section** is a group of cards and their layout. What it draws decides it.
- **Input**: a value each instance gives, such as which light, or which name. In YAML they are the
  tangram's `params`.
- **Slot**: a place where an instance puts parts of its own, such as an extra sub-button.
- **Variant**: a named case kept with a tangram, such as "Off" or "Unavailable", with made-up states.
  The Studio shows it, and the [examples](/ha-tangram-studio/examples/) on this site are drawn from
  them.
- **Library**: the tangrams that come with Tangram Studio, such as `light` or `climate`, also called the
  **standard** ones. Each is ready to use as it is. [Change one](/ha-tangram-studio/studio/#changing-one-from-the-library)
  and what you save is yours.
- **Extend**: to start a tangram from another and write only what differs. The rest
  [follows the other](/ha-tangram-studio/components/tangrams/#extending-a-tangram) when it changes.

## The Studio

- **The Studio**: the **Tangram Studio** page in Home Assistant's sidebar, where
  [tangrams are made](/ha-tangram-studio/studio/).
- **Made-up state**: a state that only a preview sees, to look at a card while its light is off, or
  unavailable, without touching the light.
- **Live**: the switch that makes a press in the preview
  [really act](/ha-tangram-studio/studio/preview/#what-a-press-does), not only on the preview's copies.

## Looks

- **Theme**: a named set of colours, sizes and corners for tangram cards, such as **Tile** or
  **Pill**. Home Assistant has themes of its own, for the whole page; a tangram theme goes on top.
- **Add-on**: a theme with your own changes only. It goes
  [on top of another](/ha-tangram-studio/theming/#how-they-combine), such as **Paper**.
- **Theme variable**: one colour or size of a theme, such as `border-radius`; in CSS,
  `--tangram-border-radius`.
