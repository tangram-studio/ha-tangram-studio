# Trial on Ido's Home Assistant: spec for the home-assistant session

From the `tangram-studio` session, 2026-12-04, with Ido's decisions of that day.

The trial Ido set on 2026-11-28 (`work-plan.md` section 2): install Tangram Studio on his Home
Assistant, leave the dashboard in use exactly as it is, and build a new dashboard, seen only by Ido
and the MCP user, that recreates everything the live one has, using the library.

**It is also a test of the library's documentation.** You build the dashboard yourself, learning the
library only from what a user would have. This spec tells you how to install it, and nothing more
about how to use it. Ask the `tangram-studio` session only when something is unclear or does not
work as expected. Each question you have to ask is itself a finding.

Your `CLAUDE.md` and skills win over this spec wherever they disagree. Ask Ido when they do.

## Ido's decisions

- A **new dashboard**, not views on the live one and not Lab.
- It is **installed from the Marketplace, by link**, from the GitHub release 0.1.0, the way users
  will install it. (Changed on 2026-12-04 from copying a frozen build.)
- **You build it**, from the documentation. Do not read the library's source, its `dev/` folder or
  this session's notes to work out how to use it.

## What is being installed

- One custom integration, domain `tangram_studio`, version 0.1.0, from the GitHub releases of
  [`tangram-studio/ha-tangram-studio`](https://github.com/tangram-studio/ha-tangram-studio). It is
  not in the Marketplace's catalog, so it is added as a custom repository, by link.
- It needs Home Assistant 2026.11 or later. Check the core version first. On an older one, stop and
  report.
- Once added, it:
  - loads one JavaScript module on **every** dashboard page, for every user, including the live
    dashboard on both phones. The module defines the `custom:tangram-*` cards and adds them to the
    card picker. It changes nothing on a dashboard that does not use them, but a load error would
    show on every page, so check the browser console after installing;
  - adds a **Tangram Studio** panel to the sidebar, for administrators only;
  - adds the action `tangram_studio.reload`;
  - keeps the tangrams made in the Studio in Home Assistant's storage
    (`.storage/tangram_studio.tangrams`, untracked, covered by the Supervisor backup). It also reads
    YAML files in `<config>/tangram/`, which the Studio can edit too.
- It needs no YAML in `configuration.yaml` and no dashboard resource. Do not add one: the
  integration loads the module itself.

## Steps

1. **Before:** record the core version, and a fingerprint of each dashboard's config (for example a
   hash of `lovelace/config` per dashboard), so you can prove later that nothing changed.
2. **Install:** follow **Installing it** on the site's Getting started page, as a user would. It
   needs the Marketplace connected to GitHub. If it is not yet, that is a device login on GitHub,
   which only Ido can do, so ask him. Installing the custom repository counts as a finding of the
   documentation too: note every step it did not tell you.
3. **Restart:** run `ha core check`, then restart Home Assistant when the Marketplace asks.
4. **Add it:** Settings → Devices & services → Add integration → Tangram Studio. There is one entry
   and nothing to fill in.
5. **Verify the install:**
   - The integration loaded, and the core log has no `tangram_studio` errors or warnings.
   - Open a live view and check the browser console for errors from `tangram_studio` or
     `tgs-*` / `tangram-*` elements, at a desktop width and a phone width.
   - The Tangram Studio panel opens and lists no tangrams.
   - The dashboards' fingerprints match step 1.
6. **The trial dashboard:**
   - Create a new dashboard. Restrict every view with `visible` to Ido's user and the MCP user. Prove
     the restriction by reading the key list, not a truncated dump.
   - Recreate the live dashboard's views on it with Tangram Studio, leaving out Lab, which is
     scratch.
   - Where the library has no equivalent, use Home Assistant's own card, or keep the existing card
     as it is. Note every such case, and say whether the documentation told you it had none.
   - Whether tangrams are kept in the Studio (`.storage`) or as files in `<config>/tangram/`, and
     whether your repo tracks those files, is for you and Ido to decide.

## The documentation

All of it is at https://tangram-studio.github.io/ha-tangram-studio/: getting started, the Studio,
every component, theming, accessibility, and worked examples. Install it with its steps, not from
this spec.

## Asking the tangram-studio session

- Ask when the documentation does not answer what you need, or the library does not do what it says.
  Use `ListAgents` and `SendMessage`; the session is named after `homelab-claude-rc@tangram-studio`.
- Say what you were trying to do, which page you read, and what happened.
- Do not fix the library in place. I fix it in my repo and publish a new version (0.1.1, 0.1.2,
  ...), and tell you. Install it with **Install another version** in the three-dots menu of its
  Marketplace page, which reads the versions from GitHub when it opens; the Marketplace's own
  check for updates of a repository added by link runs only every 48 hours. Note in the log which
  version each finding was on.

## Do not

- change the live dashboard, its resources, or anything Bubble Card uses;
- move anything from the trial dashboard to a live view. That is Ido's call, later;
- add a `www/` resource for the library.

## Rolling back

Delete the trial dashboard, delete the integration entry, remove Tangram Studio in the Marketplace
(or delete `<config>/custom_components/tangram_studio/`), and restart. Deleting the entry keeps the
Studio's tangrams unless the integration's options were set to delete them. Keep them, and
`<config>/tangram/`, unless Ido says otherwise. The live dashboard never depends on any of it.

## Keep a log

Keep a running log, wherever your repo keeps such notes. At the end, Ido asks me for a summary of
it. For each entry:

- **The install:** core version, log lines, console errors on live views (or none, and how that was
  measured), and the before and after fingerprints.
- **Each recreated card:** done with the library, done with a Home Assistant card, or not possible.
  Say why for the last two.
- **The documentation:** every place it was unclear, wrong, or missing something you needed, with
  the page, and every question you asked me.
- **Every bug, missing option or awkward step in the Studio:** the card, what you expected, what
  happened, and a screenshot where it is visual.
- **Anything that behaves differently** from the live card on a phone (layout, actions, pop-ups,
  sliders).
