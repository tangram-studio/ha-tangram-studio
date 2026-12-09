# Tangram Studio

Composable Home Assistant dashboard components built on component blueprints, with a built-in
Studio for building and testing them inside Home Assistant.

**Documentation:** https://tangram-studio.github.io/ha-tangram-studio/, starting with
[Getting started](https://tangram-studio.github.io/ha-tangram-studio/getting-started/), which says
how to install it from the Home Assistant Marketplace.

## Status and versions

Tangram Studio is at an early version, 0.x. See [`docs/prd.md`](docs/prd.md) for what it is meant
to become.

Until 1.0.0, versions are 0.MAJOR.MINOR: [semantic versioning](https://semver.org/) shifted one
place, with no patch number.

- **0.MAJOR** goes up for a release that can break what works today: an option renamed or removed,
  or a default changed. Its notes say what to change in your configuration.
- **0.x.MINOR** goes up for everything else, fixes included. It never breaks what works today.

From 1.0.0, it is MAJOR.MINOR.PATCH as usual, and nothing is removed without warning: an option on
its way out keeps working, with a warning in the card editor and the browser's console, for at
least one more major version.

## Contributing

Bug reports, ideas and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md), and the
[Code of Conduct](CODE_OF_CONDUCT.md). Security problems go privately, as
[SECURITY.md](SECURITY.md) says.

## Licence

[AGPL-3.0](LICENSE).
