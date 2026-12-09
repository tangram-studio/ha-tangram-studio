# Tangram Studio

Instructions for coding agents working in this repository. People start with
[CONTRIBUTING.md](CONTRIBUTING.md), which holds the same rules at more length.

Tangram Studio is a Home Assistant component library built on composition and reuse: components,
tangrams (component blueprints with parameters, slots and variants) and themes, with a Studio panel
inside Home Assistant to build and try them.

## Where things are decided

- **`docs/prd.md`** is the product: intent, user experience and requirements. Questions it leaves
  open (its section 13) are the maintainer's to decide; do not settle one by implementing an answer.
- **`docs/architecture.md`** is the architecture, with its decisions in section 10. A change to it
  is proposed, with evidence, before anything is built on it.
- **`docs/consistency.md`** lists what every new component, option, command, standard tangram and
  theme must have; each rule has a check.

## Fixed facts

| What | Value |
|---|---|
| Distribution | One Home Assistant integration, domain `tangram_studio`, from the Home Assistant Marketplace (`hacs.json`); it also serves the cards and the Studio panel |
| Supported Home Assistant | 2026.10 and later: the floor is `hacs.json`'s `homeassistant`, and CI tests it beside the latest and previous releases |
| Versions | Until 1.0, 0.MAJOR.MINOR: only a MAJOR release may break what works today; no patch numbers |
| Licence | AGPL-3.0; contributions are under the CLA in `CLA.md` |
| npm name | Not published to npm; the bare name `tangram` belongs to an unrelated library |

## Working here

- Run the checks in CONTRIBUTING.md before calling a change done: lint, types, unit tests, the
  Python side and the site build.
- An option, component or behaviour that users see is documented in the same change
  (`docs/components.md`, `docs/tangrams.md`, `docs/theming.md` or `site/src/content/docs/`).
- Prefer composable building blocks over per-card options; names are short and clear, following
  Home Assistant's own where one exists.
- The development Home Assistant (`npm run hass`) is throwaway and loopback-only; never point the
  dev scripts at a real home's instance.
- Never commit secrets: `dev/config/.dev-login` and the instance's runtime files are git-ignored.
