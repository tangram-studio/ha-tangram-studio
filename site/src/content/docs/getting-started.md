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
  ready to use, and six [looks](/ha-tangram-studio/themes/).

The cards speak the language of whoever looks at them, in 20 languages and English. The Studio and the
card editors are in English only.

## Your first card

1. In a dashboard's editor, press **Add card** and pick a light.
2. Scroll the suggestions to **Community**, and choose **Tangram - light**. The card is on the dashboard.

Or start from the card: under **By card**, pick **Tangram**, and choose from everything there is, each
as it looks.

<img class="dark:sl-hidden" src="/ha-tangram-studio/studio/choose-light.png" width="1024" height="656" loading="lazy" alt="The list that opens when a Tangram card is added to a dashboard: a search, and each ready-made card as it looks" />
<img class="light:sl-hidden" src="/ha-tangram-studio/studio/choose-dark.png" width="1024" height="656" loading="lazy" alt="The list that opens when a Tangram card is added to a dashboard: a search, and each ready-made card as it looks" />

That is a **tangram**: a card with a name, to use in many places. Over forty come ready-made, for
single devices, whole rooms and more; [Examples](/ha-tangram-studio/examples/) shows them all, live. To have
every light card another way, [change `light` in the Studio](/ha-tangram-studio/studio/#changing-one-from-the-library)
once.

In YAML, the same card is:

```yaml
type: custom:tangram-card
tangram: light
params: { entity: light.kitchen }
```

## A card from parts

To put a card together yourself, add a card, pick **Tangram**, and choose **Button** under
**Parts**. Its editor has everything the button can hold. This one is a light with a second button inside it, a **sub-button**. It is live,
with a made-up kitchen light: press it.

<div><tangram-live component="{&quot;type&quot;:&quot;button&quot;,&quot;entity&quot;:&quot;light.kitchen&quot;,&quot;sub_buttons&quot;:[{&quot;icon&quot;:&quot;mdi:timer-outline&quot;,&quot;tap_action&quot;:{&quot;action&quot;:&quot;more-info&quot;}}]}" states="{&quot;light.kitchen&quot;:{&quot;state&quot;:&quot;on&quot;,&quot;attributes&quot;:{&quot;friendly_name&quot;:&quot;Kitchen&quot;,&quot;brightness&quot;:150,&quot;color_mode&quot;:&quot;color_temp&quot;,&quot;color_temp_kelvin&quot;:3000,&quot;rgb_color&quot;:[255,180,107],&quot;min_color_temp_kelvin&quot;:2000,&quot;max_color_temp_kelvin&quot;:6500,&quot;supported_color_modes&quot;:[&quot;color_temp&quot;]}}}" tangrams="/ha-tangram-studio/live/tangrams.json"></tangram-live></div>

```yaml
type: custom:tangram-button
entity: light.kitchen
sub_buttons:
  - icon: mdi:timer-outline
    tap_action: { action: more-info }
```

Every option of every component is in [Components](/ha-tangram-studio/components/).

## Your first tangram

A tangram of your own is designed once, and every card made from it follows when you change it.

1. Open **Tangram Studio** in the sidebar and press **New tangram**.
2. Press **Build your own**, then **Button**.
3. Under **Inputs**, press `entity` and pick a light for it on the right. The card is drawn with it.
4. Change what you like in the options on the right.
5. Press **Save…** and name it `my_light`.

Its entity is already an **input**: each card made from the tangram picks its own. To let
each card choose another option too, point at it, press the link that appears beside it and pick
**Let each use set it (a new input)**.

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
  a theme, a tangram and an input.
- **Change how everything looks:** [Change the look of every card](/ha-tangram-studio/change-the-look/),
  by clicking.
- **One card per room:** [A room with a pop-up](/ha-tangram-studio/room-popup/).
- **The whole house:** [A dashboard with several views](/ha-tangram-studio/several-views/).
- **A whole room at once:** a tangram such as
  [`room`](/ha-tangram-studio/examples/room/) fills a section. In a dashboard's editor,
  press **Create section**, then **Automatic section**, pick **Tangram** under **Community
  sections**, and choose `room`. One of your own is there under its name too, such as **Tangram:
  my_room**.
- **The cards you have already:** any card on a dashboard, from any library, can be
  [made a tangram](/ha-tangram-studio/studio/#from-a-card-on-a-dashboard).
- **Look something up:** [Components](/ha-tangram-studio/components/) has every option, and
  [The Studio](/ha-tangram-studio/studio/) every part of the editor.
- **Moving over** from [Bubble Card](/ha-tangram-studio/compare/bubble-card/),
  [button-card](/ha-tangram-studio/compare/button-card/),
  [Mushroom](/ha-tangram-studio/compare/mushroom/),
  [streamline-card](/ha-tangram-studio/compare/streamline-card/) or
  [decluttering-card](/ha-tangram-studio/compare/decluttering-card/).
- **Something is not right:** [Troubleshooting](/ha-tangram-studio/troubleshooting/). A word you do not
  know: the [Glossary](/ha-tangram-studio/glossary/).
- **Later:** [Updating and removing](/ha-tangram-studio/updating/).
