---
title: Designing a dashboard
description: The one rule of Tangram Studio, say everything once, and how to follow it from a theme down to a section.
sidebar:
  order: 2
---

Tangram Studio is for reuse. A dashboard built with it says each thing once:

- **a look** that several cards share goes in a theme, best in an
  [add-on](/ha-tangram-studio/theming/#looks-and-add-ons), which stays when you change looks;
- **a structure or a behaviour** used twice goes in a [tangram](/ha-tangram-studio/components/tangrams/);
- **whatever differs** from one use to the next is a **parameter** of that tangram;
- **a version that differs by a value or two** is a parameter too, never a second tangram that is
  nearly the same;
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
| a card built on another | a tangram that uses the other | `{ type: tangram, tangram: light, params: { … } }` in its render |
| room for anything inside, such as a section's cards | a slot | `slots: { cards: { accepts: card } }` and `{ $slot: cards }` |
| one card per item of a list | a `list` parameter and `$each` | see [Lists and loops](/ha-tangram-studio/components/tangrams/#lists-and-loops) |

## Mistakes, and what to do instead

These come from porting a real dashboard card by card, which is the easy way to get it wrong.

**The same `style` block on every list.** Put its values in an add-on instead, and
switch it on once:

```yaml
# config/tangram/themes/house.yaml
theme: house
name: House
add_on: true
values:
  padding: 16px
  border-radius: 12px
  border-width: 1px
```

**The same colour on every sub-button.** Use one theme variable instead, such as
`sub-icon-color: var(--primary-text-color)`.

**Two tangrams that differ by one value**, such as a switch and a plug with another icon. Keep one,
and make the icon a parameter with a default:

```yaml
tangram: my_switch
level: card
params:
  entity: { type: entity, required: true }
  icon: { type: icon, default: mdi:toggle-switch }
render:
  type: button
  entity: { $param: entity }
  icon: { $param: icon }
  tint: true
  tap_action: { action: toggle }
```

A name of your own, such as `my_switch`, leaves the standard `switch` as it is. To change the
standard one everywhere, [change it in the Studio](/ha-tangram-studio/studio/#changing-a-standard-tangram).

**Sections put together by hand**, each with the same heading and layout. Make the section a tangram,
with its title and icon as parameters and its cards as a slot that takes any card:

```yaml
tangram: my_section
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
      tangram: heading
      params: { name: { $param: title }, icon: { $param: icon } }
      grid_options: { columns: 12 }
    - { $slot: cards }
```

and on the dashboard:

```yaml
sections:
  - strategy:
      type: custom:tangram
      tangram: my_section
      params: { title: Network, icon: mdi:lan }
      slots:
        cards:
          - { type: tangram, tangram: my_switch, params: { entity: switch.router } }
          - { type: tangram, tangram: my_switch, params: { entity: switch.nas, icon: mdi:nas } }
```

## The Studio says what repeats

The Studio's list of tangrams opens with a note when something on your dashboards repeats. It
points out the same look on three or more components, three or more cards that differ only in
their entity, name or icon, and tangrams of your own that differ in one value. Each line says where
it is and where it belongs instead.

## For agents, and anyone porting a dashboard

Before writing a card:

1. **Look for a tangram that already does it**, standard ones included (`light`, `media`, …).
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
