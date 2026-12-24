---
title: The Studio
description: The panel in Home Assistant where tangrams are built, tried and shared.
sidebar:
  order: 1
  label: Overview
---

The Studio is **Tangram Studio** in Home Assistant's sidebar, for administrators. It is where
tangrams are made, tried against your own entities and made-up states, and shared. These pages are the
reference; [Make your first tangram](/ha-tangram-studio/first-tangram/) goes through it once, step
by step. The words used here (tangram, part, parameter, slot, variant) are explained in
the [glossary](/ha-tangram-studio/glossary/).

- This page: the list, making a tangram, changing a standard one, sharing.
- [The editor](/ha-tangram-studio/studio/editor/): the structure, the options, parameters and slots.
- [The preview](/ha-tangram-studio/studio/preview/): made-up states, variants and arranging by dragging.
- [The Themes page](/ha-tangram-studio/studio/themes/): how every card looks.

## The list of tangrams

![The Studio's list of tangrams: tabs for Tangrams, Themes and Compatibility, a search box, New tangram, filters by level, and a card per tangram drawn as it looks](/ha-tangram-studio/studio/list.png)

The Studio opens on every tangram it knows, each drawn as it looks, with the file it is in and how
many times it is used. Each is drawn with what its first use gives it, slots too; one used nowhere, with its
first variant, or else with entities the Studio picks from this house. The tabs at the top (at the
bottom on a phone) are **Tangrams**, [**Themes**](/ha-tangram-studio/studio/themes/) and **Compatibility**. Above the list:

- **Search** finds a tangram by its name, file or description; **All**, **Sections**, **Cards** and **Parts**
  show one [level](/ha-tangram-studio/glossary/) at a time.
- **New tangram** starts one (below).
- The **⋮** menu has **Import**, which reads a tangram someone shared, from pasted YAML or a file
  (see [Sharing](#sharing)), and **Reload files**, which reads `config/tangram/` again after its
  files were changed by hand.
- **Standard** shows or hides the tangrams that ship with Tangram Studio (`light`, `climate`, ...),
  each at its level and marked **Standard** until you
  [change it](#changing-a-standard-tangram).

Pressing a tangram opens it in the editor.

**Compatibility** checks, on your Home Assistant, the parts of its frontend Tangram Studio relies on
that Home Assistant does not promise to custom cards (its card helpers, card features, forms and
editors), and says what happens where one is missing. **Copy for a report** copies the list with
the versions of Tangram Studio and Home Assistant, for an issue.

When something on your dashboards repeats, a button beside the filters says how many things do;
pressing it lists what and where: the same look on three or more components, three or more cards
that differ only in their entity, name or icon, or two tangrams of your own that differ in one
value. Each belongs in a theme, a tangram or a
parameter instead; see [Designing a dashboard](/ha-tangram-studio/designing/).

## Making a new tangram

![The New tangram page: a name, then what to start from, each drawn as it would look and marked with its level](/ha-tangram-studio/studio/new.png)

**New tangram** asks for:

- a **name**. Dashboards refer to the tangram by it, so it is made of lower-case letters, digits and
  `_` (the Studio turns "Reading lamp" into `reading_lamp`);
- what to **start from**: a section, a card (a button, a list, badges, a pop-up, a nav bar, or any
  other card, Home Assistant's own included), a part, or one of your tangrams to copy.

**Create** saves it and opens the editor. Its entity is already a parameter, since that is what
nearly always differs from one place to the next.

## Changing a standard tangram

Open `light` and change it as you would one of your own: another icon, a parameter more, rounder
corners. After **Save**, every light card follows, and so does the `room` that holds some.

Only what you changed is stored. The rest keeps coming from the standard tangram, so a release that
improves it improves yours too. **Changed from the standard**, at the end of the structure, lists each
change with a button to put it back; **Back to standard** in the **⋮** menu puts them all back.
Both are steps to undo, and take effect with **Save**.

The original stays as `std_light`, untouched: name it on a dashboard for a card that must not follow
your changes. To have both kinds, leave `light` alone and **Duplicate** it instead. If you had a
tangram called `light` already, yours keeps the name, and the standard one is listed as `std_light`.

## Sharing

![The Export dialog: the tangram as YAML, without this house's entity ids, with Copy and Download](/ha-tangram-studio/studio/export.png)

**Export** gives the tangram, and every tangram it uses, as YAML to **Copy** or **Download**. It
leaves out the entity ids of your house: each one becomes a parameter or a placeholder, and the
variants get made-up entities such as `light.example_1`.

**Import**, on the list of tangrams, reads such YAML. Whoever imports it picks their own entities
for the placeholders; tangrams they already have unchanged are skipped, and one that differs is
replaced or renamed, as they choose. A card's YAML is not a tangram, and Import says so; a tangram
whose cards would show an error says which before it is imported.

A tangram from someone else can call actions, such as unlocking a door, load pictures from another
address, and read your entities in its templates. Import lists the actions it calls, the addresses
it names, its templates, and the cards in it that are not Tangram Studio's. Nothing of it is drawn
or runs until you press **Import**, so read that list first.

## On a phone or a narrow window

![The editor on a phone: one pane at a time, with Structure, Preview and Options in a bar at the bottom](/ha-tangram-studio/studio/phone.png)

In a narrower window the editor shows the preview beside one panel, with **Structure** and
**Options** tabs. On a phone it shows one pane at a time, with **Structure**, **Preview** and
**Options** in a bar at the bottom; picking a part in the structure opens its options. **Use on a
dashboard** becomes an icon, and **About and uses** and **YAML** move into the ⋮ menu.
