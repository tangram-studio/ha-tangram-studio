---
title: streamline-card
description: How Tangram Studio compares with streamline-card, and how to move streamline templates to tangrams.
sidebar:
  order: 1
---

[streamline-card](https://github.com/brunosabot/streamline-card) and Tangram Studio share the idea
of defining a card once and reusing it with variables. They differ in what a template is. What is
said here about streamline-card is from its README, read on 2026-12-09.

## How they compare

|  | streamline-card | Tangram Studio |
|---|---|---|
| What a template is | Any card's YAML, with `[[variable]]` replaced by text | A [tangram](/ha-tangram-studio/components/tangrams/): typed parameters, slots, and a render made of components or any card |
| Where templates live | `streamline_templates` in each dashboard, a `streamline_templates.yaml` file, or a folder of files with `!include_dir_named` (YAML dashboards only) | Files in `config/tangram/`, or the Studio, which keeps them in Home Assistant's storage; every dashboard sees every tangram |
| Variables | Untyped text. Its editor guesses a picker from the name (`entity`, `icon`, `bool`); objects and lists are YAML-only | Typed: an entity of given domains, a number between limits, one of a list, a colour, an icon, an action, conditions, a list of items with fields of their own. Checked, with a picker for each in the card editor |
| Defaults | A `default:` list per template | A `default` per parameter, and parameters marked `required` |
| Logic | Keys ending in `_javascript` run JavaScript in the browser | No JavaScript: [`when`](/ha-tangram-studio/components/common/), [values that change with the state](/ha-tangram-studio/components/common/#values-that-change-with-the-state), conditions, and Home Assistant's own templates |
| Places for parts | None: a template is filled in as a whole | [Slots](/ha-tangram-studio/components/tangrams/), where each use puts parts of its own, such as one more sub-button |
| Templates in templates | Not documented | Tangrams use tangrams; `$each` repeats parts for each item of a list, `$if` draws a part only when a parameter is given |
| Sizes | A card, a badge, an element of picture-elements | A part, a card, a section (with `strategy: custom:tangram`), a badge |
| Trying it | Its card editor | The [Studio](/ha-tangram-studio/studio/): structure tree, inspector, a preview at three widths, and variants with made-up states such as "unavailable" |
| The cards themselves | None of its own: it wraps other cards | A [component library](/ha-tangram-studio/components/) with [themes](/ha-tangram-studio/theming/) |

**Where streamline-card is the better fit:** you want a template around a card from another library
with no change to it, or logic that needs JavaScript. Tangram Studio can hold any card too (below),
with parameters, variants and previews, but it checks the options and applies its themes only to its
own components.

## Using them together

A template you already have can stay in streamline-card, and a tangram can use it for each item of a list.
Here the template draws one lamp, as it did. The tangram adds the heading, a button that turns off
every lamp in the list, and one entry in the card editor where lamps are added with a picker.

![Three lamps drawn by a streamline-card template, with a heading over them and a button that turns them all off](/ha-tangram-studio/together/streamline-card.png)

<!-- together: { light.sofa: { state: "on", attributes: { friendly_name: Sofa, brightness: 150, color_mode: brightness, supported_color_modes: [brightness] } }, light.shelf: { state: "off", attributes: { friendly_name: Shelf, supported_color_modes: [brightness] } }, light.window: { state: "on", attributes: { friendly_name: Window, brightness: 90, color_mode: brightness, supported_color_modes: [brightness] } } } -->

```yaml
# Your template, unchanged, in the dashboard's configuration
streamline_templates:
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
          type: custom:streamline-card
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

![Home Assistant's card editor open on that card: a field for the name, a row for each of three lamps, and the finished card beside them](/ha-tangram-studio/together/streamline-card-editor.png)

The template stays in the dashboard, so the tangram draws only on dashboards that have it. The Studio
has none, and shows streamline-card's error in the preview. To use the tangram everywhere,
[move the template](#moving-templates-over) too.

## Moving templates over

You can move in two steps: first the templates as they are, wrapped, so every dashboard keeps
working; then, one at a time, each template rebuilt from Tangram Studio's components, where that
pays off.

### 1. The template as it is

A template becomes a tangram whose render is [`ha_card`](/ha-tangram-studio/components/other-cards/),
which draws any card as it is given. Each `[[variable]]` becomes a parameter, and the `default:`
list becomes the parameters' defaults. What the card gets as a tangram, and what stays the card's
own, is in [Any card in a tangram](/ha-tangram-studio/components/tangrams/#any-card-in-a-tangram).

Before, in `streamline_templates`:

```yaml
light_template:
  default:
    - icon: mdi:ceiling-light
  card:
    type: custom:bubble-card
    card_type: button
    button_type: slider
    entity: "[[entity]]"
    name: "[[name]]"
    icon: "[[icon]]"
```

After, as `config/tangram/light_template.yaml` (or pasted into a new tangram in the Studio):

```yaml
tangram: light_template
level: card
params:
  entity: { type: entity, domain: light, required: true }
  name: { type: string }
  icon: { type: icon, default: mdi:ceiling-light }
render:
  type: ha_card
  card:
    type: custom:bubble-card
    card_type: button
    button_type: slider
    entity: { $param: entity }
    name: { $param: name }
    icon: { $param: icon }
```

A parameter that is not given and has no default is left out of the card, so the card's own
default applies.

**A variable inside a longer text**, such as `icon: "mdi:[[icon]]"` or `name: "[[room]] light"`, is
written `${room}`: `name: "${room} light"`, inside `ha_card` too. See
[Parameters inside a text](/ha-tangram-studio/components/tangrams/#parameters-inside-a-text).

**Keys ending in `_javascript`** have no counterpart inside `ha_card`, which passes its card on
untouched. Rebuild those templates with components (step 2), where `when`, values that change with
the state and Home Assistant's templates do what the JavaScript did.

### 2. Each use

```yaml
# Before
type: custom:streamline-card
template: light_template
variables:
  - entity: light.kitchen
  - name: Kitchen
```

```yaml
# After
type: custom:tangram-card
tangram: light_template
params: { entity: light.kitchen, name: Kitchen }
```

`variables` is a list of single pairs; `params` is one mapping. A badge template is used as
`type: custom:tangram-badge` with the same `tangram` and `params`, and its tangram renders a
[badge](/ha-tangram-studio/components/badge/).

### 3. Rebuilt from components, where it pays off

A tangram whose render is made of this library's components is checked when it is saved, previewed
in the Studio in every state you give it, and follows the [themes](/ha-tangram-studio/theming/).
The template above, rebuilt:

```yaml
tangram: light_template
level: card
params:
  entity: { type: entity, domain: light, required: true }
  name: { type: string }
  icon: { type: icon, default: mdi:ceiling-light }
slots:
  extra: { accepts: sub_button }
render:
  type: button
  entity: { $param: entity }
  name: { $param: name }
  icon: { $param: icon }
  slider: {}
  tap_action: { action: toggle }
  sub_buttons: [{ $slot: extra }]
variants:
  "Off":
    params: { entity: light.demo }
    states: { light.demo: { state: "off" } }
```

The uses stay as they are. Moving from Bubble Card's options to these components is on the
[Bubble Card](/ha-tangram-studio/compare/bubble-card/) page.
