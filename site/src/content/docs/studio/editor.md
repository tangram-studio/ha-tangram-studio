---
title: The editor
description: How the Studio builds a tangram on its card, with the options of each part, its inputs and its slots.
sidebar:
  order: 2
---

![The editor: the card on the left with its parts and inputs under it, the selected part's options on the right](/ha-tangram-studio/studio/editor.png)

The **card** is on the left, as wide as on a dashboard, with its **parts** and its **inputs** under
it. The **options** of the selected part have the rest of the page. The tangram's file is named
beside its title.

## The bar above

The bar has:

- **Undo** and **Redo**, for the draft. Ctrl+Z and Ctrl+Shift+Z (or Ctrl+Y) do the same,
  but in a text field, where they are for what you type.
- **Use on a dashboard**: choose a dashboard and press **Open the dashboard**. It opens for editing;
  add a card where you want it, and press **Paste card** (in Home Assistant 2026.10, **By card** and
  then **Paste from clipboard**): it is the tangram, with the values the preview has. **Add it by hand** has the same as YAML to **Copy**, as a section and a part always do,
  with where it goes. It says which entities are only made up, to replace with yours. The Studio never
  changes a dashboard itself.
- **In the card picker**, every tangram of yours has an entry, and so does each standard one your
  home has something for: **Tangram: vacuum** is there once there is a vacuum. **Tangram** alone
  holds them all. Picking an entity first suggests the tangrams made for its kind. A new card
  starts with what the tangram's first use gives it.
  One used nowhere starts with entities only where its inputs name a domain (**Only these
  domains**); the rest are for you to choose. A new section takes the first use's inputs, not
  its cards.
- In the **⋮** menu: **About and uses**, with the tangram's description and every dashboard view and
  tangram that uses it, with what each use sets (the eye button previews the tangram as that use
  does); **YAML**, the whole tangram as text, to read or edit directly;
  **Duplicate** (a copy under another name; with **Extend** on, the copy holds
  only what you change and [follows the first](/ha-tangram-studio/components/tangrams/#extending-a-tangram)
  in the rest), **Export** (see
  [Sharing](/ha-tangram-studio/studio/#sharing)), **Back to standard**, **Rename**, and **Delete** for a tangram the Studio made. Deleting one that is used lists the places it would
  leave with an error first.
- **Discard**, which drops the draft, and **Save**, which writes the tangram; Ctrl+S saves too. If the
  change would break a place that uses it, those places are listed first, and **Save anyway** goes
  ahead. The draft survives reloading the page, so nothing is lost before **Save**. A tangram the
  Studio cannot change, such as a link to a file elsewhere, is marked **Read-only** and has
  **Duplicate** in their place.
- **Rename** keeps the old name working for as long as anything uses it. Its **Change these
  tangrams to the new name too** changes the other tangrams that use it. Dashboards are never
  changed: the dashboards that use the old name are listed, to change by hand when you like.

## Building on the card

![The room tangram with a light in it selected: its options on the right, a + on its edge and a row of buttons above the card](/ha-tangram-studio/studio/arrange.png)

A press on the card selects a part and opens its options, instead of doing what the part does;
[**Test**](/ha-tangram-studio/studio/preview/#testing) is for that.

- **Add**: point at a part, and a **+** is on its nearer edge; it asks what to add there. On a touch
  screen the selected part has one on each side. **Add** under the card adds at the end, or at the end
  of the selected part where that holds others: the button then says which, such as **Add to Group**.
- **Move**: drag a part to another place that takes it, with a line where it lands (Escape
  cancels). On a touch screen, hold it first.
- **Go in**: a press selects a whole card, and a double press the part inside it, such as a
  sub-button. The card's other parts then take a single press.
- **Set the width**: a selected card in a section has a handle on its edge, for the section's twelve
  columns (`grid_options.columns`).
- **The buttons above the card** act on the selected part: ⇄ **Replace with…**, **Duplicate**,
  **Put in…** (see [growing](#growing-a-tangram)) and **Remove**.

What is asked is always the same list, with a search: the components, your tangrams and the standard
ones, and, where each use can decide, a **Slot**, a **repeat** or a **condition**.

Parts go into lists (a section's cards, a button's sub-buttons, a slot); there is no free
positioning. What a repeat draws is one part: a press on any of its copies selects it, and it moves
as one. So does what a slot makes.

## Parts

![The card, with its parts under it as a short list and the inputs below them](/ha-tangram-studio/studio/parts.png)

**Parts**, under the card, lists what the card is made of. Pressing one selects it, the handle
before it drags it, and the bin after it removes it; **Undo** brings it back. Whatever is done on the card can be done from here with the keyboard: the **⋮**
beside the title of the options adds before, after and inside the part, moves it, duplicates it and
removes it.

- A part that is repeated, or shown only if an input is given, has a label that says so, such as
  **for each of lights** (see [repeats and conditions](#repeats-and-conditions)).
- A place that each use fills is labelled **filled in by each use** (see
  [slots](#slots-letting-each-use-add-its-own-parts)).
- Small parts that belong to one card, such as a button's sub-buttons, are in that card's options.

## Inputs

**Inputs** lists what each use fills in: the tangram's inputs and slots. The value beside one is
what the card above is drawn with; press it to try another. It is for the preview only. A tangram
opens with what its first use gives it, also where that use is inside another tangram; one used
nowhere, or for an entity that is not in this house, opens on its first variant. What nothing gives,
the Studio picks. Where nothing in this house fits, it asks you to pick one.

Pressing an input's name opens it on the right: its name, type, default and whether it is required,
the options it sets, and **Remove**. The **+** makes a new one.

## Growing a tangram

![The Put in menu of a button that is the whole tangram: a group, a stack, a section, tabs or a pop-up](/ha-tangram-studio/studio/grow.png)

A tangram grows from any of its parts, the outermost one too:

- the **+** above or below it puts something next to it. If nothing holds the two yet, a group is
  made around them;
- **Put in…** puts it in a group, a stack, a section, tabs or a pop-up, whichever can hold it.
  A plain group gives its cards to the section or the stack around it, so nothing is held twice;
- **Replace with…** puts another part or one of your tangrams in its place, and keeps the entity,
  the texts and the parts inside where the new one takes them.

What the tangram asks each use for stays: a card with inputs keeps them inside the group or the
section made around it.

**A saved tangram stays as it is when you go on around it.** Add a heading above a button you have
saved, and the editor continues in a new tangram, with the saved button used in it. Dashboards that
use the button do not change, and the new one gets its own name when you save it.

**Any part can be used again.** In the **⋮** menu of a part, **Make it a tangram** gives it a name of
its own. A tangram that is used here says so above its options: **Open it** goes into it, to change it
everywhere, and **separate it** turns it into ordinary parts, which no longer follow it.

**Going into a tangram and back stays in the editor.** The way there is at the top, such as
`my_section › my_button`; press a step to go back. Each keeps its changes and its undo. The preview
shows them together, and **Save…** lists every changed one, to save at once.

## The options

![The options of the selected part, on its Actions tab: tap, hold and double-tap actions, and the same for the icon](/ha-tangram-studio/studio/inspector.png)

The options are titled with where the part sits (**Section › Pop-up › light**; press a step to go
to it), and are in tabs, as in Home Assistant's own card editors:

- **General**: its **Text**, its **Icon**, what only this kind of part has, and its **Controls**: a
  button's slider, menu, sub-buttons and the like, always in that order. **Repeat** is at the end (see
  [repeats and conditions](#repeats-and-conditions)). The cards of a section or a group are in
  [**Parts**](#parts), under the card.
- **Actions**: what a tap, a hold and a double tap do, on the part and on its icon.
- **Conditions**: when the part is shown: **Hidden**, **Show if** an input is given, and **Show when**
  its [conditions](/ha-tangram-studio/components/common/#conditions) hold. The order of its
  [rules](#rules-options-that-change) is here too.
- **Appearance**: how it looks: colours, layout, animation, sizes. **Theme** says which look the part
  has, and opens to choose another, with the
  [add-ons](/ha-tangram-studio/theming/#how-they-combine) on top of it. **Style** has the same
  [settings](/ha-tangram-studio/theming/) as the Themes page, for this part and everything in it: the
  groups the part draws itself with come first, and **More, for what is inside it** shows the rest. A
  tangram used inside another has its theme and style too. A card in a section also has its **size in
  the section** here: its width, such as **Half**, and its height, which is that of its content until
  you choose a number of rows. The width can also be dragged on the preview.

One line has one option. An option without a value of its own shows, in grey, what it does without
one: **The entity's icon**. A line that opens, such as **Slider**, says what is set in it while it is
closed.

- **More**, at the end, names what is seldom needed. Pressing a name adds its line.
- Press the name of an option to read what it does, or F1 while you are in it.
- **Find an option** looks for one in all tabs, by its name or by what you call it: `hide` finds
  **Show when**.
- Where another option leaves one without effect, the line says **Not used** and why, with **Clear**.

### Rules: options that change

A part can look or act differently while something holds: while it is narrow, while its light is on, on
a phone. Each such case is a rule, in the row under the part's name:

- **Change when**, on a part without rules, adds the first: narrower or wider than the part is now, or
  any other [condition](/ha-tangram-studio/components/common/#conditions). The plus after the rules adds
  the next.
- **Always** is what the part has when no rule holds.
- **Narrower than 160 px**, or whatever the rule waits for, shows the same tabs as that rule has
  them, and what you change there changes only then. The card above is drawn as if the rule held, so
  there is no need to make it narrow first. An option the rule changes has a line beside it, and a
  button that leaves it as it always is.

**Edit when it applies**, in the **⋮** after the rules, changes what a rule waits for, and **Remove this
rule** drops it. Several rules can hold at once; the last one
wins, and their order is on the **Conditions** tab of **Always**. The list of parts says how many rules
each part has.

A tangram inside this one has a field for each of its inputs and a list for each of its slots,
however deep it goes. Another card is chosen and edited in Home
Assistant's own card picker and editors.

An option can be one value, **Change with the state** or be **A template**: the button beside it,
shown when the pointer is on its row, says which.

A button's **card features** are edited in Home Assistant's own features editor, as in a tile card.

The **⋮** beside the title of a part has what adds before, after and inside it, **Move up**, **Move down**, **Duplicate**, **Remove**,
**Move to** each other list that takes the part, and **Make it a tangram**, which turns it into a
tangram of its own, used here and wherever you like. **YAML of this part** is the part alone as text.

The link
beside an option, shown when the pointer is on its row, chooses what sets it: one value, one for each
state, a template, or an input (see [inputs](#inputs-letting-each-use-choose)). An option an
input sets shows that input in place of its value.

## Inputs: letting each use choose

An input is a value each use of the tangram sets, such as which light, or which name. To make
one, press the link beside the option and pick **Let each use set it (a new
input)**. The option then reads **Input: name**, and the input is listed under
[**Inputs**](#inputs). To set it back to one value for every use, pick **One value**, or
**The same in every use** where it is more than one, such as a list.

An action, or another card, can have an input for a part of it, such as the entity it acts on:
**Each value**, under it, lists them, each with its link.

A dashboard gives the inputs by name:

```yaml
type: custom:tangram-card
tangram: my_light
params: { entity: light.kitchen, name: Kitchen }
```

## Repeats and conditions

A part can be drawn once for each light, or only if an input is given, such as a tab for the heating
where there is some.

**Repeat**, at the end of a part's **General** tab, says **Drawn once** until you choose:

- **For each of** a list input, or **For each of a new list**, which is then filled in under **Inputs**
  and by each use. In the part, the link beside an option can set it by the item: each button then has
  its own light. **Only where** keeps the items that have a value in a field, such as those of one room.
- **For each entity that fits**: every entity that fits a [filter](/ha-tangram-studio/components/filters/)
  while the card is drawn, such as the lights that are on. **Add filter** has the domain, the area, the
  state and the rest, one line each, and the order and how many at most. How many fit now is said
  beside it. The part can be any card, sub-button, row or badge, or one of your tangrams.
- **For each item of an attribute**, in a list of rows: a row for each item of a list that an entity has,
  such as a shopping list.
- **One of** a list draws the part once, for the item that an input names: the titles of all your
  sections in one list, and each card says which it is. It is there once a list has fields, and **If none
  is found** says so on the card or shows nothing.

What it needs is on the lines under it. **Drawn once** ends the repeat and keeps the part. A list can
hold several repeats, beside parts that are always there.

**Show if**, on the **Conditions** tab, takes an input, or **A new switch is on**. The part is left out
where a use does not give it, or has the switch off. In a repeated part it can ask for a field of the
item too, such as a room's lights.

The label beside the part's title says either on every tab, and goes to its line. The list of what to
add starts one empty, with **Repeat, for each item of a list** and **Only if an input is given**.

The same can be done inside an option. A condition has **Repeat for each** and **Show if** in its own
form, for a card shown while every light of a list is on, and an action's targets have **Each of a
list**, for a tap that switches them all.

They are [`$each`, `$find` and `$if`](/ha-tangram-studio/components/tangrams/#lists-and-loops) in YAML.

## Slots: letting each use add its own parts

A slot is a place in a list of parts where each use adds parts of its own, such as an extra
sub-button. Add **Slot, filled in by each use** where it belongs, and name it in its options. Each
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
