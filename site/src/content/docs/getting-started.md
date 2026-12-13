---
title: Getting started
description: Installing the integration, opening the Studio, and putting a first card on a dashboard.
sidebar:
  order: 1
---

<script type="module" src="/ha-tangram-studio/live/live.js"></script>

:::caution[Early version]
Tangram Studio is at an early version, 0.x. Until 1.0, versions are 0.MAJOR.MINOR, as
[semantic versioning](https://semver.org/) shifted one place, with no patch number: a release that
raises MAJOR (0.2.3 to 0.3.0) can break what works today, an option renamed or removed or a default
changed, and its notes say what to change; one that raises MINOR (0.2.3 to 0.2.4) never does. From
1.0, nothing is removed without warning: an option on its way out keeps working for at least one
more major version, and the card says so in its editor and in the browser's console. It is
installed from the Home Assistant Marketplace by link; it is not in the Marketplace's own list yet.
:::

## What it is

One Home Assistant integration, `tangram_studio`, which also serves the cards and the Studio panel.
It supports Home Assistant 2026.10 and later.

## Words used here

- **Component**: one of the building blocks, such as a [button](/ha-tangram-studio/components/button/),
  a [list](/ha-tangram-studio/components/list/) or a [badge](/ha-tangram-studio/components/badge/).
  The **parts** of a component are the components inside it: a button's sub-buttons, a list's rows.
- **Card**: a component that stands on a dashboard on its own. Each card has an editor in Home
  Assistant's dashboard editor.
- **Tangram**: a blueprint made of components, with a name. Every place that uses it follows when it
  changes. A place that uses one is an **instance**.
- **Level**: how big a tangram is. A **primitive** is a part, such as a sub-button; a **card** is a
  whole card; a **section** is a group of cards and their layout.
- **Parameter**: a value each instance gives, such as which light. A **slot** is a place where an
  instance puts parts of its own, such as an extra sub-button.
- **Variant**: a named case kept with a tangram, such as "Off" or "Unavailable", with made-up
  states. The Studio shows it, and the [examples](/ha-tangram-studio/examples/) on this site are
  drawn from them.

## Installing it

It needs Home Assistant 2026.10 or later, and the Marketplace connected to a GitHub account
(**Connect GitHub**), which adding a repository by link needs. On 2026.10, which came before the
Marketplace, add it the same way in HACS instead: **HACS → ⋮ → Custom repositories**,
`tangram-studio/ha-tangram-studio`, type **Integration**.

1. Open
   [Tangram Studio in your Marketplace](https://my.home-assistant.io/redirect/marketplace_repository/?owner=tangram-studio&repository=ha-tangram-studio&category=integration).
   The Marketplace offers to add it as a custom repository first. Or add
   `tangram-studio/ha-tangram-studio` yourself, under **Add from link**.
2. **Install** it. A first install needs no restart.
3. **Set it up** from the dialog the Marketplace opens next, or later under **Settings → Devices &
   services → Add integration → Tangram Studio**. There is nothing to fill in.

To install a newer or an earlier version without waiting for the Marketplace to notice it, use
**Install another version** in the three-dots menu of its page in the Marketplace, which reads the
versions from GitHub there and then. Over a version that is running, Home Assistant asks for a
restart, under **Settings → Repairs**.

After that restart, a dashboard left open in a browser or the app reloads itself once, so it never
draws the new version's cards with the old one's code. This works from 0.2.3 on: a page that was
opened before 0.2.3 needs refreshing by hand once.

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

Then use it on a dashboard by name, giving its parameters:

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

Some come ready-made: the standard tangrams ship with the integration, one for each common kind of
device, and work at once, `tangram: std_light` with `params: { light: light.kitchen }`. Each has a
page under [Examples](/ha-tangram-studio/examples/) with its parameters. To change one, duplicate it
in the Studio.

The [Studio](/ha-tangram-studio/studio/) page goes through the editor step by step, with pictures;
how tangrams, parameters and slots work is in [Tangrams](/ha-tangram-studio/components/tangrams/).

Before building a whole dashboard, read [Designing a dashboard](/ha-tangram-studio/designing/): say
each look once in a theme, each card shape once in a tangram, and each difference as a parameter.

Coming from another library? [Bubble Card](/ha-tangram-studio/compare/bubble-card/),
[Mushroom](/ha-tangram-studio/compare/mushroom/),
[streamline-card](/ha-tangram-studio/compare/streamline-card/) and
[decluttering-card](/ha-tangram-studio/compare/decluttering-card/) each have a page comparing them
with Tangram Studio, with a guide to moving over.

## When Home Assistant updates

Home Assistant promises custom cards only part of its frontend. Where Tangram Studio uses more,
such as Home Assistant's own pickers in its editors or the way its dialogs open, it goes through an
**adapter**: one place that checks the part is there and, where it is not, falls back in one stated
way, such as a plain text field in place of a picker. A card never stops drawing because of one.

- The Studio's **Compatibility** page lists every adapter, what it relies on, what uses it, its
  fallback, and whether it holds on your Home Assistant now.
- Every change to Tangram Studio is checked in a real Home Assistant, on the latest release, the
  one before and the oldest supported: that every adapter holds, and that the cards still measure
  as Home Assistant's own.

**Which releases.** Home Assistant 2026.10 and every release after it are supported: a problem on
any of them is a bug.

## Going back to an earlier version

Use **Install another version** in the three-dots menu of Tangram Studio's page in the Marketplace,
pick the version, and restart when Home Assistant asks. Your tangrams, themes and dashboards stay as
they are. An earlier version does not know options added after it, and says so on the card that
uses one; across a 0.MAJOR release, read its notes first.

## Removing it

1. **Keep your tangrams**, if you may want them again: in the Studio, **Export** each one (it
   brings every tangram it uses) and download it. Tangrams written as files in `config/tangram/`
   stay where they are.
2. **Take Tangram Studio's cards off your dashboards** first, or replace them. Once the
   integration is gone, a card it drew shows Home Assistant's "Custom element doesn't exist" error
   in its place.
3. To have what you made in the Studio deleted with it (its tangrams, themes and aliases), open
   **Settings → Devices & services → Tangram Studio → Configure** and turn on **Delete what was
   made in the Studio when the integration is removed**. Left off, they are kept, and installing it
   again picks them up as they were.
4. Under **Settings → Devices & services → Tangram Studio**, **Delete** the integration, then
   remove it in the Marketplace, and restart Home Assistant.

Tangram files are never deleted: the `config/tangram/` folder stays until you delete it.
