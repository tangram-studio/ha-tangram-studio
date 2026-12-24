---
title: Make your first tangram
description: One light card, from an empty tangram to a dashboard, with a parameter, a slot and a variant.
sidebar:
  order: 2
---

This makes a light card of your own, `my_light`, and puts it on a dashboard for two lights. It takes
a few minutes, and nothing is written by hand. Tangram Studio has to be
[installed](/ha-tangram-studio/getting-started/#install-it) first.

## 1. Create it

Open **Tangram Studio** in the sidebar and press **New tangram**.

![The New tangram page: a name, then what to start from, each drawn as it would look and marked with its level](/ha-tangram-studio/studio/new.png)

Name it `my_light`, pick **Button**, and press **Create**. The editor opens: the card's structure on
the left, the preview in the middle, the options on the right.

![The editor with the new my_light: its structure on the left, the preview in the middle, the button's options on the right](/ha-tangram-studio/studio/my-light.png)

## 2. Give the preview a light

Under the preview, **Try it with** shows the entity the preview uses. Pick one of your lights. This
is only for the preview: the card has no light of its own. Its entity is a **parameter**, which each card made from the tangram
fills in.

In the structure, under **Parameters**, press `entity` and add `light` to **Only these domains**. A
card made from the tangram can then only be given a light.

The preview is a **Demo**: press the card as much as you like, and your real light stays as it is.

## 3. Shape it

In the options on the right:

- **General**: open **Slider** and turn on **Enabled**, so a swipe dims the light.
- **Actions**: **Tap action** is already **Toggle**. Change it if you want something else.
- **Appearance**: try other corners or colours.

**Undo** takes back a step.

## 4. Let each card choose its name

In the options, under **General**, point at **Name**. A link appears beside it: press it and pick **Let each use set it (new parameter)**. Each card can now
be given a name, and one that is not keeps the light's own.

## 5. Leave room for extras

In the structure, beside **Sub-buttons**, press **Add** and pick **Slot, filled in by each use**. It
is named `extra`. A card can now add a sub-button of its own, such as a timer in the kitchen only.

## 6. Check it when the light is off

Under the preview, open **Entity states** and set the light's **State** to **Made up**, then write
`off` in the field that appears.
Now open the menu above the preview that says **No variant**, pick **Add a variant…** and name it
"Off". It is kept with the tangram, so you can look at that case again after every change. **All at
once**, in the same menu, shows every variant side by side.

Press **Save**.

## 7. Put it on a dashboard

Edit a dashboard, add a card and pick **Tangram: my_light**. Its editor asks for the light and the
name. Below them is the slot, **Extra**: press **Add sub-button** there, then give it an icon, such as a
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

- [Tangrams](/ha-tangram-studio/components/tangrams/) shows the same tangram as YAML, and what else
  one can do.
- [The Studio](/ha-tangram-studio/studio/) describes every part of the editor.
- [Designing a dashboard](/ha-tangram-studio/designing/) helps to decide what should be a tangram.
