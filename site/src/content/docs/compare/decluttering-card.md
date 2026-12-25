---
title: decluttering-card
description: How Tangram Studio compares with decluttering-card, and how to move decluttering templates to tangrams.
sidebar:
  order: 2
---

[decluttering-card](https://github.com/custom-cards/decluttering-card) is the card that
[streamline-card](/ha-tangram-studio/compare/streamline-card/) was adapted from; streamline-card's
README describes it as no longer maintained. What is said here about it is from its README, read
on 2026-12-09.

## How they compare

|  | decluttering-card | Tangram Studio |
|---|---|---|
| What a template is | Any card's YAML, with `[[variable]]` replaced by text | A [tangram](/ha-tangram-studio/components/tangrams/): typed parameters, slots, and a render made of components or any card |
| Where templates live | `decluttering_templates` at the top of each dashboard's configuration | Files in `config/tangram/`, or the Studio; every dashboard sees every tangram |
| Variables | Untyped text, given in YAML | Typed and checked, with a picker for each in the card editor |
| Defaults | A `default:` list per template | A `default` per parameter, and parameters marked `required` |
| Logic | None of its own | [`when`](/ha-tangram-studio/components/common/), [values that change with the state](/ha-tangram-studio/components/common/#values-that-change-with-the-state), conditions, and Home Assistant's templates |
| Places for parts | None | [Slots](/ha-tangram-studio/components/tangrams/) |
| Templates in templates | Not documented | Tangrams use tangrams, with `$each` and `$if` |
| Sizes | A card, an element of picture-elements | A part, a card, a section, a badge |
| Editor | None documented: written as a manual card | The [Studio](/ha-tangram-studio/studio/), and an editor for every card |

Its templates live in one dashboard's configuration, so two dashboards that use the same template
each keep a copy. A tangram is kept once, for all of them.

## Using them together

A template you already have can stay in decluttering-card, and a tangram can use it for each item of a list.
Here the template draws one lamp, as it did. The tangram adds the heading, a button that turns off
every lamp in the list, and one entry in the card editor where lamps are added with a picker.

![Three lamps drawn by a decluttering-card template, with a heading over them and a button that turns them all off](/ha-tangram-studio/together/decluttering-card.png)

<!-- together: { light.sofa: { state: "on", attributes: { friendly_name: Sofa, brightness: 150, color_mode: brightness, supported_color_modes: [brightness] } }, light.shelf: { state: "off", attributes: { friendly_name: Shelf, supported_color_modes: [brightness] } }, light.window: { state: "on", attributes: { friendly_name: Window, brightness: 90, color_mode: brightness, supported_color_modes: [brightness] } } } -->

```yaml
# Your template, unchanged, in the dashboard's configuration
decluttering_templates:
  lamp:
    default:
      - icon: mdi:lightbulb
    card:
      type: tile
      entity: "[[entity]]"
      icon: "[[icon]]"
      features: [{ type: light-brightness }]
```

```yaml
# config/tangram/lamps.yaml, or pasted into the Studio's Import
tangram: lamps
level: card
params:
  name: { type: string, default: Lamps }
  lamps:
    type: list
    min: 1
    of:
      light: { type: entity, domain: light, required: true }
      icon: { type: icon, default: mdi:lightbulb }
render:
  type: group
  cards:
    - type: heading
      title: { text: { $param: name } }
    - $each: lamps
      as: lamp
      render:
        type: ha_card
        card:
          type: custom:decluttering-card
          template: lamp
          variables:
            - entity: { $item: lamp.light }
            - icon: { $item: lamp.icon }
    - type: button
      icon: mdi:lightbulb-off
      name: All off
      tap_action:
        action: perform-action
        perform_action: light.turn_off
        target: { entity_id: [{ $each: lamps, as: lamp, render: { $item: lamp.light } }] }
```

```yaml
type: custom:tangram-card
tangram: lamps
params:
  lamps:
    - { light: light.sofa, icon: mdi:floor-lamp }
    - { light: light.shelf, icon: mdi:led-strip-variant }
    - { light: light.window }
```

In the card editor, each lamp is a row, and **Add to lamps** makes the next one.

![Home Assistant's card editor open on that card: a field for the name, a row for each of three lamps, and the finished card beside them](/ha-tangram-studio/together/decluttering-card-editor.png)

The template stays in the dashboard, so the tangram draws only on dashboards that have it. The Studio
has none, and shows decluttering-card's error in the preview. To use the tangram everywhere,
[move the template](#moving-templates-over) too.

## Moving templates over

The steps are those of [moving from streamline-card](/ha-tangram-studio/compare/streamline-card/#moving-templates-over):
the same `[[variable]]` syntax, the same `default:` list, and the same choice between keeping the
card as it is in [`ha_card`](/ha-tangram-studio/components/other-cards/) and rebuilding it from
components.

```yaml
# Before, in the dashboard's configuration
decluttering_templates:
  room_button:
    default:
      - icon: mdi:sofa
    card:
      type: button
      entity: "[[entity]]"
      icon: "[[icon]]"
```

```yaml
# Before, each use
type: custom:decluttering-card
template: room_button
variables:
  - entity: light.living_room
```

```yaml
# After: config/tangram/room_button.yaml
tangram: room_button
level: card
params:
  entity: { type: entity, required: true }
  icon: { type: icon, default: mdi:sofa }
render:
  type: ha_card
  card:
    type: button
    entity: { $param: entity }
    icon: { $param: icon }
```

```yaml
# After, each use
type: custom:tangram-card
tangram: room_button
params: { entity: light.living_room }
```

Once every dashboard's uses are moved, the `decluttering_templates` block can go.
