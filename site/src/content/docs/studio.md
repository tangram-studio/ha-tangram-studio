---
title: The Studio
description: Every part of the panel in Home Assistant where tangrams are built, tried and shared.
sidebar:
  order: 3
---

The Studio is **Tangram Studio** in Home Assistant's sidebar, for administrators. It is where
tangrams are made, tried against your own entities and made-up states, and shared. This page is the
reference; [Make your first tangram](/ha-tangram-studio/first-tangram/) goes through it once, step
by step. The words used here (tangram, part, parameter, slot, variant) are explained in
[Getting started](/ha-tangram-studio/getting-started/#words-used-here).

## The list of tangrams

![The Studio's list of tangrams: tabs for Tangrams, Themes and Compatibility, a search box, New tangram, filters by level, and a card per tangram drawn as it looks](/ha-tangram-studio/studio/list.png)

The Studio opens on every tangram it knows, each drawn as it looks, with the file it is in and how
many times it is used. Each is drawn with what its first use gives it, slots too; one used nowhere, with its
first variant, or else with entities the Studio picks from this house. The tabs at the top (at the
bottom on a phone) are **Tangrams**, [**Themes**](#themes) and **Compatibility**. Above the list:

- **Search** finds a tangram by its name, file or description; **All**, **Sections**, **Cards** and **Parts**
  show one [level](/ha-tangram-studio/getting-started/#words-used-here) at a time.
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

## The editor

![The editor on a wide screen: the structure on the left, the preview in the middle, the selected part's options on the right](/ha-tangram-studio/studio/editor.png)

On a wide screen the editor has three panes: the **structure** on the left, the **preview** in the
middle and the **options** of the selected part on the right. The tangram's file is named beside
its title. The bar above them has:

- **Save**, which writes the tangram. If the change would break a place that uses it, those places
  are listed first, and **Save anyway** goes ahead. A tangram the Studio cannot change, such as a
  link to a file elsewhere, is marked **Read-only** and has **Duplicate** in its place.
- **Discard**, **Undo** and **Redo**, for the draft. The draft survives reloading the page, so
  nothing is lost before **Save**.
- **Build**, **About and uses** and **YAML**, the page's views. **About and uses** has the
  tangram's description and level, and every dashboard view and tangram that uses it, with what
  each use sets; the eye button previews the tangram as that use does. **YAML** is the whole
  tangram as text, to read or edit directly. On a phone these two are in the **⋮** menu.
- **Use on a dashboard**: the YAML that puts the tangram on a dashboard, as a card, a section or a
  part, with the preview's parameters, to **Copy**, and where it goes. It says which entities are only
  made up, to replace with yours. The Studio never changes a dashboard itself.
- **In the card picker**, every tangram of yours has an entry, and so does each standard one your
  home has something for: **Tangram: vacuum** is there once there is a vacuum. **Tangram** alone
  holds them all. Picking an entity first suggests the tangrams made for its kind. A new card
  starts with what the tangram's first use gives it.
  One used nowhere starts with entities only where its parameters name a domain (**Only these
  domains**); the rest are for you to choose. A new section takes the first use's parameters, not
  its cards.
- In the **⋮** menu: **Duplicate** (a copy under another name; with **Extend** on, the copy holds
  only what you change and [follows the first](/ha-tangram-studio/components/tangrams/#extending-a-tangram)
  in the rest), **Export** (see
  [Sharing](#sharing)), **Back to standard**, **Rename**, and **Delete** for a tangram the Studio made. Deleting one that is used lists the places it would
  leave with an error first.
- **Rename** keeps the old name working for as long as anything uses it. Its **Change these
  tangrams to the new name too** changes the other tangrams that use it. Dashboards are never
  changed: the dashboards that use the old name are listed, to change by hand when you like.

### Changing a standard tangram

Open `light` and change it as you would one of your own: another icon, a parameter more, rounder
corners. After **Save**, every light card follows, and so does the `room` that holds some.

Only what you changed is stored. The rest keeps coming from the standard tangram, so a release that
improves it improves yours too. **Changed from the standard**, at the end of the structure, lists each
change with a button to put it back; **Back to standard** in the **⋮** menu puts them all back.
Both are steps to undo, and take effect with **Save**.

The original stays as `std_light`, untouched: name it on a dashboard for a card that must not follow
your changes. To have both kinds, leave `light` alone and **Duplicate** it instead. If you had a
tangram called `light` already, yours keeps the name, and the standard one is listed as `std_light`.

### The structure

![The structure pane: the component and its parts as a tree, the parameters and slots](/ha-tangram-studio/studio/structure.png)

The **component** at the top is the tangram's card (or section, or part), with its parts below it
as a tree: a button's sub-buttons, a list's rows, a section's cards. Pressing one selects it, and
its options open on the right.

- **Add** beside a list of parts adds one: a component, one of your tangrams, or **Slot, filled in
  by each use** (see [slots](#slots-letting-each-use-add-its-own-parts)).
- The handle beside a part drags it to another place in the tree.
- **Parameters** lists what each use sets, with its type; **Add** makes a new one. Pressing one
  opens it on the right: its name, type, default and whether it is required, the options it sets,
  and **Remove**.
- **Slots** lists the places where each use adds parts of its own.

### The options

![The options of the selected part, on its Actions tab: tap, hold and double-tap actions, and the same for the icon](/ha-tangram-studio/studio/inspector.png)

The right pane is titled with where the part sits (**Button › Sub-button 2**), and edits it in four
tabs, as Home Assistant's own card editors do:

- **General**: what it shows: its entity, name, icon, picture, and what it holds (a button's
  slider, its text).
- **Actions**: what a tap, a hold and a double tap do, on the part and on its icon.
- **Conditions**: when the part is shown at all, and options that change while conditions hold.
  The conditions are edited in Home Assistant's own editor, as in a card's Visibility tab, except
  where a parameter or the part's own entity is involved (see
  [conditions](/ha-tangram-studio/components/common/#conditions)).
- **Look**: how it looks: colours, layout, animation, sizes. Every part has its **theme** here,
  chosen from this library's looks and Home Assistant's themes (or any name typed in), the
  [add-ons](/ha-tangram-studio/theming/#looks-and-add-ons) on top of it, each on or off, and its
  **style**, every [theme variable](/ha-tangram-studio/theming/) in the Theming page's groups, for
  this part and everything in it. A tangram used inside another has its theme and style too, under
  its parameters. A card in a section also has its **size in the section** here, in Home
  Assistant's own editor, as in a card's Layout tab.

A button's **card features** are edited in Home Assistant's own features editor, as in a tile card,
and an option holding a template in its template editor.

The ⇄ button beside the title of the tangram's own component changes what kind it is. The link
beside an option, shown when the pointer is on its row, makes it a parameter (see
[parameters](#parameters-letting-each-use-choose)); an option a parameter sets always shows it. **YAML of this part**, at the
bottom, is the part alone as text.

### The preview

The preview draws the tangram as a dashboard does, with your entities' real states. What a press
does depends on **Demo** and **Live**, one switch for the whole Studio:

- **Demo**, the default: the preview works on its own copies of the entities. Pressing a light
  turns the copy on, and a line under the preview says what Home Assistant would have been asked to
  do. Nothing reaches Home Assistant: no action, no page change, no link. **Back to the real
  states** drops the copies.
- **Live**: pressing really does what it says, and the light turns on. The preview is outlined in
  red and marked **Live**. Entities with a made-up state still stay in the preview.

A card that a dashboard would hide right now, by its `visibility` or its `hidden` option, is still
drawn in the preview, so it can be edited: it is outlined with dashes and marked **Hidden**, with
the reason. Home Assistant's dashboard editor shows it the same way.

A [variant](#variants-the-cases-to-check) is always a demo, and so are the small previews in the
list of tangrams and on the Themes page. The switch is kept in the browser. Above the preview:

- The width menu: **Half**, **Section** and **Wide** set the width it is drawn at.
  **Changes only at this width** makes the options changed from then on apply at that width only
  (see
  [a different look at each width](/ha-tangram-studio/components/tangrams/#a-different-look-at-each-width)).
- **Look** opens the Home Assistant theme, the tangram theme, the add-ons on top of it, and
  **Light** and **Dark**, which
  change how the preview is drawn, not the dashboard's. Where every view the tangram is on has the
  same Home Assistant theme (`theme:` on the view), the preview starts in it, **Its views' theme**,
  as the dashboard draws it; **This page's theme** shows it in the Studio's own.
- **Arrange** (the ✥ button) turns the preview into a builder (see [Arranging](#arranging-in-the-preview)).
- **Demo** or **Live**, red when live, is the switch described above, and the ↺ button goes back
  to the real states.
- The **variant** menu shows the tangram with **No variant**, one of its
  [variants](#variants-the-cases-to-check), or **All at once**, side by side. **Add a variant**
  saves what the preview shows now as a variant, the values of the first use included; **Update** and **Remove** change the one shown.

The preview stays in view; under it, in two tabs:

- **Try it with** gives the parameters values to draw with: which light, which name. A tangram
  opens with what its first use gives it, also where that use is inside another tangram; one used
  nowhere, or for an entity that is not in this house, opens on its first variant. What nothing
  gives, the Studio picks, and marks **Picked for the preview**. Where nothing in this house fits a
  parameter, the preview asks you to pick one.
- **Entity states** shows any entity the preview uses as unavailable, unknown, missing, with a
  long name or value, or in a state you make up, and **Make up an entity** adds one that does not
  exist. Only the preview sees these; pressing a part with a made-up state does not reach Home
  Assistant. Unavailable keeps only what Home Assistant keeps for an unavailable entity, such as
  its name, icon and unit. A long name shows where a card uses the entity's own name, not where a
  parameter gives it one.

![The preview with the light shown as unavailable, and the Entity states tab below it](/ha-tangram-studio/studio/states.png)

## Parameters: letting each use choose

A parameter is a value each use of the tangram sets, such as which light, or which name. To make
one, press the link beside the option in the options pane and pick **Let each use set it (new
parameter)**. The option then reads "set by" the parameter, and the parameter is listed under
**Parameters** in the structure. To set it back to one value for every use, pick **The same in
every use**.

A dashboard gives the parameters by name:

```yaml
type: custom:tangram-card
tangram: my_light
params: { entity: light.kitchen, name: Kitchen }
```

## Slots: letting each use add its own parts

A slot is a place in a list of parts where each use adds parts of its own, such as an extra
sub-button. Pick **Add → Slot, filled in by each use** in the list it belongs in, and name it. Each
use then fills it:

```yaml
type: custom:tangram-card
tangram: my_light
params: { entity: light.kitchen }
slots:
  extra:
    - icon: mdi:timer-outline
      tap_action: { action: more-info }
```

## Variants: the cases to check

A variant is a named case kept with the tangram: values for its parameters and slots, and made-up
states, such as "Off" or "Unavailable". To make one, set the preview up as you want it (**Try it
with**, **Entity states**), pick **Add a variant** in the variant menu and name it. The variant menu then shows it
again at any time.

**All at once** shows every variant side by side, as many to a row as fit, to check a change
against all of them in one look:

![Every variant of a light card at once: Dimmed, White, Colour, On or off only, Off](/ha-tangram-studio/studio/variants.png)

The [examples](/ha-tangram-studio/examples/) on this site are drawn from the variants of the
tangrams they show.

## Arranging in the preview

![Arranging: a palette of parts above the preview, and the card selected with an outline](/ha-tangram-studio/studio/arrange.png)

With **Arrange** on, the preview is a builder instead of a dashboard:

- a press selects a card, whatever is under the pointer, and opens its options instead of doing what
  it does; a double press selects the part inside it, such as a sub-button, and the card's other
  parts then take a single press;
- a drag moves the card, or the part selected inside it, to another place that takes it, with a line
  where it lands (Escape cancels);
- the palette above the preview has parts to drag in, and **Tangrams** your own tangrams;
- a selected card in a section has a handle on its edge that sets how wide it is, in the section's
  twelve columns (`grid_options.columns`).

Parts go into lists (a button's sub-buttons, a section's cards, a slot); there is no free
positioning. What `$each`, `$if` or a slot makes is selected and moved as one, within its own list.
The structure does all of this from the keyboard too.
Press **Arrange** again to use the preview as a dashboard.
It arranges one preview: with every variant shown at once, it goes to the one last shown.

## Themes

![The Themes page: the shipped themes, Pill shown, its values in Both, Light and Dark columns beside its preview](/ha-tangram-studio/studio/themes.png)

The **Themes** tab opens the themes: named sets of colours, sizes and corners for
every tangram card (see [Theming](/ha-tangram-studio/theming/#themes)). Five ship with Tangram
Studio: **Tile** (Home Assistant's tile look, and what you get without a theme), **Block** (grey
cards with slightly rounded corners, filled with each entity's own colour), **Pill** (the same
colours on pill cards), **Bubble** (modelled on Bubble Card's look, with its
blue accent), and **High contrast**, an add-on that goes on top of any of them.

- One theme is always shown: the page opens on the one in use for every card, or on **Tile**
  when none is. Pressing another theme shows it, which changes nothing else.
- **Use everywhere** on a look uses it for every tangram card, and that look says **In use**. A
  card's own `theme:` replaces it on that card.
- **On everywhere** on an add-on switches it on or off for every tangram card. It stays on when
  another look is used, and is on top of a card's own look too.
- **In use**, above the themes, names the look and the add-ons that are on. **Use none everywhere**
  stops them all. Each change offers **Undo** for a few seconds.
- A theme shown has its values for each [theme variable](/ha-tangram-studio/theming/), named with
  what it is by default,
  in **Both** modes or only **Light** or **Dark**, with a preview in it, in light or dark mode, as
  you type. **Goes on top of another theme** makes it an
  [add-on](/ha-tangram-studio/theming/#looks-and-add-ons), which changes only what it lists and
  keeps the rest of the theme a card already has; its preview is drawn on top of the look shown before
  it. Add-ons are listed under the looks, and those that are on show in every preview. The preview shows every variable: parts in made-up states that draw each one, a few
  once a menu, the volume panel or the pop-up is opened, or the Press button pointed at, as their
  captions say.
- **New theme** starts an empty one and **Duplicate** copies one; the Studio keeps them in Home
  Assistant's storage. **Save**, **Discard** and **Delete** work as for tangrams. A value that CSS
  would not take, such as `16` without its unit, is marked, and **Save** goes to it. A shipped
  theme, or one in a file in `config/tangram/themes/`, is changed only by duplicating it.

In the editor, **Look** above the preview shows it in another theme of this library's, or in none.
Each add-on is a button there, on or off on top of any of them; one that is on everywhere starts on.

## Sharing

![The Export dialog: the tangram as YAML, without this house's entity ids, with Copy and Download](/ha-tangram-studio/studio/export.png)

**Export** gives the tangram, and every tangram it uses, as YAML to **Copy** or **Download**. It
leaves out the entity ids of your house: each one becomes a parameter or a placeholder, and the
variants get made-up entities such as `light.example_1`.

**Import**, on the list of tangrams, reads such YAML. Whoever imports it picks their own entities
for the placeholders; tangrams they already have unchanged are skipped, and one that differs is
replaced or renamed, as they choose. A card's YAML is not a tangram, and Import says so; a tangram
whose cards would show an error says which before it is imported.

## On a phone or a narrow window

![The editor on a phone: one pane at a time, with Structure, Preview and Options in a bar at the bottom](/ha-tangram-studio/studio/phone.png)

In a narrower window the editor shows the preview beside one panel, with **Structure** and
**Options** tabs. On a phone it shows one pane at a time, with **Structure**, **Preview** and
**Options** in a bar at the bottom; picking a part in the structure opens its options. **Use on a
dashboard** becomes an icon, and **About and uses** and **YAML** move into the ⋮ menu.
