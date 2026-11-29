# Trial on Ido's Home Assistant: spec for the home-assistant session

From the `tangram-studio` session, 2026-11-29. Not sent yet: Ido sends it, or says when to.

The trial Ido set on 2026-11-28 (`work-plan.md` section 2): install Tangram Studio on his Home
Assistant, leave the dashboard in use exactly as it is, and build a new dashboard, seen only by Ido
and the MCP user, that recreates everything the live one has, using the library. Improvements start
only after that.

Your `CLAUDE.md` and skills win over this spec wherever they disagree. Ask Ido when they do. The
points where I expect friction are under "Questions for Ido".

## What is being installed

- One custom integration, domain `tangram_studio`, at version 0.0.0, unreleased. It is not on HACS
  or the Marketplace, and its repository is private.
- It needs Home Assistant 2026.11 or later (`hacs.json`). Check the core version first. On an older
  one, stop and report.
- Once added, it:
  - loads one JavaScript module on **every** dashboard page, for every user, including the live
    dashboard on both phones. The module defines the `custom:tangram-*` cards and adds them to the
    card picker. It changes nothing on a dashboard that does not use them, but a load error would
    show on every page, so check the browser console after installing;
  - adds a **Tangram Studio** panel to the sidebar for administrators only;
  - adds the action `tangram_studio.reload`;
  - keeps the tangrams made in the Studio in Home Assistant's storage
    (`.storage/tangram_studio.tangrams`, untracked, covered by the Supervisor backup). It also reads
    YAML files in `<config>/tangram/`, which the Studio can edit too.
- It needs no YAML in `configuration.yaml` and no Lovelace resource. Do not add one: the module is
  loaded by the integration itself.

## Steps

1. **Before:** record the core version, and a fingerprint of the live dashboard config for every
   view (for example a hash of `lovelace/config` per dashboard), so you can prove later that
   nothing changed.
2. **Build:** in this session's repo, `/home/claude/repos/tangram-studio`, the built frontend is
   `custom_components/tangram_studio/frontend/`. Ask me to rebuild it if `npm run build` has not
   been run since the commit you take. Do not build it yourself; that repo is mine.
3. **Copy:** copy `custom_components/tangram_studio/` (without `__pycache__/`) into
   `<config>/custom_components/tangram_studio/` on the host, the same way you deploy other files.
   `custom_components/` is untracked in your repo, so nothing there needs committing.
4. **Check and restart:** run `ha core check`, then restart Home Assistant. A new integration needs
   a restart.
5. **Add it:** Settings → Devices & services → Add integration → Tangram Studio. There is one entry
   and nothing to fill in.
6. **Verify the install:**
   - The integration loaded, and the core log has no `tangram_studio` errors or warnings.
   - Without logging out, open a live view and check the browser console for errors from
     `tangram_studio` or `tgs-*` / `tangram-*` elements. Do this on the desktop width and a phone
     width.
   - The Tangram Studio panel opens and lists no tangrams.
   - The live dashboard's fingerprints match step 1.
7. **The trial dashboard:**
   - Create a new dashboard. Do not create a new view on the live one.
   - Restrict every view with `visible` to Ido's user and the MCP user, as your Lab tab is. Prove
     the restriction by reading the key list, not a truncated dump.
   - Then recreate the live dashboard's views on it with Tangram Studio's cards and tangrams. Leave
     out Lab, which is scratch.
   - Where the library has no equivalent (your `work-plan.md` section 2 lists the known ones:
     sign-in pop-up, picture-elements, alarm panel, markdown, headings), use Home Assistant's own
     card or keep the existing card as it is. Note every such case.
   - Build the tangrams in the Studio, which keeps them in `.storage`, or as YAML files in
     `<config>/tangram/`. Files are human-authored config, so decide with Ido whether your repo
     tracks them. Your nightly push only stages tracked files, so new ones need `git add` by hand.
8. **Do not:**
   - change the live dashboard, its resources, or anything Bubble Card uses;
   - move anything from the trial dashboard to a live view. That is Ido's call, later;
   - fix the library in place. Report what is wrong and I fix it in my repo;
   - add a `www/` resource for the library.

## Reference

The library's documentation is in `docs/components.md` and `docs/theming.md` in this repo (also
built as a site in `site/`, not published yet). `dev/config/tangram/` holds 37 worked tangrams
with screenshots in `dev/screens/`, including standard ones for most entity domains (`std_*`).

## Rolling back

Delete the trial dashboard, delete the integration entry, delete
`<config>/custom_components/tangram_studio/`, and restart. Deleting the entry keeps the Studio's tangrams
unless the integration's options were set to delete them. Keep them, and `<config>/tangram/`,
unless Ido says otherwise. The live dashboard never depends on any of it, so rolling back does not touch it.

## What to report back

- **The install:** core version, log lines, console errors on live views (or none, and how that
  was measured), and the before and after fingerprints.
- **Each recreated card:** done with the library, done with a Home Assistant card, or not possible.
  Say why for the last two.
- **Every bug, missing option or awkward editor step:** the card, what was expected, what happened,
  and a screenshot where it is visual. These become my work list.
- **Anything that behaves differently** from the live card on a phone (layout, actions, pop-ups,
  sliders).

## Questions for Ido before this starts

- **Lab first:** your rule is that every new card is built on Lab first. This trial instead puts
  them on a separate, restricted dashboard, as the trial was defined. Is that what he wants, or Lab?
- **Getting the code:** it is copied from this machine because the repository is private. Is that
  acceptable, or should he wait for a release through HACS or the Marketplace?
- **Who builds it:** the home-assistant session (it knows the house), this session working through
  that one (it knows the library), or both, view by view?
