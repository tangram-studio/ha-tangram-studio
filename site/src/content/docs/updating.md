---
title: Updating and removing
description: Updating Tangram Studio, what happens when Home Assistant updates, going back to an earlier version, and removing it.
sidebar:
  order: 2
---

## Updating Tangram Studio

The Marketplace offers a new version when it notices one. To install it sooner, or to pick
another, use **Install another version** in the three-dots menu of Tangram Studio's page in the
Marketplace: it reads the versions from GitHub there and then. Over a version that is running,
Home Assistant asks for a restart, under **Settings → Repairs**.

After that restart, a dashboard left open in a browser or the app shows a notice with a
**Reload** button. Until it is reloaded, the page keeps drawing the cards it had, so it never
draws the new version's cards with the old one's code.

## Your cards stay as they were

An update may bring a new version of a ready-made card or theme. One you use stays as it was, on every
dashboard, until you take the new version in the Studio.

Open the Studio as an administrator. If something you use has a new version, a button at the top of
**Tangrams** and **Themes** says how many, such as **2 newer versions**. Press it to compare the old and
the new, with what changed:

<img src="/ha-tangram-studio/studio/newer.png" width="1024" loading="lazy" alt="The Newer versions dialog: a light card and a theme, each drawn as it is and as the new version, with a button to use the new one" />

- **Use the new version** changes that one on every dashboard, for everyone in the house. **Use all new
  versions** does so for all of them. The Studio cannot go back to the old version afterwards, so compare
  the two first.
- **What you changed yourself stays**, over the new version as over the old.
- **You can wait until the next [MAJOR release](#versions)**, such as from 0.8 to 0.9. That one gives
  everyone the new versions. If several updates change the same card before then, you go from yours to the
  newest in one step.
- **One may be listed because another card has it inside**: a room card has lights.
- **What you do not use yet is new from the start.** Another of a card you already use has the same version
  as the others.

**Some changes do not wait.** Fixes, and changes to how a part itself is drawn, such as a slider or a
button, reach your cards with the update. Its notes name them.

## Versions

Version numbers follow [semantic versioning](https://semver.org/), shifted one place until 1.0:
0.MAJOR.MINOR, with no patch number. In 0.2.4, 2 is MAJOR and 4 is MINOR.

- **A MINOR release** (0.2.3 to 0.2.4) keeps what works today working: every configuration stays
  valid and does what it did. It brings new components and options, fixes and improvements. A
  ready-made card or theme you use [stays as it was](#your-cards-stay-as-they-were) until you take the
  new one.
- **A MAJOR release** (0.2.4 to 0.3.0) can break something: an option, input, card type or
  command renamed or removed, a configuration that worked no longer valid, or a change in behaviour.
  It also moves every ready-made card and theme to its new version.
  Its notes say what to change; for this one, see
  [From 0.7 to 0.8](/ha-tangram-studio/upgrading/).

From 1.0 it is MAJOR.MINOR.PATCH, and what works keeps working at least until the next major version:

- **An option on its way out** still does what it did, with a warning in the card editor and the
  browser's console.
- **A new name in the library**, of a tangram, an input, a slot or a variant, changes nothing for you:
  your dashboards and your own tangrams follow it by themselves.
- **A tangram the library offers no more** leaves the Library page and still works. Where you use it, the
  Studio says so, names what to use instead, and has **Keep as my own**: a whole copy under the same
  name, which no longer needs the library's.

## When Home Assistant updates

Home Assistant promises custom cards only part of its frontend. Where Tangram Studio uses more,
such as Home Assistant's own pickers in its editors or the way its dialogs open, it goes through an
**adapter**: one place that checks the part is there and, where it is not, falls back in one stated
way, such as a plain text field in place of a picker. A card keeps drawing without it.

- The Studio's Compatibility page (**Check compatibility** in its **⋮** menu) lists every adapter, what it relies on, what uses it, its
  fallback, and whether it holds on your Home Assistant now.
- Every change to Tangram Studio is checked in a real Home Assistant, on the latest release, the
  one before and the oldest supported: that every adapter holds, and that the cards still measure
  as Home Assistant's own.

**Which releases.** Home Assistant 2026.10 and every release after it are supported: a problem on
any of them is a bug.

## Going back to an earlier version

Use **Install another version**, as above, pick the version, and restart when Home Assistant
asks. Your dashboards, and the tangrams and themes you made, stay as
they are. Ready-made cards and themes are as that version has them. An earlier version does not know options added after it, and says so on the card that
uses one; across a 0.MAJOR release, read its notes first.

**Its documentation** is kept too: the number beside the name at the top of this site is the version you
are reading about, and opens the others. The links in the Studio go to the documentation of the
version you have.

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
