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

## How it works

1. **Put a card on a dashboard.** Add a card, pick a light, and choose **Tangram - light**. Over forty
   such cards come ready-made.
2. **Change it once, for all of them.** Open **Tangram Studio** in the sidebar, pick `light`, and give it
   another icon, a slider, rounder corners. Every light card you have follows.
3. **Make your own.** Start from a button, a list or a whole room, say what each use may choose, such as
   which light, and it is in the card picker like any other card.

All of it is done by clicking, with a live preview. A card made this way is called a **tangram**: a
blueprint with a name.

## Why Tangram Studio

- **Say it once.** A tangram is a card shape with a name, inputs and slots. Use it everywhere;
  change it in one place.
- **Ready to use.** Over fifty standard tangrams ship with it, one for each common kind of device:
  `light`, `climate`, `media`, `cover`, `vacuum`, a whole `room` and more. Some are for the home as a
  whole: `rooms` has a card for every room, `status_strip` says in a line how many lights are on, what
  is open and who is home, and `needs_attention` lists what is open, low or not answering. Use them as they are, or change one in the Studio: every card made from it follows, and what
  you did not change still gets better with each release.
- **Built from parts.** Buttons, sub-buttons, rows, lists, badges, headings, pictures, groups, tabs,
  stacks, sliders, steppers, a forecast, pop-ups and a nav bar, each a card or a part of one, each
  with an editor in Home Assistant's dashboard editor. Lists, badges and groups can show every
  entity that fits a filter, or every area or floor, and a text can count them.
- **A Studio inside Home Assistant.** Build a tangram on the card itself, with its options beside
  it, see it at three widths, try it with made-up states, and keep its cases as variants, without
  touching a real device.
- **Themed by Home Assistant.** Colours, sizes and fonts follow your theme in light and dark, and
  every one can be set with a `--tangram-*` variable. Six looks come with it, and
  your own changes go in an add-on that stays on whichever look you choose.

<p align="center">
  <img src="https://raw.githubusercontent.com/tangram-studio/ha-tangram-studio/main/site/public/studio/editor.png" alt="The Studio: a tangram's card on the left with its parts and inputs under it, and the selected part's options on the right" width="900">
</p>

## Install

It needs **Home Assistant 2026.10 or later**.

1. Open
   [Tangram Studio in your Marketplace](https://my.home-assistant.io/redirect/marketplace_repository/?owner=tangram-studio&repository=ha-tangram-studio&category=integration),
   or search for **Tangram Studio** in it. On 2026.10, which came before the Marketplace, search
   for it in HACS.
2. **Install** it, then **set it up** from the dialog that follows. There is nothing to fill in, and
   a first install needs no restart.

The cards are then on every dashboard, and **Tangram Studio** is in the sidebar for
administrators. [Getting started](https://tangram-studio.github.io/ha-tangram-studio/getting-started/)
has the details; [Updating and removing](https://tangram-studio.github.io/ha-tangram-studio/updating/)
covers new versions, going back to an earlier one, and removing it.

## Works with the cards you already have

Tangram Studio does not ask you to replace anything. **Any card, Home Assistant's own or a custom
one from another library, can go inside a tangram** and gain what tangrams have: inputs with a
picker in the card editor, one definition used on every dashboard, variants with made-up states,
and the Studio's live preview. Keep your Bubble Card, Mushroom or tile cards, and make each one a
blueprint:

```yaml
# Once, as a tangram: Home Assistant's tile card, for any light
tangram: tile_light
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

## In YAML

Everything can be written by hand too. A ready-made card:

```yaml
type: custom:tangram-card
tangram: light
params: { entity: light.kitchen }
```

A card of your own, from parts:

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
[button-card](https://tangram-studio.github.io/ha-tangram-studio/compare/button-card/),
[Mushroom](https://tangram-studio.github.io/ha-tangram-studio/compare/mushroom/),
[streamline-card](https://tangram-studio.github.io/ha-tangram-studio/compare/streamline-card/) and
[decluttering-card](https://tangram-studio.github.io/ha-tangram-studio/compare/decluttering-card/).
Move one card at a time, and keep the rest as they are, inside tangrams.

## Versions

Semantic versioning, shifted one place until 1.0: a 0.x.MINOR release (0.2.3 to 0.2.4) never breaks
what works today, and a 0.MAJOR release says what to change. From 1.0, what works stays until 2.0. See
[Versions](https://tangram-studio.github.io/ha-tangram-studio/updating/#until-10).

## Roadmap

After 1.0, Tangram Studio gets a **marketplace of its own**, separate from Home Assistant's: packs of
tangrams that other people made, to add to yours. A pack is sent as a pull request to one repository of
this project's, and holds no JavaScript. The best ones move into the library that ships with Tangram
Studio. Until then, share a tangram with
[**Export** in the Studio](https://tangram-studio.github.io/ha-tangram-studio/studio/#sharing); others
add it with **Import**.

## Contributing

A clear bug report, or a card you miss, helps most. See
[CONTRIBUTING.md](CONTRIBUTING.md), and the
[Code of Conduct](CODE_OF_CONDUCT.md). Security problems go privately, as
[SECURITY.md](SECURITY.md) says.

## Licence

[AGPL-3.0](LICENSE).
