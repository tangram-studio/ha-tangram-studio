<p align="center">
  <img src="https://raw.githubusercontent.com/tangram-studio/ha-tangram-studio/main/custom_components/tangram_studio/brand/icon@2x.png" alt="Tangram Studio" width="128" height="128">
</p>

<h1 align="center">Tangram Studio</h1>

<p align="center">
  <strong>Dashboard cards for Home Assistant, built from small parts and reused as blueprints,<br>
  with a Studio inside Home Assistant to build and try them.</strong>
</p>

<p align="center">
  <a href="https://my.home-assistant.io/redirect/marketplace_repository/?owner=tangram-studio&repository=ha-tangram-studio&category=integration"><img src="https://my.home-assistant.io/badges/marketplace_repository.svg" alt="Open Tangram Studio in your Home Assistant Marketplace"></a>
</p>

<p align="center">
  <a href="https://tangram-studio.github.io/ha-tangram-studio/">Documentation</a> ·
  <a href="https://tangram-studio.github.io/ha-tangram-studio/getting-started/">Getting started</a> ·
  <a href="https://tangram-studio.github.io/ha-tangram-studio/examples/">Examples</a> ·
  <a href="https://tangram-studio.github.io/ha-tangram-studio/studio/">The Studio</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/tangram-studio/ha-tangram-studio/main/docs/images/showcase-dark.png">
  <img src="https://raw.githubusercontent.com/tangram-studio/ha-tangram-studio/main/docs/images/showcase-light.png" alt="A dashboard made with Tangram Studio: a living room with lights, climate, a speaker and blinds; a lock, a fan and a vacuum; and Home Assistant's own tile and weather cards beside them">
</picture>

## Works with the cards you already have

Tangram Studio does not ask you to replace anything. **Any card, Home Assistant's own or a custom
one from another library, can go inside a tangram** and gain what tangrams have: parameters with a
picker in the card editor, one definition used on every dashboard, variants with made-up states,
and the Studio's live preview. Keep your Bubble Card, Mushroom or tile cards, and make each one a
blueprint:

```yaml
# Once, as a tangram: Home Assistant's tile card, for any light
tangram: tile_light
level: card
params:
  light: { type: entity, domain: light, required: true }
render:
  type: ha_card
  card:
    type: tile
    entity: { $param: light }
    features: [{ type: light-brightness }]
```

```yaml
# Then on any dashboard, as often as you like
type: custom:tangram-card
tangram: tile_light
params: { light: light.kitchen }
```

Change `tile_light` once, and every dashboard that uses it follows. See
[Any card in a tangram](https://tangram-studio.github.io/ha-tangram-studio/components/tangrams/#any-card-in-a-tangram).

## Why Tangram Studio

- **Say it once.** A tangram is a card shape with a name, parameters and slots. Use it everywhere;
  change it in one place.
- **Ready to use.** Over twenty standard tangrams ship with it, one for each common kind of device:
  `std_light`, `std_climate`, `std_media`, `std_cover`, `std_vacuum`, a whole `std_room` and more.
- **Built from parts.** Buttons, sub-buttons, rows, lists, badges, headings, pictures, groups, tabs,
  stacks, sliders, steppers, a forecast, pop-ups and a nav bar, each a card or a part of one, each
  with an editor in Home Assistant's dashboard editor. Lists, badges and groups can show every
  entity that fits a filter.
- **A Studio inside Home Assistant.** Build a tangram from a structure tree and an inspector, see it
  at three widths, try it with made-up states, and keep its cases as variants, without touching a
  real device.
- **Themed by Home Assistant.** Colours, sizes and fonts follow your theme in light and dark, and
  every one can be set with a `--tangram-*` variable. Four themes come with it.

<p align="center">
  <img src="https://raw.githubusercontent.com/tangram-studio/ha-tangram-studio/main/site/public/studio/editor.png" alt="The Studio: a tangram's structure on the left, a live preview with made-up states in the middle, and its options on the right" width="900">
</p>

## Install

It needs **Home Assistant 2026.10 or later**.

1. Open
   [Tangram Studio in your Marketplace](https://my.home-assistant.io/redirect/marketplace_repository/?owner=tangram-studio&repository=ha-tangram-studio&category=integration),
   or add `tangram-studio/ha-tangram-studio` under **Add from link**. On 2026.10, add it in HACS
   as a custom repository of type **Integration**.
2. **Install** it, then **set it up** from the dialog that follows. There is nothing to fill in, and
   a first install needs no restart.

The cards are then on every dashboard, and **Tangram Studio** is in the sidebar for
administrators. [Getting started](https://tangram-studio.github.io/ha-tangram-studio/getting-started/)
has the details; [Updating and removing](https://tangram-studio.github.io/ha-tangram-studio/updating/)
covers new versions, going back to an earlier one, and removing it.

## A first card

A standard tangram, ready to use:

```yaml
type: custom:tangram-card
tangram: std_light
params: { light: light.kitchen }
```

Or a card of your own, from parts:

```yaml
type: custom:tangram-button
entity: light.kitchen
sub_buttons:
  - icon: mdi:timer-outline
    tap_action: { action: more-info }
```

## Coming from another library?

Each has a page comparing it with Tangram Studio, with a guide to moving over:
[Bubble Card](https://tangram-studio.github.io/ha-tangram-studio/compare/bubble-card/),
[Mushroom](https://tangram-studio.github.io/ha-tangram-studio/compare/mushroom/),
[streamline-card](https://tangram-studio.github.io/ha-tangram-studio/compare/streamline-card/) and
[decluttering-card](https://tangram-studio.github.io/ha-tangram-studio/compare/decluttering-card/).
Move one card at a time, and keep the rest as they are, inside tangrams.

## Status and versions

Tangram Studio is at an early version, 0.x. Until 1.0.0, versions are 0.MAJOR.MINOR:
[semantic versioning](https://semver.org/) shifted one place, with no patch number.

- **0.MAJOR** goes up for a release that can break what works today: an option renamed or removed,
  or a default changed. Its notes say what to change in your configuration.
- **0.x.MINOR** goes up for everything else, fixes included. It never breaks what works today.

From 1.0.0, it is MAJOR.MINOR.PATCH as usual, and nothing is removed without warning: an option on
its way out keeps working, with a warning in the card editor and the browser's console, for at
least one more major version.

## Contributing

Bug reports, ideas and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md), and the
[Code of Conduct](CODE_OF_CONDUCT.md). Security problems go privately, as
[SECURITY.md](SECURITY.md) says.

## Licence

[AGPL-3.0](LICENSE).
