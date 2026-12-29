---
name: ha-upgrade
description: Use when a Home Assistant release breaks Tangram Studio, when testing against a new release, or when moving the oldest supported release (the floor) - CI's ha job, adapters, the Compatibility page and every place the floor is written.
---

# A new Home Assistant release

Everything of Home Assistant's frontend that is not promised to custom cards is reached through an
adapter in `src/ha/adapters/`, so a release that changes it breaks one place, listed on the
Studio's Compatibility page. CI's `ha` job runs parity, theme-gallery, adapters and speed against
the latest release, the one before and the floor.

## Finding what broke

1. Run CI's job by hand for the release in question: `gh workflow run ci.yaml -f releases='["2026.12.1"]'`
   (any list of "latest", "previous", "floor" or versions). Read the failing step.
2. Locally: set `homeassistant` and `pytest-homeassistant` in `requirements-dev.txt` to that
   release, reinstall the venv, and run `npm run hass` and the checks (skill `dev-instance`).
3. `node dev/adapters.mjs` names the adapter whose check failed. Read the new frontend in
   `.venv/lib/python3.*/site-packages/hass_frontend/` for what changed.

## Fixing it

4. Change the adapter only, so that it works on every supported release: test what the element
   offers rather than the version, where possible. Its `used` text on the Compatibility page says
   what depends on it.
5. Parity numbers measured on the old release: measure again on both before changing an expected
   value, and say in the check where it was measured.
6. `node dev/live-snapshot.mjs` again: the site's live examples carry Home Assistant's variables
   and icons. The site's clones of its tile card and its brightness and area controls features
   (`src/live/clones.ts`) copy its sizes and behaviour: compare them with the new release's
   pictures of `tile_light`, and with `dev/parity.mjs`.

## Moving the floor

When an older release can no longer be supported (measure first: what breaks on it):

7. `hacs.json` `homeassistant`, the source of the floor.
8. Every place that names it: `CLAUDE.md`, `README.md`, `CONTRIBUTING.md`,
   `site/src/content/docs/getting-started.md` and `updating.md`, `docs/prd.md` and
   `docs/architecture.md` where they state it. `grep -rn "2026\.10"` finds them.
9. Moving the floor can break installs: it is a 0.MAJOR change, and the release note says which
   releases are left behind and why. The maintainer decides it.
