---
title: Getting started
description: Installing the integration, opening the Studio, and putting a first card on a dashboard.
sidebar:
  order: 1
---

:::caution[Not released yet]
Tangram Studio will be installed from the Home Assistant Marketplace. Until it is released, it can
only be installed from the repository.
:::

## What it is

One Home Assistant integration, `tangram_studio`, which also serves the cards and the Studio panel.
It needs the latest Home Assistant release.

## Installing it from the repository

1. Build the frontend: `npm install` and `npm run build` in the repository (Node.js 26). This
   writes `custom_components/tangram_studio/frontend/`.
2. Copy `custom_components/tangram_studio/` into the `custom_components/` folder of your Home
   Assistant configuration, and restart Home Assistant.
3. Add the integration: **Settings → Devices & services → Add integration → Tangram Studio**.

The integration adds:

- the cards (`custom:tangram-button`, `custom:tangram-list`, `custom:tangram-card` and
  [the others](/ha-tangram-studio/components/)) to every dashboard;
- **Tangram Studio** in the sidebar, for administrators;
- the action **Tangram Studio: Reload** (`tangram_studio.reload`), which reads the tangrams again
  after their files are changed by hand.

## A first card

In a dashboard's editor, add a card and pick **Tangram button**, or write it in YAML:

```yaml
type: custom:tangram-button
entity: light.kitchen
sub_buttons:
  - icon: mdi:timer-outline
    tap_action: { action: more-info }
```

Every option of every component is in [Components](/ha-tangram-studio/components/).

## A first tangram

Open **Tangram Studio**, press **New tangram**, pick what to make, and build it. The Studio keeps
what it makes in Home Assistant's own storage. Tangrams can also be written as YAML files in
`config/tangram/`, which the Studio reads and can edit. A tangram is used on a dashboard by name:

```yaml
type: custom:tangram-card
tangram: my_light
params: { light: light.kitchen }
```

How tangrams, parameters and slots work is in [Tangrams](/ha-tangram-studio/components/tangrams/);
the [Studio](/ha-tangram-studio/studio/) page shows the editor.
