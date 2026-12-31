# Contributing to Tangram Studio

Thank you for helping. A clear bug report, or a card you miss, helps most. This page says how to report a problem, suggest something, and send a change. Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Reporting a bug

Open an [issue](https://github.com/tangram-studio/ha-tangram-studio/issues/new/choose) with the
bug form. The most useful reports give:

- the Tangram Studio version (shown on its page in the Marketplace) and the Home Assistant
  version;
- the card's YAML, cut down to the smallest that still shows the problem;
- what you expected, what happened instead, and a screenshot if it is about how something looks;
- the browser or app, and any error in the browser's console.

Home Assistant 2026.10 and later are supported, so please check the problem on one of them first.

A security problem is not reported in an issue: see [SECURITY.md](SECURITY.md).

## Suggesting something

Open an issue with the feature form. Say what you want to do on your dashboard, not only the option
you would add: there may be a way that fits the library better, such as a part to compose rather
than one more option on a card. The maintainer's design notes say what Tangram Studio is meant to
be ([product requirements](docs/prd.md)) and how it is built ([architecture](docs/architecture.md)).

## Sending a change

For anything larger than a small fix, open a feature request first rather than a pull request, and
agree on the approach, so your work is not wasted.

1. Fork the repository and branch from `main`.
2. Make the change, with tests, and the documentation updated (below).
3. Run the checks (below).
4. Open a pull request and fill in its template.

One change per pull request. A change to how something looks needs a screenshot, before and after.

### Contributor License Agreement

Tangram Studio is licensed under the [AGPL-3.0](LICENSE). Before your first pull request can be
merged, you sign the [Contributor License Agreement](CLA.md), once: the CLA Assistant bot comments
on the pull request with a link, where you sign with your GitHub login. You keep the copyright in what
you contribute. The agreement lets the maintainer release it under other licences as well as the AGPL,
closed ones included.

### Versions and breaking changes

Until 1.0.0, versions are 0.MAJOR.MINOR. A breaking change (an option, parameter, card type or
command renamed or removed, a working configuration no longer valid, or a change in behaviour) goes
in a 0.MAJOR release, and its pull request says what users have to change. Everything else goes in
a 0.x.MINOR release, a small change of look included. There is no patch number before
1.0.0. Backward compatibility is not kept before 1.0.0, so a better design is preferred to an old
option kept alive.

From 1.0.0, what works in one major version works until the next: an option with a new name keeps the old
one until 2.0.0, with a warning in the card editor and the browser's console, and a component's defaults do
not change before it. A MINOR release may raise the oldest Home Assistant that is supported.

The same goes for every name in the library. `dev/names.txt` lists them, with each input's type and
what it is when left out, and the theme variables and options too. `src/names.test.ts` compares it with
the last release, and from 1.0.0 fails where one is gone. So a tangram, input, slot or variant with a
better name keeps the old one in `custom_components/tangram_studio/shipped/history.yaml`, and a tangram
no longer wanted is listed there as retired, its file kept. After a change of names, write the list
again with `npx vitest run src/names.test.ts -u`, and read what changed in it.

The list also has what each library tangram draws at its root, which from 1.0.0 may not change either:
people's own changes are laid over it. And it has every default. From 1.0.0 the test fails where a
component's changes; a library tangram's input may, as who uses that tangram [keeps the earlier
one](#changing-a-ready-made-card-or-a-theme).

### Changing a ready-made card or a theme

**Until 1.0.0, just change it**, and write `dev/shipped.txt` again with `npx vitest run src/kept.test.ts -u`.
Nothing is kept.

From 1.0.0, who uses one of the library's tangrams or themes keeps it as it was after an update, until they take the
new one in the Studio. So before you change how one looks or works, keep the last release's:

```sh
node dev/keep.mjs std_light "The brightness is beside the name"
```

It puts that file in `shipped/before/` and the sentence, which people read in the Studio, in
`shipped/before/changed.yaml`. Once for each release is enough: for a second change, make the sentence say
both. A fix needs none of this and reaches everyone at once. If in doubt whether it is a fix, ask whether
anyone would mind it on their dashboard tomorrow.

Earlier versions in `shipped/before/` often have the same fault, so make the fix in those files too. If you
rename a tangram that has earlier versions, rename its files there, the `tangram:` in each and its entry in
`changed.yaml`.

Then `npx vitest run src/kept.test.ts -u` writes `dev/shipped.txt` again; the test fails until it is. This
covers the library's own files, not how a component is drawn: a change to that is for everyone, and the
release note says so. For a MAJOR release, empty the lists in
`shipped/before/changed.yaml`, keep that file, and delete the others in the folder.

### Documentation

The documentation site is built from the repository, so a change and its documentation go in the
same pull request:

- [`docs/components.md`](docs/components.md): every component and its options. A unit test checks
  that each component's section names every option it takes.
- [`docs/common.md`](docs/common.md): what every component takes: actions, text lines, conditions,
  colours, templates.
- [`docs/tangrams.md`](docs/tangrams.md): tangrams, parameters, slots and loops.
- [`docs/swapping.md`](docs/swapping.md): tangrams whose parts are chosen by a parameter.
- [`docs/filters.md`](docs/filters.md): rows, badges and cards for the entities that fit a filter.
- [`docs/tabs.md`](docs/tabs.md): the tabs card.
- [`docs/theme-variables.md`](docs/theme-variables.md): every `--tangram-*` variable, with its default.
- [`docs/bubble-card.md`](docs/bubble-card.md): the comparison with Bubble Card, and its look as a
  theme to add (`site/themes/bubble.yaml`).
- [`site/src/content/docs/`](site/src/content/docs/): the site's other pages.

[`docs/consistency.md`](docs/consistency.md) lists what must stay consistent, and which check
covers each rule.

## Development

Needs Node.js 26 and Python 3.14.

```sh
npm install                                   # frontend tooling
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt

npm run build        # or: npm run watch
npm run hass         # development Home Assistant on 127.0.0.1:8123 only (config in dev/config/)
```

To try a build in another Home Assistant: `npm run build` writes
`custom_components/tangram_studio/frontend/`; copy `custom_components/tangram_studio/` into that
instance's `custom_components/` folder, restart it, and add the integration under Settings → Devices
& services → Add integration → Tangram Studio.

The development instance is throwaway: its runtime files in `dev/config/` are git-ignored. It is
bound to loopback before every start (`dev/pin-loopback.py`), because an admin on it can run code
as the account it runs under; reach it through a reverse proxy with authentication in front. On a
fresh one, create a user, then add the integration under Settings → Devices & services → Add
integration → Tangram Studio.

### Checks

Run these before opening a pull request. CI runs the first two lines on every push and pull
request; the site is built only when `main` changes, so build it yourself:

```sh
npm run lint && npm run typecheck && npm test   # ESLint and Prettier, TypeScript, Vitest
.venv/bin/ruff check . && .venv/bin/ruff format --check . && .venv/bin/pytest   # the Python side
(cd site && npm install && npm run build)       # the documentation site
```

These need the development instance running. CI runs `parity`, `theme-gallery`, `contrast`,
`adapters`, `speed` and `use` against a real Home Assistant (the oldest supported release, the latest
and the one before) on pull requests, on `main` and on tags, and `screens` against the latest. Run
them before opening one. They log in with `dev/config/.dev-login`, a `username=` and a `password=`
line, and use Playwright's Chromium, or the one in `CHROMIUM`:

```sh
node dev/screens.mjs        # screenshots against dev/screens/ (--update rewrites them)
node dev/parity.mjs         # each part measured against Bubble Card's or Home Assistant's own
node dev/theme-gallery.mjs  # every theme variable changes what it paints
node dev/contrast.mjs       # text is legible in every theme
node dev/use.mjs            # typing, tapping and saving as a person does, with states changing
node dev/adapters.mjs       # every Home Assistant internal used goes through an adapter
node dev/speed.mjs          # cards drawn in time against Home Assistant's own
node dev/live-snapshot.mjs  # what the site's live examples need from Home Assistant
```

### Translations

What the library's tangrams show is translated in `src/words/`, one file for each language, named as
Home Assistant names it (`de.json`, `pt-BR.json`): the English text, then its translation. `{count}` is
a number. Where a language has several plural forms, write it so that the number needs none, as in
`"Światła: {count}"`. A new language is a new file with every text; `npm test` says what is missing.

### Code style

- TypeScript and Lit 3 for the frontend, in `src/`; Python for the integration, in
  `custom_components/tangram_studio/`.
- Prettier, ESLint and Ruff decide formatting; `npx prettier --write .` fixes most of it.
- Every part of Home Assistant's frontend that is not promised to custom cards is reached through
  an adapter, so a Home Assistant release that changes it breaks one place, listed on the Studio's
  Compatibility page.
- Every part works with the keyboard, a screen reader, right-to-left languages and reduced motion:
  see [Accessibility](https://tangram-studio.github.io/ha-tangram-studio/accessibility/).
