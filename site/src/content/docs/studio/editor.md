---
title: The editor
description: How the Studio shows a tangram, with its structure, the options of each part, its parameters and its slots.
sidebar:
  order: 2
---

![The editor on a wide screen: the structure on the left, the preview in the middle, the selected part's options on the right](/ha-tangram-studio/studio/editor.png)

On a wide screen the editor has three panes: the **structure** on the left, the **preview** in the
middle and the **options** of the selected part on the right. The tangram's file is named beside
its title.

## The bar above

The bar above the panes has:

- **Save**, which writes the tangram. If the change would break a place that uses it, those places
  are listed first, and **Save anyway** goes ahead. A tangram the Studio cannot change, such as a
  link to a file elsewhere, is marked **Read-only** and has **Duplicate** in its place.
- **Discard**, **Undo** and **Redo**, for the draft. Ctrl+Z and Ctrl+Shift+Z (or Ctrl+Y) do the same,
  but in a text field, where they are for what you type, and Ctrl+S saves. The draft survives reloading
  the page, so nothing is lost before **Save**.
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
  [Sharing](/ha-tangram-studio/studio/#sharing)), **Back to standard**, **Rename**, and **Delete** for a tangram the Studio made. Deleting one that is used lists the places it would
  leave with an error first.
- **Rename** keeps the old name working for as long as anything uses it. Its **Change these
  tangrams to the new name too** changes the other tangrams that use it. Dashboards are never
  changed: the dashboards that use the old name are listed, to change by hand when you like.

## The structure

![The structure pane: the component and its parts as a tree, the parameters and slots](/ha-tangram-studio/studio/structure.png)

The **component** at the top is the tangram's card (or section, or part), with its parts below it
as a tree: a button's sub-buttons, a list's rows, a section's cards. Pressing one selects it, and
its options open on the right.

- **Add** beside a list of parts adds one: a component, one of your tangrams, **Slot, filled in
  by each use** (see [slots](#slots-letting-each-use-add-its-own-parts)), or a
  [repeat or a condition](#repeats-and-conditions).
- A part that is repeated, or shown only if a parameter is given, stands under a line that says so,
  such as **For each light in lights**.
- The handle beside a part drags it to another place in the tree.
- **Parameters** lists what each use sets, with its type; **Add** makes a new one. Pressing one
  opens it on the right: its name, type, default and whether it is required, the options it sets,
  and **Remove**.
- **Slots** lists the places where each use adds parts of its own.

## The options

![The options of the selected part, on its Actions tab: tap, hold and double-tap actions, and the same for the icon](/ha-tangram-studio/studio/inspector.png)

The right pane is titled with where the part sits (**Button › Sub-button 2**; press a step to go
to it), and edits it in four tabs, as Home Assistant's own card editors do:

- **General**: what it shows: its entity, name, icon, picture, and what it holds (a button's
  slider, its text).
- **Actions**: what a tap, a hold and a double tap do, on the part and on its icon.
- **Conditions**: when the part is shown at all, and options that change while conditions hold.
  The conditions are edited in Home Assistant's own editor, as in a card's Visibility tab, except
  where a parameter or the part's own entity is involved (see
  [conditions](/ha-tangram-studio/components/common/#conditions)).
- **Appearance**: how it looks: colours, layout, animation, sizes. Every part has its **theme** here,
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

## Repeats and conditions

A part can be drawn once for each item of a list, such as a button for each light, or only if a
parameter is given, such as a tab for the heating where there is some. Select the part and open
**Repeat, or show only if**:

- **Repeat for each** takes a list parameter, or **A new list**, which is then filled in under
  **Try it with** and by each use. In the part, the link beside an option can set it by the item:
  each button then has its own light.
  **Only some of them** keeps the items that have a value in a field, such as those of one room.
- **Find an item** draws the part once, for the item of a list that a parameter names: the titles of all
  your sections in one list, and each card says which it is. It is there once a list has fields, and
  **If none is found** says so on the card or shows nothing. For the outermost part it is under **For one item
  of a list**.
- **Show only if** takes a parameter, or **A new switch is on**. The part is left out where a use does
  not give it, or has the switch off. In a repeated part it can ask for a field of the item too, such as
  a room's lights.

The line above the part in the structure opens the repeat or the condition itself: another list,
what each item is called, or **Do not repeat it** and **Always show it**, which keep the part.
**Add** starts either one empty, with **Repeat, for each item of a list** and **Only if a parameter
is given**.

They are [`$each`, `$find` and `$if`](/ha-tangram-studio/components/tangrams/#lists-and-loops) in YAML. Inside
an action's targets or a list of conditions they are edited as YAML.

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
