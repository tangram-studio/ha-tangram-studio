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
by step. The words used here (tangram, part, input, slot, variant) are explained in
the [glossary](/ha-tangram-studio/glossary/).

- This page: your tangrams and the library, making one, sharing.
- [The editor](/ha-tangram-studio/studio/editor/): building on the card, the options, inputs and slots.
- [Testing](/ha-tangram-studio/studio/preview/): pressing the card, made-up states and variants.
- [The theme editor](/ha-tangram-studio/studio/themes/): how every card looks.

## Cards, sections and parts

Every tangram is one of three, and the switch at the top says which you are looking at:

- **Cards** stand on a dashboard. This is what you will make most.
- **Sections** are a whole block of a dashboard, with several cards in it.
- **Parts** go inside your other tangrams, not on a dashboard by themselves: a power button, a
  reading, a picker. (A badge can also stand among a dashboard's own.) See [A part, made once](#a-part-made-once).

Nothing has to be set for this: a tangram is what it draws.

## Yours, and the library

![The Studio's list: on the left the chosen tangram, with its preview, inputs and uses; on the right yours, a tile for each drawn as it looks](/ha-tangram-studio/studio/list.png)

As in the editor, what you look at is on the left and what
you choose from is on the right. The tabs at the top (at the bottom on a phone) are **Tangrams** and
[**Themes**](/ha-tangram-studio/studio/themes/).

After an update, a button such as **2 newer versions** may be at the top right. It lists the ready-made
cards and themes you use that have a new version. Yours
[stay as they were](/ha-tangram-studio/updating/#your-cards-stay-as-they-were) until you take it there.

**On the right**, each tangram is drawn as it looks: as the variant it has as its
[thumbnail](/ha-tangram-studio/studio/preview/#variants-the-cases-to-check), or with what its first use gives it, slots too; one used
nowhere, with its first variant, or else with entities the Studio picks from this house. Press one to
see it on the left. The menu beside them has:

- **Yours**, there once you have one of the kind above. It holds what you make, and what you changed or
  use of the library. All of it is yours to change, rename and duplicate; what you made or changed can be deleted too.
- **Library**, a catalogue of over fifty tangrams that come with Tangram Studio, `light`, `climate`,
  `room` and the rest. It is always whole, and nothing you do changes it.

Both are sorted by what each is for, such as **Lights and switches**. One of yours made from the library is
where that one is, and another goes by the entities it takes. To put it elsewhere, open it, press
**About and uses** in the **⋮** menu and pick a **Category**, or type one of your own.

![The library: tangrams by what they are for, the chosen one on the left with Edit](/ha-tangram-studio/studio/library.png)

- **Search** finds a tangram by its name first, then by its description, the entities and rooms it is used
  for, its parts, its inputs, the dashboards it is on and its file. What people call things works too: `lamp`
  finds `light`. Where the name does not show why a tangram was found, its tile says so: "Entity: Kitchen
  lamp". A word with a slip in it finds what is close when nothing matches.
- The best match is shown on the left as you type. The up and down arrow keys go through what was found, and
  Enter opens it.
- It looks in cards, sections and parts, whichever is chosen above. The kind with the best match comes first.
- **New tangram** starts one (below).
- The **⋮** menu has **Import**, which reads a tangram someone shared, from pasted YAML or a file
  (see [Sharing](#sharing)), **Reload files**, which reads `config/tangram/` again after its
  files were changed by hand, **Repeated cards** when there are some, and **Check compatibility**
  (both below).

**On the left** is the chosen one, before you open it:

- **Edit** opens it in the editor, as a double press on its tile does. The **⋮** beside it has **Use on a
  dashboard**, **Duplicate**, **Export**, **Rename** and **Delete**, as in
  [the editor](/ha-tangram-studio/studio/editor/#the-bar-above).
- One of the library has **Use on a dashboard** beside **Edit**: nothing has to be changed or saved to use
  it, and it is not renamed or deleted.
- **Edit** on one of the library opens it too, and what you **Save** is
  [yours](#changing-one-from-the-library). From then on **Edit** opens yours, and **Duplicate** in the
  **⋮** menu starts another.
- The preview is as you use it, or as one of its variants: choose which above it, and **Light** or **Dark**.
  Presses on it change made-up states only, and a cover takes its time, as at home.
- Under it is what the tangram is for, its inputs and slots, what it is made of, and every place that uses it
  with what each one sets. The eye beside a use previews the tangram like that.

**Check compatibility** checks, on your Home Assistant, the parts of its frontend Tangram Studio relies on
that Home Assistant does not promise to custom cards (its card helpers, card features, forms and
editors). What is wrong comes first; press a line for what it is used for and what happens without it. **Copy for a report** copies the list with
the versions of Tangram Studio and Home Assistant, for an issue.

When something on your dashboards repeats, **Repeated cards** in the **⋮** menu says how many things do,
and lists what and where: the same look on three or more components, three or more cards
that differ only in their entity, name or icon, or two tangrams of your own that differ in one
value. Each belongs in a theme, a tangram or an
input instead; see [Designing a dashboard](/ha-tangram-studio/designing/).

## Making a new tangram

![The New tangram page: what to start from on the left, and the ready-made tangrams, each drawn as it looks](/ha-tangram-studio/studio/new.png)

**New tangram** shows what to start from. Choose first what you are making, a card, a section or a part,
and then from the menu:

- **Yours** and **Library**, by what each is for. What you press is copied, and the one it came from
  stays as it is.
- **Build your own** has the components to grow from, such as a button, a list or a group. Where one
  has an entity, that is already an input, since it is what nearly always differs from one place to the
  next. **Blank card**, **Blank section** and **Blank part** have nothing in them yet.
- **From a dashboard** shows the cards of your dashboards to [start from one](#from-a-card-on-a-dashboard).
- [**Import**](#sharing) reads one that someone shared.

The search box looks in **Yours**, **Library** and **Build your own**, for cards, sections and parts alike.

Nothing is saved, and no name is asked for, until you press **Save…** in the editor. Dashboards refer
to the tangram by its name, so it is made of lower-case letters, digits and `_` (the Studio turns
"Reading lamp" into `reading_lamp`). Leaving before that asks whether to save it or discard it. One
that was left open, by reloading the page for example, is listed under **Not saved yet** for as long
as the browser's tab is open.

What you start with does not decide what it becomes: a button can
[grow](/ha-tangram-studio/studio/editor/#growing-a-tangram) into a whole section.

## A part, made once

A part is for what you would otherwise build again in every card. The library's `power` is one: a button
that switches what you give it. Give it a **lock** too, and while that child lock is on, a single tap does
nothing and a double tap switches it. That is a few settings to get right, once.

A button can then hold it among its sub-buttons, and so can a row of a list, a heading, a stack or a
canvas. The library's `sockets` is a button with a `power` for each outlet and, if you give it a lock, a
`child_lock` at the end. To put one in a button of yours:

1. Open its tangram in the editor, and press the button to select it.
2. In its options, under **Controls**, press **Add** beside **Sub-buttons**, and pick `power`.
3. Give it its entity and its lock.

Do the same in the next card. Each use has its own entity, lock, icon and colour; change `power`, and
every card that holds it follows.

To make one of your own, press **New tangram**, then **Parts**. Start from one of the library's, or press
**Build your own** and then **Blank part**. A part you have already built inside a card has **Make it a
tangram** in its **⋮** menu.

## From a card on a dashboard

Any card can be made a tangram, Home Assistant's own and those of other libraries too. Press **New
tangram**, then **From a dashboard**, and pick the card. It opens in the editor as it looks on the
dashboard, and:

- its entity is an input, everywhere the card names it, and so is its name or title;
- a card from another library is edited in its own editor, with **Each value** under it to make an input of
  any other option (see [Any card in a tangram](/ha-tangram-studio/components/tangrams/#any-card-in-a-tangram));
- its size and its **Visibility** stay with the card on the dashboard.

The dashboard does not change. Once the tangram is saved, **Use on a dashboard** gives the card to put in
the old one's place, and in that of every other card like it.

A card of Tangram Studio's own, such as a button or a list, has **Make it a tangram** at the end of its
editor on the dashboard. It asks for a name, and that card becomes the tangram's first use at once.

## Changing one from its card

The editor of a card on a dashboard says how far a change goes:

- **This card only**: its options, such as the entity, the name and the look.
- **Change light everywhere** opens `light` in the Studio, and says how many cards it changes: those
  made from it, and those with another tangram that holds or extends it.
- **Make another from it** is for some of the cards. Give it a name, such as `hall_light`: it extends
  `light`, and this card takes it. Choose it as the **Tangram** of the others you want it in.

Your dashboard is changed only by you: when you save the card.

## Changing one from the library

Press **Edit** on `light` and change it as you would any other: another icon, an input more, rounder
corners. **Save** makes it yours: a tangram called `light` that extends the library's, `std_light`. Until
then nothing is kept. After **Save**, every light card follows, and so does the light inside the library's own
`room`; **About and uses** in the **⋮** menu says which of them hold it.

Only what you changed is stored. The rest keeps coming from the library, so a release that
improves it improves yours too. **Changed from the library's**, under the inputs, lists each
change with a button to put it back; **Back to the library's** in the **⋮** menu puts them all back.
Both are steps to undo, and take effect with **Save**.

**Delete** takes it out of yours. The library's stays, and takes its place on the cards that use it, so
none is left with an error. To have two kinds of light, use **Duplicate** for the second.

The library still has its own `light` beside yours, in the Studio and in the card editor's list of
tangrams. Both are called `light`, one under **Yours** and one under **Library**; in YAML the library's is
`std_light`. A tangram of your own that was called `light` already keeps the name, and **Edit** on the
library's then starts another, with a name that you give it.

## Sharing

![The Export dialog: the tangram as YAML, without this house's entity ids, with Copy and Download](/ha-tangram-studio/studio/export.png)

**Export** gives the tangram, with every tangram it uses and every theme of your own it names, as YAML to **Copy** or **Download**. It
leaves out the entity ids of your house: each one becomes an input or a placeholder, and the
variants get made-up entities such as `light.example_1`.

A theme is shared on its own too, saved or not: **Export** in the heading, on the
[Themes page](/ha-tangram-studio/studio/themes/). It holds nothing of your house.

**Import**, on the list of tangrams and on the Themes page, reads such YAML: paste it, open its file or drop the file there.
**Add to my Studio**, on the [examples](/ha-tangram-studio/examples/) of this site, opens it with the example
filled in. Whoever imports it picks their own entities
for the placeholders; tangrams and themes they already have unchanged are skipped, and one that differs is
replaced or kept beside it, as they choose. Press a name to change it. The preview beside the YAML shows what it holds before you import it: a theme on every kind of part, as on the
Themes page, and a tangram in each of its variants. A card's YAML is not a tangram, and Import says so; a tangram
whose cards would show an error says which before it is imported.

A tangram from someone else can call actions, such as unlocking a door, load pictures from another
address, and read your entities in its templates. Import lists the actions it calls, the addresses
it names, its templates, and the cards in it that are not Tangram Studio's. One with an address, a template
or such a card is not drawn in the preview until you press **Show it**, so read that list first. A press in the
preview only changes its made-up state: it calls no action.

## On a phone

![The editor on a phone: the card with its parts and inputs, and Card and Options in a bar at the bottom](/ha-tangram-studio/studio/phone.png)

On a phone the editor shows the card or the options, with **Card** and **Options** in a bar at the
bottom. A part picked in the list of parts shows its options; one picked on the card stays there, to
go on building. While the options are open, the card stays in sight above them.
