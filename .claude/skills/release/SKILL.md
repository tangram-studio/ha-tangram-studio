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

- **0.MAJOR** (0.2.3 → 0.3.0): anything that can break what works today. An option renamed or
  removed, a working configuration no longer valid, a default changed, a look changing by itself,
  the oldest supported Home Assistant moved.
- **MINOR** (0.2.3 → 0.2.4): new components and options, fixes, documentation.

From 1.0.0: MAJOR.MINOR.PATCH, and what is on its way out is deprecated first.

## The release note

- The first line says whether anything in YAML has to change: "Nothing to change in YAML: every
  0.2.2 configuration stays valid", or what to change, with before and after.
- Sections as needed: **New**, **Changed look**, **Fixed**, **Changed** (breaking). Every new
  component, option, theme variable and standard tangram is named, with a link to its docs.
- Say what users see, not how it was built. Name trial or issue numbers where they exist.
- Nothing about anyone's home, machine or accounts.

## Publishing

1. `main` is green in CI, the `ha` job included.
2. `gh release create 0.2.4 --target main --title 0.2.4 --notes-file NOTE.md`. The tag has no
   leading `v`.
3. `.github/workflows/release.yaml` builds the integration with its frontend, writes the version
   into the zip's `manifest.json`, and attaches `tangram_studio.zip` (`hacs.json`'s `filename`).
   The repository itself stays at 0.0.0.
4. Check the release has the zip, then that the Marketplace offers the update.

## After 1.0

Breaking documentation changes wait in a next-version pull request, merged once that release is
published: the site follows `main`.
