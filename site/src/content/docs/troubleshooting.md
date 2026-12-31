---
title: Troubleshooting
description: What each message means, why a card can look or act otherwise than expected, and what to put in a report.
---

## Messages on a card

**"Custom element doesn't exist: tangram-…"** (or "Configuration error" on every tangram card). The
page has not loaded Tangram Studio:

1. Reload the page. In the Companion app, close the app and open it again.
2. Look under **Settings → Devices & services** for **Tangram Studio**. If it is not there, press
   **Add integration** and pick it: installing it from the Marketplace is not the whole of it.
3. After an update, restart Home Assistant if it asks for it under **Settings → Repairs**.

**"Entity not found"**. The card names an entity Home Assistant does not have, often because it was
renamed or its device removed. Edit the card and pick the entity again.

**"There is no tangram "…""**. The name is misspelt, or the tangram was deleted, or its file was not
read. Look for it in the Studio's list. If it is a file in `config/tangram/`, use **Reload files** in
the list's **⋮** menu; an error in a file is shown above the list, with the file's name.

**"It extends …, and there is no such tangram"**. What this one was made from is gone: deleted, or
renamed by a release before 1.0. Choose it in the Studio's list: **Base it on** puts another in its place
and keeps your changes, and **Delete** takes it away.

**"Input "…" is required"**. The tangram needs a value this card does not give it, such as which
light. Edit the card: what is required is marked.

**An option is not known, or not allowed here**. The card says which one, and where it is. The option
may be newer than the version you have, or belong on another
[component](/ha-tangram-studio/components/).

## "Tangram Studio was updated to …"

The page was open while a new version was installed. Press **Reload** to load it. Until then the page
keeps drawing what it had.

## A change does not show

- **In a file**: files are read when Home Assistant starts, and with **Reload files** in the Studio's
  **⋮** menu (or the action **Tangram Studio: Reload tangrams**).
- **To a tangram from the library**: a card that names the original, such as `std_light`, does not follow
  changes to `light`. Name `light` on it.
- **To a theme**: a card with a theme of its own does not follow the current look. Its theme is
  in its editor, under **Style**. [Which wins](/ha-tangram-studio/theming/#which-wins) has the order.
- **In the Studio**: a change is a draft until **Save**.

## A card is not there

- It may be hidden by its conditions: its **Visibility** in the dashboard editor, or **Shown when**
  inside the tangram. In the Studio it is drawn with dashes and marked **Hidden**, with the reason.
- A [pop-up](/ha-tangram-studio/components/pop-up/) and a
  [nav bar](/ha-tangram-studio/components/nav-bar/) take no place on the dashboard. They are drawn in
  place only while it is edited.

## A press does nothing

- **In the Studio** a press only changes the preview unless you turned **Live** on: **Last press**, on the right, says what
  would have been done. See [What a press does](/ha-tangram-studio/studio/preview/#what-a-press-does).
- **A pop-up does not open**: it opens on the page it is on, and the link to it must end in its name:
  `#kitchen` for the hash `kitchen`, capitals included.
- **A lock refuses**: it may need a code. `ask_code: true` on the button
  [asks for it](/ha-tangram-studio/components/common/#actions).
- **A slider on a button** moves with a drag along it, so that scrolling past sets nothing. With
  `activation: tap` a tap sets it too.

## The preview shows real values among made-up ones

A made-up state is known only to the preview. What Home Assistant works out itself, such as a
[template](/ha-tangram-studio/components/common/#templates), reads the real states. A graph of a
made-up sensor draws a made-up line.

## Tangram Studio is not in the sidebar

It is there for administrators only. If you are one, look in the sidebar's own settings, where pages
can be hidden: hold the title at the top of the sidebar, or use **Edit sidebar** in your profile.

## Reporting a problem

1. In the Studio, open **Check compatibility** in the **⋮** menu and press **Copy for a report**. It has the versions of
   Tangram Studio and Home Assistant, and which parts of Home Assistant's frontend were found. It
   has nothing about your home.
2. [Open an issue](https://github.com/tangram-studio/ha-tangram-studio/issues/new/choose), paste it,
   and say what you did, what you saw and what you expected. If a tangram is involved, **Export**
   gives it without your entity ids.

Security problems go privately, as
[SECURITY.md](https://github.com/tangram-studio/ha-tangram-studio/blob/main/SECURITY.md) says.
