---
title: button-card
description: How Tangram Studio compares with button-card, and how to move its buttons and templates to Tangram Studio.
sidebar:
  order: 3.5
---

[button-card](https://github.com/custom-cards/button-card) is one card that can be made into nearly any
button, with CSS and JavaScript in its configuration, and templates to share it. What is said here about
button-card is from the documentation of its version 7.1.1, read on 2026-12-23.

## How they compare

|  | button-card | Tangram Studio |
|---|---|---|
| What it is | One card, `custom:button-card`, with fields of your own in it, other cards too | [Components](/ha-tangram-studio/components/) that fit inside one another, and [standard tangrams](/ha-tangram-studio/examples/) made of them |
| Reuse | Templates, merged over one another and under the card's own options | [Tangrams](/ha-tangram-studio/components/tangrams/) with typed parameters and slots; a tangram can [extend](/ha-tangram-studio/components/tangrams/#extending-a-tangram) another |
| Where templates live | `button_card_templates` in each dashboard, or YAML files at an address, listed in each dashboard | The Studio, or files in `config/tangram/`; every dashboard sees every tangram |
| Variables | `variables`, untyped, read by JavaScript | Parameters: an entity of given domains, a number between limits, a colour. Checked, with a picker for each in the card editor |
| Logic | JavaScript in `[[[ ]]]`, in nearly every option | No JavaScript: [`when`](/ha-tangram-studio/components/common/#values-that-change-with-the-state), values that change with the state, conditions, and Home Assistant's templates in any value |
| Look | CSS for each element, in `styles`, and a CSS grid for the layout | [Themes](/ha-tangram-studio/theming/) for every card or one, and `style` on one part. No CSS rules of your own |
| Building and trying | Written in YAML | An editor for every card, and the [Studio](/ha-tangram-studio/studio/), with variants in made-up states |
| Age | Years, with a large community | New, at 0.x |

**Where button-card is the better fit:** a layout or an animation that only CSS of your own can make,
logic that needs JavaScript, or what Tangram Studio has no counterpart for: a password or PIN of the
card's own (`protect`), separate actions for press and release, several actions in a row,
tooltips, a spinner while something runs.

You need not choose for every card: a button-card can go [inside a tangram](#a-template-as-it-is), and
gain parameters with pickers, variants and one definition for every dashboard.

## Using them together

What button-card draws with CSS and JavaScript of your own can be kept, and given what it lacks:
typed parameters with a picker each, one definition for every dashboard, and
[variants](/ha-tangram-studio/studio/preview/#variants-the-cases-to-check), so that you see it at every
load without waiting for the washing machine.

Here button-card draws a ring that fills with the power an appliance takes. `variables` hands the
tangram's parameters to its JavaScript.

![Three appliances, each with a ring round its icon that fills with the power it takes: one green, one red, one empty](/ha-tangram-studio/together/button-card.png)

<!-- together: { sensor.washer_power: { state: "640", attributes: { friendly_name: Washer, unit_of_measurement: W, device_class: power } }, sensor.oven_power: { state: "2700", attributes: { friendly_name: Oven, unit_of_measurement: W, device_class: power } }, sensor.dryer_power: { state: "0", attributes: { friendly_name: Dryer, unit_of_measurement: W, device_class: power } } } -->

```yaml
# config/tangram/power_rings.yaml, or pasted into the Studio's Import
tangram: power_rings
level: card
description: A ring for each appliance, filled with the power it takes.
params:
  appliances:
    type: list
    min: 1
    of:
      power: { type: entity, domain: sensor, required: true }
      name: { type: string }
      icon: { type: icon, default: mdi:power-plug }
      most: { type: number, min: 1, default: 2000, description: "The power, in W, of a full ring" }
render:
  type: group
  cards:
    - $each: appliances
      as: one
      render:
        type: ha_card
        grid_options: { columns: 4, rows: auto }
        card:
          type: custom:button-card
          entity: { $item: one.power }
          name: { $item: one.name }
          icon: { $item: one.icon }
          show_state: true
          variables: { most: { $item: one.most } }
          styles:
            card: [{ padding: 12px }]
            img_cell:
              - width: 64px
              - height: 64px
              - border-radius: 50%
              - background: |
                  [[[
                    const part = Math.min(100, (100 * entity.state) / variables.most);
                    const color = part > 80 ? 'var(--error-color)' : 'var(--success-color)';
                    return `radial-gradient(closest-side, var(--card-background-color) 82%, transparent 84%),
                      conic-gradient(${color} ${part}%, var(--divider-color) 0)`;
                  ]]]
variants:
  Nothing on:
    params: { appliances: [{ power: sensor.demo_washer, name: Washer, icon: mdi:washing-machine }] }
    states: { sensor.demo_washer: { state: "0", attributes: { unit_of_measurement: W } } }
  At its most:
    params: { appliances: [{ power: sensor.demo_washer, name: Washer, icon: mdi:washing-machine }] }
    states: { sensor.demo_washer: { state: "2300", attributes: { unit_of_measurement: W } } }
```

```yaml
type: custom:tangram-card
tangram: power_rings
params:
  appliances:
    - { power: sensor.washer_power, name: Washer, icon: mdi:washing-machine }
    - { power: sensor.oven_power, name: Oven, icon: mdi:stove, most: 3000 }
    - { power: sensor.dryer_power, name: Dryer, icon: mdi:tumble-dryer }
```

In the card editor, each appliance is a row, and **Add to appliances** makes the next one. Nobody who
uses it sees the CSS or the JavaScript.

![Home Assistant's card editor open on that card: a row for each of three appliances, a button that adds one, and the three rings beside them](/ha-tangram-studio/together/button-card-editor.png)

Inside the card, `${ }` is JavaScript's own: only `{ $param: }`, `{ $item: }` and a `${name}` that
names a parameter are the tangram's. So do not name a parameter as a variable of the JavaScript.

## Moving buttons over

For a light, a switch or a sensor, start with its
[standard tangram](/ha-tangram-studio/examples/), which needs only the entity. Where a card needs more,
write a [button](/ha-tangram-studio/components/button/).

| button-card | [`custom:tangram-button`](/ha-tangram-studio/components/button/) |
|---|---|
| `entity`, `name`, `icon`, `show_icon` | The same names |
| `show_name: false` | `title: false` |
| `show_state` | `subtitle`: the state unless set; `false` hides it |
| `label`, `show_last_changed` | One more item in `subtitle`: `[state, { text: Upstairs }]`, `[state, last_changed]` |
| `state_display` | `subtitle: { map: { "on": Open, "off": Shut } }` |
| `show_entity_picture` | `picture: true` |
| `color` | `color`, in every state, faded while the entity is off. For one state only, `{ map: { "on": orange }, default: disabled }` |
| `color_type: card` | `tint: true`, as strong as the theme says; `contrast: true` for text that stays readable on it |
| `layout: vertical` and the others | `layout`: `vertical`, `horizontal` or `icon` |
| `rotate`, a blinking style | `icon_animation`: `spin`, `blink`, `pulse` or `shake` |
| `tap_action`, `hold_action`, `double_tap_action`, `icon_tap_action` and its kin | The same names, with Home Assistant's own actions |
| `confirmation` | `confirmation` in the action, as on Home Assistant's own cards |
| `state`, a list of values with an icon, a colour and styles | A [value that changes with the state](/ha-tangram-studio/components/common/#values-that-change-with-the-state) for one option, `when` for several at once |
| `operator: ">"` and the others | A [condition](/ha-tangram-studio/components/common/#conditions) in `when`, such as `numeric_state` with `above` |
| `custom_fields` | [Sub-buttons](/ha-tangram-studio/components/sub-button/), beside the text or in `bottom`; `icon_badge` for a mark on the icon; a [stack](/ha-tangram-studio/components/stack/) for a card of several parts |
| `lock` | `disabled` in a `when`, or a `confirmation`. For a real lock's own code, `ask_code: true` |
| `hidden` | `hidden`, or `visibility` with conditions |
| `styles` | The theme, or `style` with [theme variables](/ha-tangram-studio/theming/): `style: { border_radius: 28, title_size: 16 }` |
| `show_live_stream` | A [picture](/ha-tangram-studio/components/picture/) with `camera_view: live` |
| `[[[ states['sensor.x'].state ]]]` | `{ state: sensor.x }` in a line of text, or a [template](/ha-tangram-studio/components/common/#templates) |
| `protect`, `press_action`, `release_action`, `multi-actions`, `javascript`, `tooltip`, `spinner`, `update_timer` | No counterpart. For several actions in a row, call a script |

```yaml
# Before
type: custom:button-card
entity: binary_sensor.washer
name: Washer
show_state: true
show_last_changed: true
layout: icon_name_state2nd
state:
  - value: "on"
    icon: mdi:washing-machine
    color: orange
    state_display: Running
  - value: "off"
    icon: mdi:washing-machine-off
    state_display: Ready
```

```yaml
# After
type: custom:tangram-button
entity: binary_sensor.washer
name: Washer
icon: { map: { "on": mdi:washing-machine }, default: mdi:washing-machine-off }
color: { map: { "on": orange }, default: disabled }
subtitle: [{ map: { "on": Running, "off": Ready } }, last_changed]
```

## Moving templates over

A template becomes a tangram. What cards set in `variables` becomes its parameters; what they override
one by one becomes parameters too, each with the template's value as its default.

```yaml
# Before, at the top of the dashboard
button_card_templates:
  appliance:
    variables:
      power: sensor.none
    show_label: true
    label: "[[[ return states[variables.power].state + ' W' ]]]"
    icon: mdi:power-plug
```

```yaml
# After, as config/tangram/appliance_button.yaml, or pasted into the Studio's Import
tangram: appliance_button
level: card
params:
  entity: { type: entity, required: true }
  power: { type: entity, domain: sensor, required: true }
  icon: { type: icon, default: mdi:power-plug }
render:
  type: button
  entity: { $param: entity }
  icon: { $param: icon }
  subtitle: [state, { state: { $param: power } }]
```

```yaml
# Before
type: custom:button-card
template: appliance
entity: switch.kettle
variables: { power: sensor.kettle_power }
```

```yaml
# After
type: custom:tangram-card
tangram: appliance_button
params: { entity: switch.kettle, power: sensor.kettle_power }
```

- **A template on a template** (`template: header` inside another) is a tangram that
  [extends](/ha-tangram-studio/components/tangrams/#extending-a-tangram) another. It extends one; what
  several templates add on the side, such as a colour, belongs in a
  [theme](/ha-tangram-studio/theming/#themes).
- **A card in `custom_fields`** is a part, or a [slot](/ha-tangram-studio/components/tangrams/) where
  each use puts its own.

### A template as it is

To keep a button-card just as it draws today, put it in a tangram whole. `[[[ ]]]` works as before, and
parameters take the place of `variables`:

```yaml
tangram: my_button_card
level: card
params:
  entity: { type: entity, required: true }
render:
  type: ha_card
  card:
    type: custom:button-card
    entity: { $param: entity }
    name: "[[[ return entity.state === 'on' ? 'Running' : 'Ready' ]]]"
```

A `template:` in it still needs its `button_card_templates` on the dashboard, so copy what that
template holds into the tangram. See
[Any card in a tangram](/ha-tangram-studio/components/tangrams/#any-card-in-a-tangram).
