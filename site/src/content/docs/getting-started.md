---
title: Getting started
description: Installing the integration, opening the Studio, and putting a first card on a dashboard.
sidebar:
  order: 1
---

<script type="module" src="/ha-tangram-studio/live/live.js"></script>

## Install it

Tangram Studio is one Home Assistant integration, in the Marketplace's own list. It needs Home
Assistant 2026.10 or later; on 2026.10 itself, which came before the Marketplace, it is in HACS.

<p class="marketplace">
  <a href="https://my.home-assistant.io/redirect/marketplace_repository/?owner=tangram-studio&repository=ha-tangram-studio&category=integration">
    <img
      src="https://my.home-assistant.io/badges/marketplace_repository.svg"
      alt="Open Tangram Studio in your Home Assistant Marketplace"
    />
  </a>
</p>

1. Open
   [Tangram Studio in your Marketplace](https://my.home-assistant.io/redirect/marketplace_repository/?owner=tangram-studio&repository=ha-tangram-studio&category=integration),
   or search for **Tangram Studio** in it (in HACS on 2026.10).
2. **Install** it. A first install needs no restart.
3. **Set it up** from the dialog the Marketplace opens next, or later under **Settings → Devices &
   services → Add integration → Tangram Studio**. There is nothing to fill in.

The integration adds:

- the cards (`custom:tangram-button`, `custom:tangram-list`, `custom:tangram-card` and
  [the others](/ha-tangram-studio/components/)) to every dashboard;
- **Tangram Studio** in the sidebar, for administrators;
- the action **Tangram Studio: Reload tangrams** (`tangram_studio.reload`), which reads the tangrams again
  after their files are changed by hand;
- the [standard tangrams](/ha-tangram-studio/examples/), `light` and the rest,
  ready to use, and five [themes](/ha-tangram-studio/theming/#themes).

## Your first card

In a dashboard's editor, add a card and pick **Tangram button**, or write it in YAML. This one is a
light with a second button inside it, a **sub-button**. It is live, with a made-up kitchen light:
press it.

<div><tangram-live component="{&quot;type&quot;:&quot;button&quot;,&quot;entity&quot;:&quot;light.kitchen&quot;,&quot;sub_buttons&quot;:[{&quot;icon&quot;:&quot;mdi:timer-outline&quot;,&quot;tap_action&quot;:{&quot;action&quot;:&quot;more-info&quot;}}]}" states="{&quot;light.kitchen&quot;:{&quot;state&quot;:&quot;on&quot;,&quot;attributes&quot;:{&quot;friendly_name&quot;:&quot;Kitchen&quot;,&quot;brightness&quot;:150,&quot;color_mode&quot;:&quot;color_temp&quot;,&quot;color_temp_kelvin&quot;:3000,&quot;rgb_color&quot;:[255,180,107],&quot;min_color_temp_kelvin&quot;:2000,&quot;max_color_temp_kelvin&quot;:6500,&quot;supported_color_modes&quot;:[&quot;color_temp&quot;]}}}" tangrams="/ha-tangram-studio/live/tangrams.json"></tangram-live></div>

```yaml
type: custom:tangram-button
entity: light.kitchen
sub_buttons:
  - icon: mdi:timer-outline
    tap_action: { action: more-info }
```

Every option of every component is in [Components](/ha-tangram-studio/components/).

## Use a ready-made tangram

A **tangram** is a card with a name, to use in many places. Some come ready-made, one for each
common kind of device. In a dashboard's editor, press **Add card**, pick a light, and choose
**Tangram - light** among the suggestions; under **By card** it is **Tangram: light**. Or write:

```yaml
type: custom:tangram-card
tangram: light
params: { entity: light.kitchen }
```

[Examples](/ha-tangram-studio/examples/) shows them all, live. To have every light card another
way, [change `light` in the Studio](/ha-tangram-studio/studio/#changing-a-standard-tangram) once.

## Your first tangram

A tangram of your own is designed once, and every card made from it follows when you change it.

1. Open **Tangram Studio** in the sidebar and press **New tangram**.
2. Name it `my_light`, pick **Button** to start from, and press **Create**.
3. Under **Try it with**, pick a light. The preview draws the card with it.
4. Change what you like in the options on the right.
5. Press **Save**.

Its entity is already a **parameter**: each card made from the tangram picks its own. The link beside
any other option makes that one a parameter too.

To use it, press **Add card** in a dashboard's editor and search for **Tangram: my_light**. Its
editor opens, with a light filled in to start from. Or write:

```yaml
type: custom:tangram-card
tangram: my_light
params: { entity: light.kitchen }
```

[Make your first tangram](/ha-tangram-studio/first-tangram/) goes through this with pictures, and
adds a slot and a variant.

## Where to go next

- **Build a dashboard:** [Designing a dashboard](/ha-tangram-studio/designing/) says what belongs in
  a theme, a tangram and a parameter.
- **A whole room at once:** a section-level tangram such as
  [`room`](/ha-tangram-studio/examples/room/) fills a section. In a dashboard's editor,
  press **Create section**, then **Automatic section**, and pick **Tangram: room** under **Community
  sections**. One of your own is there too, such as **Tangram: my_room**.
- **A card from another library:** any card can be made a tangram; see
  [Any card in a tangram](/ha-tangram-studio/components/tangrams/#any-card-in-a-tangram).
- **Look something up:** [Components](/ha-tangram-studio/components/) has every option, and
  [The Studio](/ha-tangram-studio/studio/) every part of the editor.
- **Moving over** from [Bubble Card](/ha-tangram-studio/compare/bubble-card/),
  [Mushroom](/ha-tangram-studio/compare/mushroom/),
  [streamline-card](/ha-tangram-studio/compare/streamline-card/) or
  [decluttering-card](/ha-tangram-studio/compare/decluttering-card/).
- **Later:** [Updating and removing](/ha-tangram-studio/updating/).

## Words used here

- **Component**: one of the building blocks, such as a [button](/ha-tangram-studio/components/button/),
  a [list](/ha-tangram-studio/components/list/) or a [badge](/ha-tangram-studio/components/badge/).
  The **parts** of a component are the components inside it: a button's sub-buttons, a list's rows.
- **Card**: a component that stands on a dashboard on its own. Each card has an editor in Home
  Assistant's dashboard editor.
- **Tangram**: a blueprint made of components, with a name. Every place that uses it follows when it
  changes. A place that uses one is an **instance**.
- **Level**: how big a tangram is. A **part** is a piece of a card, such as a sub-button; a **card** is a
  whole card; a **section** is a group of cards and their layout.
- **Parameter**: a value each instance gives, such as which light. A **slot** is a place where an
  instance puts parts of its own, such as an extra sub-button.
- **Variant**: a named case kept with a tangram, such as "Off" or "Unavailable", with made-up
  states. The Studio shows it, and the [examples](/ha-tangram-studio/examples/) on this site are
  drawn from them.
