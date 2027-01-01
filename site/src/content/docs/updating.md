---
title: Updating and removing
description: Updating Tangram Studio, what an update may change, where your work is kept, what happens when Home Assistant updates, going back to an earlier version, and removing it.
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

## Until 1.0

Tangram Studio is not finished yet. Until 1.0, any update may change how a ready-made card or theme looks,
and a 0.MAJOR release may rename things or change how they work: [Upgrading](/ha-tangram-studio/upgrading/)
says what to change. In 0.2.4, 2 is MAJOR and 4 is MINOR.

## From 1.0

Versions are MAJOR.MINOR.PATCH, by [semantic versioning](https://semver.org/). What works in 1.0 works in
every 1.x. Only 2.0 may take something away:

- **Names stay.** An option, input or tangram that gets a better name in 1.x keeps the old one until 2.0. An
  option's old name still works, with a warning in the card editor and the browser's console. Your
  dashboards and your own tangrams follow the library's new names by themselves.
- **Defaults stay.** What an option of a component does when you leave it out does not change before 2.0.
- **A tangram the library offers no more** is no longer under **Library**, and still works. Where you use it, the
  Studio says so, names what to use instead, and has **Keep as my own**: a whole copy under the same
  name, which no longer needs the library's.
- **Old Home Assistant versions may go.** A MINOR release may need a newer Home Assistant. An older one keeps
  the version it has, which goes on working.

This holds for what these pages describe. What they do not is the library's own and may change in any release:
elements and variables that start with `tgs-` or `--tgs-`, the card type `custom:tangram-section-card`, and the
commands with which the Studio talks to Home Assistant.

### Your cards stay as they were

From 1.0, an update may bring a new version of a ready-made card or theme. One you use stays as it was, on
every dashboard, until you take the new version in the Studio.

Open the Studio as an administrator. If something you use has a new version, a button at the top of
**Tangrams** and **Themes** says how many, such as **2 newer versions**. Press it to compare the old and
the new, with what changed:

<img src="/ha-tangram-studio/studio/newer.png" width="1024" loading="lazy" alt="The Newer versions dialog: a light card and a theme, each drawn as it is and as the new version, with a button to use the new one" />

- **Use the new version** changes that one on every dashboard, for everyone in the house. **Use all new
  versions** does so for all of them. The Studio cannot go back to the old version afterwards, so compare
  the two first.
- **What you changed yourself stays**, over the new version as over the old.
- **You can wait until the next MAJOR release**, such as 2.0. That one gives everyone the new versions. If
  several updates change the same card before then, you go from yours to the newest in one step.
- **One may be listed because another card has it inside**: a room card has lights.
- **What you do not use yet is new from the start.** Another of a card you already use has the same version
  as the others.

- **A card you take away and put back** within 30 days is as it was.
- **The library looks at your dashboards and your own tangrams** to know what you use. A tangram that only a
  script or an automation opens is not seen there, and is new with the update. To keep one, put it on a
  dashboard too.

**Fixes do not wait.** They reach your cards with the update, and so do small changes to how a part itself is
drawn, such as a slider or a button. The release's notes name them.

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

**Which releases.** Home Assistant 2026.10 and every release after it are supported now: a problem on
any of them is a bug.

## Going back to an earlier version

Use **Install another version**, as above, pick the version, and restart when Home Assistant
asks. Your dashboards, and the tangrams and themes you made, stay as
they are. Ready-made cards and themes are as that version has them. An earlier version does not know options added after it, and says so on the card that
uses one; across a 0.MAJOR release, read its notes first.

**Its documentation** is there too: the number beside the name at the top of this site is the version you
are reading about, and opens the others. The links in the Studio go to the documentation of the
version you have. When 1.0 is out, only the versions from 1.0 on are kept.

## Your data

What you make is on your own Home Assistant, in its configuration folder:

| What | Where |
|---|---|
| Tangrams made in the Studio | `.storage/tangram_studio.tangrams` |
| Themes made in the Studio, and which look and add-ons are on for whom | `.storage/tangram_studio.themes` |
| Old names that still work after you renamed a tangram | `.storage/tangram_studio.aliases` |
| The ready-made cards and themes you keep as they were | `.storage/tangram_studio.kept` |
| Tangrams and themes kept as files | `config/tangram/` |
| The cards themselves | Your dashboards |

- **A backup of Home Assistant has all of it.** It has to include Home Assistant's
  settings. Nothing has to be exported first.
- **On another machine**, restore that backup. To bring only some tangrams or themes, **Export** them in the Studio and
  **Import** them there.
- **Leave the files in `.storage` to Home Assistant.** It writes them while it runs, so a change by hand is
  lost. To edit tangrams as text, keep them as files in `config/tangram/`.

## Removing it

1. **Keep your tangrams and themes**, if you may want them again: in the Studio, **Export** each one (a
   tangram brings every other it uses) and download it. Those kept as files in `config/tangram/`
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
