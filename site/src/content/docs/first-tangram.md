---
title: Make your first tangram
description: One light card, from an empty tangram to a dashboard, with an input, a slot and a variant.
sidebar:
  order: 2
---

This makes a light card of your own, `my_light`, and puts it on a dashboard for two lights. It takes
a few minutes, and nothing is written by hand. Tangram Studio has to be
[installed](/ha-tangram-studio/getting-started/#install-it) first.

## 1. Create it

Open **Tangram Studio** in the sidebar and press **New tangram**.

![The New tangram page: what to start from on the left, and the ready-made tangrams, each drawn as it looks](/ha-tangram-studio/studio/new.png)

Press **Build your own**, and then **Button**. The editor opens: the card on the
left, its options on the right. Nothing is saved yet.

Press **Save…**, name it `my_light` and press **Save**. You could also do so at the end.

![The editor with the new my_light: the card with its parts and inputs on the left, the button's options on the right](/ha-tangram-studio/studio/my-light.png)

## 2. Give it a light to show

Under the card, **Inputs** has `entity`, with the light the card is drawn with. Press it, and pick
another on the right, under **In the preview**. This is only for the preview: the card has no light of
its own. Its entity is an **input**, which each card made from the tangram fills in.

Below, **Domain** already says `light`: a card made from the tangram can only be given a light.

**Test**, above the card, lets you press it as on a dashboard. Press as much as you
like: while the switch **Live** is off, your real light stays as it is. Press **Done** to go on.

## 3. Shape it

Press the card to select it. In the options on the right:

- **Controls**: turn on **Slider**, so a swipe dims the light. Opening it shows how it slides.
- **When pressed**: **Tap action** is already **Toggle**. Change it if you want something else.
- **Style**, the tab beside **Options**: try other colours, or type "corner" in **Find an option** and
  change how round they are.

**Undo** takes back a step.

## 4. Let each card choose its name

In the options, under **Text**, point at **Name**. A link appears beside it: press it and pick **Let each use set it
(a new input)**. Each card can now
be given a name, and one that is not keeps the light's own.

## 5. Leave room for extras

In the options, under **Controls**, press **Add** beside **Sub-buttons** and pick **Slot for each
use**. It is named `extra`. A card can now add a sub-button of its own, such as a timer in the kitchen only.

## 6. Check it when the light is off

Press **Test**. On the right, under **Entity states**, set the light to **Off**.
Now press the **+** of **Variants**, above the card, and name it "Off". It is kept with the tangram,
so you can look at that case again after every change. **Show all**, beside the variants, shows them
all, one under the other.

Press **Save**.

## 7. Put it on a dashboard

Edit a dashboard, add a card and pick **Tangram: my_light**. Its editor asks for the light and the
name. Below them is the slot, **Extra**: press **Add** there and pick **Sub-button**, then give it an icon, such as a
timer, and set its tap action. Only this card gets it.

Add another card for a second light: it starts as a copy of the first, so change what differs.

Nothing more is needed. For those who keep their dashboards in YAML, the first card is:

```yaml
type: custom:tangram-card
tangram: my_light
params: { entity: light.kitchen, name: Kitchen }
slots:
  extra:
    - icon: mdi:timer-outline
      tap_action: { action: more-info }
```

## 8. Change it once

Back in the Studio, change something in `my_light`, such as its corners, and press **Save**. Both
cards change.

## Next

- [Growing a tangram](/ha-tangram-studio/studio/editor/#growing-a-tangram) puts a heading above this
  card, or a section around it, without leaving the editor.
- [Tangrams](/ha-tangram-studio/components/tangrams/) shows the same tangram as YAML, and what else
  one can do.
- [The Studio](/ha-tangram-studio/studio/) describes every part of the editor.
- [Designing a dashboard](/ha-tangram-studio/designing/) helps to decide what should be a tangram.
