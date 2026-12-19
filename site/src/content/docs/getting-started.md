---
title: Getting started
description: Installing the integration, opening the Studio, and putting a first card on a dashboard.
sidebar:
  order: 1
---

<script type="module" src="/ha-tangram-studio/live/live.js"></script>

## What it is

One Home Assistant integration, `tangram_studio`, which also serves the cards and the Studio panel.
It supports Home Assistant 2026.10 and later.

## Versions

Tangram Studio follows [semantic versioning](https://semver.org/), shifted one place until 1.0:
0.MAJOR.MINOR, with no patch number. In 0.2.4, 2 is MAJOR and 4 is MINOR.

- **A MINOR release** (0.2.3 to 0.2.4) keeps what works today working: every configuration stays
  valid and does what it did. It brings new components and options, fixes and improvements, and a
  card may look a little different; its notes say so.
- **A MAJOR release** (0.2.4 to 0.3.0) can break something: an option, parameter, card type or
  command renamed or removed, a configuration that worked no longer valid, or a change in behaviour.
  Its notes say what to change.

From 1.0 it is MAJOR.MINOR.PATCH, and nothing is removed without warning: an option on its way out
keeps working, with a warning in the card editor and the browser's console, for at least one more
major version.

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

## Installing it

It needs Home Assistant 2026.10 or later. It is in the Marketplace's own list; on Home Assistant
2026.10, which came before the Marketplace, it is in HACS's.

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
- the action **Tangram Studio: Reload** (`tangram_studio.reload`), which reads the tangrams again
  after their files are changed by hand;
- the [standard tangrams](/ha-tangram-studio/examples/), `std_light` and the rest,
  ready to use, and four [themes](/ha-tangram-studio/theming/#themes).

## A first card

In a dashboard's editor, add a card and pick **Tangram button**, or write it in YAML. This one is a
light with a timer sub-button; it is drawn here by the library itself, with a made-up kitchen light,
so it can be pressed:

<div><tangram-live component="{&quot;type&quot;:&quot;button&quot;,&quot;entity&quot;:&quot;light.kitchen&quot;,&quot;sub_buttons&quot;:[{&quot;icon&quot;:&quot;mdi:timer-outline&quot;,&quot;tap_action&quot;:{&quot;action&quot;:&quot;more-info&quot;}}]}" states="{&quot;light.kitchen&quot;:{&quot;state&quot;:&quot;on&quot;,&quot;attributes&quot;:{&quot;friendly_name&quot;:&quot;Kitchen&quot;,&quot;brightness&quot;:150,&quot;color_mode&quot;:&quot;brightness&quot;,&quot;supported_color_modes&quot;:[&quot;brightness&quot;]}}}" tangrams="/ha-tangram-studio/live/tangrams.json"></tangram-live></div>

```yaml
type: custom:tangram-button
entity: light.kitchen
sub_buttons:
  - icon: mdi:timer-outline
    tap_action: { action: more-info }
```

Every option of every component is in [Components](/ha-tangram-studio/components/).

## A first tangram

A card written as above is one card in one place. A tangram is the same card given a name, so that
every dashboard that uses it changes with it. To make one:

1. Open **Tangram Studio** in the sidebar and press **New tangram**.
2. Give it a name, such as `my_light`, pick what to start from (a **Button** for one card), and
   press **Create**. The editor opens on it.
3. Its entity is already a **parameter**, named `entity`, so each dashboard picks its own. Pick a
   light under **Try it with**; the preview draws the card with it.
4. Change what you want in the options on the right. The link beside an option makes it a
   parameter too.
5. Press **Save**.

Then use it on a dashboard. In the dashboard's editor, add a card and pick **Tangram: my_light**
(each of your card-level tangrams has its own entry, searchable by name): its parameters are filled
in with a light to start from, and its editor opens. Or write it in YAML by name, giving its
parameters:

```yaml
type: custom:tangram-card
tangram: my_light
params: { entity: light.kitchen }
```

Changing `my_light` in the Studio later changes every dashboard that uses it. The Studio keeps the
tangrams it makes in Home Assistant's own storage; tangrams can also be written by hand as YAML files
in `config/tangram/`, which the Studio reads and can edit.

A tangram is not only for this library's components: any card, Home Assistant's own or a custom
one, can be made a tangram, with parameters, variants and the Studio's preview. See
[Any card in a tangram](/ha-tangram-studio/components/tangrams/#any-card-in-a-tangram).

A section-level tangram, such as `std_room`, is a whole section. In a dashboard's editor, press
**Create section**, then **Automatic section**: each of your section tangrams is listed under
**Community sections** as **Tangram:** and its name. Picking one opens the section's editor, where
you fill in its parameters and add to its slots. In YAML it is a section whose strategy is
`custom:tangram`, as in [Section](/ha-tangram-studio/components/section/).

Some come ready-made: the standard tangrams ship with the integration, one for each common kind of
device, and work at once, `tangram: std_light` with `params: { entity: light.kitchen }`. Each has a
page under [Examples](/ha-tangram-studio/examples/) with its parameters. In the dashboard's editor
they share one entry, **Tangram**, both in the card picker (starting from `std_light`) and under
**Automatic section** (starting from `std_room`): its editor picks another. To change one, duplicate
it in the Studio.

The [Studio](/ha-tangram-studio/studio/) page goes through the editor step by step, with pictures;
how tangrams, parameters and slots work is in [Tangrams](/ha-tangram-studio/components/tangrams/).

Before building a whole dashboard, read [Designing a dashboard](/ha-tangram-studio/designing/): say
each look once in a theme, each card shape once in a tangram, and each difference as a parameter.

Coming from another library? [Bubble Card](/ha-tangram-studio/compare/bubble-card/),
[Mushroom](/ha-tangram-studio/compare/mushroom/),
[streamline-card](/ha-tangram-studio/compare/streamline-card/) and
[decluttering-card](/ha-tangram-studio/compare/decluttering-card/) each have a page comparing them
with Tangram Studio, with a guide to moving over.

## Afterwards

[Updating and removing](/ha-tangram-studio/updating/) says what happens when Home Assistant
updates, how to go back to an earlier version of Tangram Studio, and how to remove it.
