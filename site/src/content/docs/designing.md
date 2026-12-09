---
title: Designing a dashboard
description: The one rule of Tangram Studio, say everything once, and how to follow it from a theme down to a section.
sidebar:
  order: 2
---

Tangram Studio is for reuse. A dashboard built with it says each thing once:

- **a look** that several cards share goes in a [theme](/ha-tangram-studio/theming/#themes);
- **a structure or a behaviour** used twice goes in a [tangram](/ha-tangram-studio/components/tangrams/);
- **whatever differs** from one use to the next is a **parameter** of that tangram;
- **a variant** is a parameter too, never a second tangram that is nearly the same;
- **sections and groups** are tangrams as well: a title and an icon as parameters, their content as
  slots;
- so a card on a dashboard is a tangram and its parameters, and almost nothing else.

Configuration written on a card, such as a `style` block, a colour or a whole button, is the
exception. Each one is a place that has to be found and changed by hand later, which is what the
library is there to avoid.

## Where each thing goes

| I want… | Put it in | Example |
|---|---|---|
| the same colours, sizes or corners on many cards | a theme | `border-radius: 28px` in a theme, chosen as global or on the view |
| one colour used in several places, such as an accent | a theme variable | `accent-color` in the theme; `var(--tangram-accent-color)` where it is used |
| the same card for several entities | a tangram, with the entity as a parameter | `params: { light: { type: entity, domain: light } }` |
| the same card with a small difference | a parameter of that tangram | `icon: { type: icon, default: mdi:toggle-switch }` |
| a part only on some uses | a parameter and `$if` | `{ $if: lock, render: { entity: { $param: lock } } }` |
| the same Home Assistant or custom card for several entities | a tangram with that card in `ha_card`, the entity as a parameter | `render: { type: ha_card, card: { type: tile, entity: { $param: light } } }`; see [Any card in a tangram](/ha-tangram-studio/components/tangrams/#any-card-in-a-tangram) |
| a card built on another | a tangram that uses the other | `{ type: tangram, tangram: std_light, params: { … } }` in its render |
| room for anything inside, such as a section's cards | a slot | `slots: { cards: { accepts: card } }` and `{ $slot: cards }` |
| one card per item of a list | a `list` parameter and `$each` | see [Lists and loops](/ha-tangram-studio/components/tangrams/#lists-and-loops) |

## Mistakes, and what to do instead

These come from porting a real Bubble Card dashboard card by card, which is the easy way to get
it wrong.

**One `style` block pasted into eleven lists.** Every list had
`style: { padding: 16, border_radius: 12, border_width: 1 }`. Instead, put the values in a theme
and choose it once:

```yaml
# config/tangram/themes/house.yaml
theme: house
name: House
values:
  padding: 16px
  border-radius: 12px
  border-width: 1px
```

**A colour override on every sub-button.** Twenty-seven sub-buttons each had
`color: var(--primary-text-color)`, so they would match Bubble Card. Instead, use one theme
variable, `sub-icon-color: var(--primary-text-color)`, or the shipped `bubble` theme, which
sets it.

**Two tangrams that differ by one key.** A `switch` and a `socket` tangram were the same apart from
their icon. Instead, keep one tangram and make the icon a parameter with a default:

```yaml
tangram: switch
level: card
params:
  switch: { type: entity, required: true }
  icon: { type: icon, default: mdi:toggle-switch }
render:
  type: button
  entity: { $param: switch }
  icon: { $param: icon }
  tint: true
  tap_action: { action: toggle }
```

**Sections put together by hand.** Every section repeated a heading card and the same layout.
Instead, make the section a tangram, with its title and icon as parameters and its cards as a slot
that takes any card:

```yaml
tangram: area
level: section
params:
  title: { type: string, required: true }
  icon: { type: icon }
slots:
  cards: { accepts: card }
render:
  type: section
  cards:
    - type: tangram
      tangram: std_heading
      params: { name: { $param: title }, icon: { $param: icon } }
      grid_options: { columns: 12 }
    - { $slot: cards }
```

and on the dashboard:

```yaml
sections:
  - strategy:
      type: custom:tangram
      tangram: area
      params: { title: Network, icon: mdi:lan }
      slots:
        cards:
          - { type: tangram, tangram: switch, params: { switch: switch.router } }
          - { type: tangram, tangram: switch, params: { switch: switch.nas, icon: mdi:nas } }
```

## The Studio says what repeats

The Studio's list of tangrams opens with a note when something on your dashboards repeats. It
points out the same look on three or more components, three or more cards that differ only in
their entity, name or icon, and tangrams of your own that differ in one value. Each line says where
it is and where it belongs instead.

## For agents, and anyone porting a dashboard

Before writing a card:

1. **Look for a tangram that already does it**, standard ones included (`std_light`, `std_media`, …).
   Use it with parameters.
2. **Before adding an option to a card, check whether another card has it.** If so, it belongs in a
   theme (a look) or a tangram (anything else).
3. **Before making a tangram, compare it with the others.** If it differs from one in a few
   values, add parameters to that one instead.
4. **Never copy a colour as a written-out value**, such as `rgb(75, 177, 254)`. Use a theme
   variable so that dark mode works (see
   [Colours in light and dark mode](/ha-tangram-studio/theming/#colours-in-light-and-dark-mode)).
5. **Make sections tangrams too**, with their content as slots.
6. **At the end, open the Studio** and clear every note about what repeats.

When porting, work from what repeats, not card by card. First list the looks, the card shapes and
the section shapes the old dashboard uses. Make a theme and the tangrams. Only then write the
dashboard as tangrams and their parameters.
