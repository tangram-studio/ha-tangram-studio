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
  then **Paste from clipboard**): it is the tangram, with the values the preview has. **Add it by hand** has the same as YAML to **Copy**, with where it goes. A section has only that; so does a part,
  whose button is **Use in a tangram**. It says which entities are only made up, to replace with yours. The Studio never
  changes a dashboard itself.
- In the **⋮** menu: **About and uses**, with the tangram's description, its **Category** in the lists, whether it is
  [in the card picker](#in-the-card-picker), and every dashboard view and
  tangram that uses it, with what each use sets (the eye button previews the tangram as that use
  does); **YAML**, the whole tangram as text, to read or edit directly;
  **Duplicate** (a copy under another name; with **Extend** on, the copy holds
  only what you change and [follows the first](/ha-tangram-studio/components/tangrams/#extending-a-tangram)
  in the rest), **Export** (see
  [Sharing](/ha-tangram-studio/studio/#sharing)), **Back to the library's**, **Rename**, and **Delete** for a tangram the Studio made. Deleting one that is used lists the places it would
  leave with an error first.
- **Discard**, which drops the draft, and **Save**, which writes the tangram; Ctrl+S saves too. If the
  change would break a place that uses it, those places are listed first, and **Save anyway** goes
  ahead. The draft survives reloading the page, so nothing is lost before **Save**. A tangram the
  Studio cannot change, such as a link to a file elsewhere, is marked **Read-only** and has
  **Duplicate** in their place.
- **Rename** keeps the old name working for as long as anything uses it. Its **Change these
  tangrams to the new name too** changes the other tangrams that use it. Dashboards are never
  changed: the dashboards that use the old name are listed, to change by hand when you like.

## In the card picker

Home Assistant's card picker has one entry for all of Tangram Studio: **Tangram**. Pick it, and a list
opens to choose from: your tangrams, the library, and the plain parts, such as a button or a list,
each as it looks and with a search. **Change** in the card's editor opens the same list again, and
another tangram keeps what it can of the one before, such as the light. **Create section**, then
**Automatic section**, has a **Tangram** entry as well, for whole sections.

Each tangram you make also has an entry under its own name, such as **Tangram: my_light**. To choose
what is listed:

- **For all of them**, in **Settings → Devices & services → Tangram Studio → Configure**: **Show my
  tangrams in the card picker**, on at first, and **Show the library in the card picker**, off at
  first. With the library on, those your home has something for are listed: a vacuum's once there is
  a vacuum. A library tangram that you changed is still the library's.
- **For one**, in the Studio: **⋮ → About and uses → Show in the card picker**. It follows the setting
  for all until you change it here.

A tangram that is not listed is still in the **Tangram** entry. Picking an entity first, under **By
entity**, suggests the library's tangram for its kind and yours that are listed.

A new card starts with what the tangram's first use gives it. One used nowhere starts with entities
only where its inputs name a domain (**Domain**, in the input's options); the rest are for you to choose. A new
section takes the first use's inputs, not its cards.

## Building on the card

![The room tangram with a light in it selected: its options on the right, a + on its edge](/ha-tangram-studio/studio/arrange.png)

A press on the card selects a part and opens its options, instead of doing what the part does;
[**Test**](/ha-tangram-studio/studio/preview/#testing) is for that.

- **Add**: point at a part, and a **+** is on its nearer edge; it asks what to add there. On a touch
  screen the selected part has one on each side. **Add**, beside **Parts**, adds at the end, or at
  the end of the selected part where that holds others: the button then says which, such as **Add to
  Group**. Such a part also lists what it holds in its options, with an **Add** there.
- **Move**: drag a part to another place that takes it, with a line where it lands (Escape
  cancels). On a touch screen, hold it first.
- **Place it freely**: on a [canvas](/ha-tangram-studio/components/canvas/), or over a picture, a part
  stands where you let it go. An outline shows where that is, and snaps to the edges and the middle
  when you are near them. A drag gives pixels on a canvas and percent over a picture. **Where it
  stands**, in its Style, has the same in numbers, and its size; type `8` or `8%`. There is no **+**
  beside such a part: use **Add**, and drag the new part from the middle to its place.
- **Go in**: the first press selects a whole card. Another press goes to what is there inside it: a
  part, such as a sub-button, or a piece of the card itself, such as its title or its icon. The name
  of what a press would select is over it as you point.
- **Set the width**: a selected card in a section has a handle on its edge, for the section's twelve
  columns (`grid_options.columns`).
- **The buttons beside the part's name**, on the right, act on it: ⇄ **Replace with…**, **Put it in…**
  (see [growing](#growing-a-tangram)), **Duplicate** and **Remove**.

What is asked is always the same list, with a search: the parts; then
[repeats](#repeats-and-conditions) and [slots](#slots-letting-each-use-add-its-own-parts);
then the tangrams as they look, yours first and then the library. **Parts**, **Yours**
and **Library** show one of these alone.

Anywhere else, parts go into lists (a section's cards, a button's sub-buttons, a slot), which make
room for each of them. A press on any copy a repeat has made selects the part it is made from, and on the card
the whole repeat moves as one. So does what a slot makes.

## Parts

![The card, with its parts under it as a short list and the inputs below them](/ha-tangram-studio/studio/parts.png)

**Parts**, under the card, always in the same place, lists what the card is made of. Pressing one selects it, the handle
before it drags it, and the bin after it removes it; **Undo** brings it back. Whatever is done on the card can be done from here with the keyboard: the **⋮**
beside the title of the options adds before, after and inside the part, moves it, duplicates it and
removes it.

- A repeat is a line of its own, such as **For each of lights**, with its parts under it (see
  [repeats and conditions](#repeats-and-conditions)).
- A part that is there only on some uses says so beside its name, such as **if climate is given**. Press
  that to change it.
- One with a condition says when it is there, such as **while sunny**. Put parts that come and go together
  on a [canvas](/ha-tangram-studio/components/canvas/) of their own, and give that one the condition.
- A part that holds others has an arrow at its end, which folds them away. A drawing, a canvas with nothing
  but shapes in it, is folded at first. Give a shape or such a canvas a **Name**, such as Rain, and the list
  calls it that.
- A place that each use fills is labelled **filled in by each use** (see
  [slots](#slots-letting-each-use-add-its-own-parts)).
- Small parts that belong to one card, such as a button's sub-buttons, are in that card's options.

## Inputs

**Inputs**, under the parts, lists what each use fills in: the tangram's inputs and slots. The value
beside one is what the card above is drawn with. Press an input to open it on the right: **In the
preview** tries another value, for the preview only, and under it are its name, type, default and
whether it is required, the options it sets, and **Remove**. **Add** makes a new one.

The outermost part, such as the section of a room, has all the inputs in one form at the top of its
options, to try several together. A tangram
opens with what its first use gives it, also where that use is inside another tangram; one used
nowhere, or for an entity that is not in this house, opens on its first variant. What nothing gives,
the Studio picks. Where nothing in this house fits, it asks you to pick one.

## Growing a tangram

![The Put it in menu of a button that is the whole tangram: a group, a stack, a section, tabs or a pop-up](/ha-tangram-studio/studio/grow.png)

A tangram grows from any of its parts, the outermost one too:

- the **+** above or below it puts something next to it. If nothing holds the two yet, a group is
  made around them;
- **Put it in…** puts it in a group, a stack, a canvas, a section, tabs or a pop-up, whichever can hold
  it, or in a repeat.
  A plain group gives its cards to the section or the stack around it, so nothing is held twice;
- **Replace with…** puts another part or one of your tangrams in its place, and keeps the entity,
  the texts and the parts inside where the new one takes them.

What the tangram asks each use for stays: a card with inputs keeps them inside the group or the
section made around it.

**A saved tangram stays as it is when you go on around it.** Add a heading above a button you have
saved, and the editor continues in a new tangram, with the saved button used in it. Dashboards that
use the button do not change, and the new one gets its own name when you save it. Beside its title is
what it was made from, and **Undo** goes back there.

**Any part can be used again.** In the **⋮** menu of a part, **Make it a tangram** gives it a name of
its own. A tangram that is used here says so above its options: **Open it** goes into it, to change it
everywhere, and **separate it** turns it into ordinary parts, which no longer follow it.

**Going into a tangram and back stays in the editor.** The way there is at the top, such as
`my_section › my_button`; press a step to go back. Each keeps its changes and its undo. The preview
shows them together, and **Save…** lists every changed one, to save at once.

## The options

![The options of the selected part, in boxes: its text, its icon, its controls and what a press does](/ha-tangram-studio/studio/inspector.png)

The options are titled with where the part sits (**Section › Pop-up › light**; press a step to go
to it), and are in two tabs:

**Options** has a box for each thing about the part:

- **Text**, **Icon** and **Controls**: what it says, its icon, and a button's slider, menu, sub-buttons
  and the like. A box named after the part, such as **Button**, has what only its kind has. The cards of a
  section or a group are in [**Parts**](#parts), under the card.
- **When pressed**: what a tap, a hold and a double tap do, on the part and on its icon.
- **Shown when**: whether it is **Hidden**, and the
  [conditions](/ha-tangram-studio/components/common/#conditions) it is shown under.
- **Changes when**: its [rules](#rules-options-that-change).
- **Repeat**: whether it is drawn once, or [for each of several](#repeats-and-conditions).

**Style** is how it looks: colours, layout, animation, sizes. **Theme** says which look the part
has, and opens to choose another, with the
[add-ons](/ha-tangram-studio/theming/#how-they-combine) on top of it. Under it are the same
[settings](/ha-tangram-studio/theme-variables/) as on the Themes page, for this part and everything in it: the
groups the part draws itself with come first, and **More, for what is inside it** shows the rest. A
tangram used inside another has its theme and style too. A card in a section also has its **size in
the section** here: its width, such as **Half**, and its height, which is that of its content until
you choose a number of rows. The width can also be dragged on the preview.

To change one piece of a part, press the part on the card and then the piece, or press its name at the
top of **Style**, such as **Icon**, **Title** or **Value**. Both tabs then have only what shapes that
piece. **Whole part** brings the rest back.

A bar and a number, such as 2 / 4, say how many of a box's options are set, and a line before an option
that it is. The buttons after the search leave only what is set, and open or close every box.

One line has one option. An option without a value of its own shows, in grey, what it does without
one: **The entity's icon**. A line that opens, such as **Slider**, says what is set in it while it is
closed.

- **Show 5 more**, at the end of a box, adds the lines that are seldom needed.
- Press the name of an option to read what it does, or F1 while you are in it.
- **Find an option** looks for one in every box, by its name or by what you call it: `hide` finds
  **Shown when**.
- Where another option leaves one without effect, the line says **Not used** and why, with **Clear**.

### Rules: options that change

A part can look or act differently while something holds: while it is narrow, while its light is on, on
a phone. Each such case is a rule:

- **Add a rule**, in the **Changes when** box, adds the first: narrower or wider than the part is now, or
  any other [condition](/ha-tangram-studio/components/common/#conditions). The rules are then in a row
  under the part's name, and the plus after them adds the next.
- **Always** is what the part has when no rule holds.
- **Narrower than 160 px**, or whatever the rule waits for, shows the same options as that rule has
  them, and what you change there changes only then. The card above is drawn as if the rule held, so
  there is no need to make it narrow first. An option the rule changes has a line beside it, and a
  button that leaves it as it always is.

With a rule chosen, **This rule applies when** says what it waits for, to change it there, and the bin
after the rules drops it. Several rules can hold at once; the last one
wins, and their order is in the **Changes when** box of **Always**. The list of parts says how many rules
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

### Repeats

A repeat is a part like any other. It has a line of its own under **Parts**, holds one or more parts, and
can stand inside another.

![A tangram that fills itself with what is in an area: a repeat over the kinds, and in it a repeat over the entities of each kind](/ha-tangram-studio/studio/repeats.png)

**Add** starts one empty: **Repeat by a filter** or **Repeat over a list**. **Put it in…** puts one
around a part that is there, and the **Repeat** box of any part does the same. **Add**, in the options of
the repeat, adds the next part inside it, and in the list of parts anything can be dragged in or out. A
part added to a repeat is about the entity or item it is drawn for from the start.

The **Repeat** box says what it is drawn for:

- **For each entity that fits**: every entity that fits a [filter](/ha-tangram-studio/components/filters/)
  while the card is drawn, such as the lights that are on. **Add filter** has the domain, the area, the
  state and the rest, one line each, and the order and how many at most. How many fit now is said
  beside it.
- **For each of** a list input, or **For each of a new list**, which is then filled in under **Inputs**
  and by each use. In the part, the link beside an option can set it by the item: each button then has
  its own light. **Only where** keeps the items that have a value in a field, such as those of one room.
- **For each item of an attribute**, in a list of rows: a row for each item of a list that an entity has,
  such as a shopping list.
- **One of** a list draws the part once, for the item that an input names: the titles of all your
  sections in one list, and each card says which it is. It is there once a list has fields, and **If none
  is found** says so on the card or shows nothing.

**Heading** is a part before what the repeat makes, there only while it makes something, and **If there
are none** is what stands there otherwise.

A repeat stands in a list. For a card that is one part, such as a single button, the group around it is
made for you. The part then shows the entity it is drawn for, and an input that only gave it one is
removed.

A part alone in a repeat has the same **Repeat** box among its own options. **Once** there ends the
repeat and keeps the part. **Take the repeat away, keep what is in it**, in the **⋮** of the repeat, does so
for several.

**Make it a tangram** works on a repeat as on any part. What it uses from outside, such as
the list or the area, becomes the new tangram's inputs. So a repeat made once, such as "the lights
that are on in an area", can be used wherever you like, with an area of its own.

### Conditions

A condition is a setting of the part it is on: **Show if**, in the part's **Shown when** box. It takes an
input, or **A new switch is on**. The part is left out where a use does not give the input, or has the
switch off. In a repeat it can ask for a field of the item too, such as a room's lights.

The condition is a label beside the part under **Parts**, and goes wherever the part does: dragged,
duplicated, removed, or made a tangram. For several parts under one condition, put them in a group and
set it on the group. A repeat and a slot can have one too.

### Inside an option

The same can be done inside an option. A condition has **Repeat for each** and **Show if** in its own
form, for a card shown while every light of a list is on, and an action's targets have **Each of a
list**, for a tap that switches them all.

They are [`$each`, `$find` and `$if`](/ha-tangram-studio/components/tangrams/#lists-and-loops) in YAML.

## Slots: letting each use add its own parts

A slot is a place in a list of parts where each use adds parts of its own, such as an extra
sub-button. Add **Slot for each use** where it belongs, and name it in its options. Each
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
