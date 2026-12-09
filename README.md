# Tangram Studio

Composable Home Assistant dashboard components built on component blueprints, with a built-in
Studio for building and testing them inside Home Assistant.

Status: early version, 0.x, installed from the Home Assistant Marketplace by link. The documentation
is at https://tangram-studio.github.io/ha-tangram-studio/. See
[`docs/prd.md`](docs/prd.md) for what it is meant to become.

Versions follow [semantic versioning](https://semver.org/), shifted one place until 1.0.0: 0.x.y,
where a breaking change raises x and anything else raises y. Before 1.0.0, expect breaking changes;
each release's notes say what to change. From 1.0.0, it is major.minor.patch as usual.

Documentation: https://tangram-studio.github.io/ha-tangram-studio/

## Licence

[AGPL-3.0](LICENSE).

## Development

Needs Node.js 26 and Python 3.14.

```sh
npm install                                   # frontend tooling
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt

npm run build        # or: npm run watch
npm run hass         # development Home Assistant on 127.0.0.1:8123 only (config in dev/config/)

npm run lint && npm run typecheck && npm test
node dev/screens.mjs # screenshot check against dev/screens/ (needs the dev instance running)
node dev/parity.mjs  # each part measured against Bubble Card's or Home Assistant's own (dev instance)
node dev/theme-gallery.mjs  # every theme variable changes what it paints (dev instance)
node dev/adapters.mjs       # every Home Assistant internal we use goes through an adapter (dev instance)
node dev/speed.mjs          # first and last card drawn against Home Assistant's own cards (dev instance)
(cd site && npm install && npm run build)    # documentation site, from docs/ and the dev tangrams
node dev/live-snapshot.mjs                    # what the site's live examples need from Home Assistant
.venv/bin/ruff check . && .venv/bin/pytest
```

To try a build in another Home Assistant before the release: `npm run build` writes
`custom_components/tangram_studio/frontend/`; copy `custom_components/tangram_studio/` into that
instance's `custom_components/` folder, restart it, and add the integration under Settings → Devices
& services → Add integration → Tangram Studio.

The development instance is throwaway: its runtime files in `dev/config/` are git-ignored. It is
bound to loopback before every start (`dev/pin-loopback.py`), because an admin on it can run code
as the account it runs under; reach it through a reverse proxy with authentication in front. On a
fresh one, create a user, then add the integration under Settings → Devices & services → Add
integration → Tangram Studio.
