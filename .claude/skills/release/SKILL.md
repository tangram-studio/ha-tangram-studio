---
name: release
description: Use when preparing or publishing a Tangram Studio release - the version number, the maintainer's approval, the release note, and how the tag becomes the zip the Marketplace installs.
---

# A release

## Approval comes first

A release is published only with the maintainer's yes, given for its exact contents and version.
Propose it, then wait:

- the commits it holds since the last tag (`git log --oneline LAST_TAG..main`);
- the version, and why (below);
- the release note's draft.

A yes covers what was shown. Anything added afterwards, even a small option, needs asking again.

## The version

Until 1.0.0, versions are 0.MAJOR.MINOR, with no patch number: 0.2.3 is MAJOR 2, MINOR 3.

- **0.MAJOR** (0.2.3 → 0.3.0): a breaking change. Behaviour that changes in a way people rely on,
  or a broken API: an option, parameter, card type or command renamed or removed, a working
  configuration no longer valid.
- **MINOR** (0.2.3 → 0.2.4): everything else. New components and options, fixes, documentation, and
  small changes of look or behaviour, which are improvements or fixes; the note names them under
  **Changed look**.

From 1.0.0: MAJOR.MINOR.PATCH. What works in one major version works until the next: old names stay, with a
warning, and a component's defaults do not change. A MINOR release may move the oldest supported Home
Assistant up.

A new major version from 1.0.0 on (1.0.0 itself too): raise `MAJOR` in `src/major.ts` and write
`dev/names.txt` again (`npx vitest run src/names.test.ts -u`); the release stops where they differ. For
2.0.0 and later, take what the last major version retired or renamed out of `shipped/history.yaml` first.

Earlier versions of cards and themes are kept from 1.0.0 on, not before. A release that raises MAJOR moves everyone to the newest cards and themes: empty the
lists in `shipped/before/changed.yaml`, delete the files beside it, and `npx vitest run src/kept.test.ts -u`.

## The release note

- `npx vitest run src/names.test.ts` lists every name of the library, option and theme variable gone since
  the last release: each one is in the note. So is each changed default:
  `git diff LAST_TAG -- dev/names.txt | grep '^[-+]default'`.
- `npx vitest run src/kept.test.ts` lists each tangram and theme of the library that changes for everyone at
  once: read what changed in each since the last release. The note names them, and from 1.0.0 all must be fixes,
  each with its line in `dev/fixes.txt` (emptied after the release).
  `shipped/before/changed.yaml` has the others, which people take when they want: the note names those too.
- The first line says whether anything in YAML has to change: "Nothing to change in YAML: every
  0.2.2 configuration stays valid", or what to change, with before and after.
- Sections as needed: **New**, **Changed look**, **Fixed**, **Changed** (breaking, 0.MAJOR only). Every new
  component, option, theme variable and standard tangram is named, with a link to its docs.
- Say what users see, not how it was built. Name trial or issue numbers where they exist.
- Nothing about anyone's home, machine or accounts.

## Publishing

1. `node dev/showcase.mjs` retakes the README's picture; look at both and commit them. It is done now,
   not before, because the README on `main` is public and shows what the release looks like. `main`
   is green in CI after it, the `ha` job included.
2. `gh release create 0.2.4 --draft --target main --title 0.2.4 --notes-file NOTE.md`. The tag has
   no leading `v`. It stays a draft: a published release is offered at once, and has no zip yet.
3. `gh workflow run release.yaml --ref main -f version=0.2.4`. It builds the integration with its
   frontend, writes the version into the zip's `manifest.json`, attaches `tangram_studio.zip`
   (`hacs.json`'s `filename`) and publishes the draft. The repository itself stays at 0.0.0.
   It then starts `docs.yaml` on `main`, which publishes the documentation site.
   That keeps the site on the release too, as `docs.zip`, and puts the last release of each earlier
   version beside it (`0.7/`), with a menu of versions on every page. From 1.0.0 what came before 1.0
   is left out by itself, and there is one for each major version (`1/`).
4. Check the release has the zip and the Docs run passed, then that the Marketplace offers the
   update.

Between releases a push to `main` builds the site without publishing it, so the site describes the
last release. `gh workflow run docs.yaml --ref main` publishes it by hand, all of `main` with it:
only when `main` documents nothing unreleased, and with the maintainer's yes.

## After 1.0

Documentation changes with the code, in the same change: the site is published with the release.
