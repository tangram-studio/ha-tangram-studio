---
title: Credits
description: What the live examples use from others, and under which licences.
sidebar:
  order: 99
---

Tangram Studio is licensed under the
[AGPL-3.0](https://github.com/tangram-studio/ha-tangram-studio/blob/main/LICENSE).

The [live examples](/ha-tangram-studio/examples/) draw the cards with the library's own code, on a
page without Home Assistant. What they need from Home Assistant was read from a development
instance (Home Assistant 2026.12) by
[`dev/live-snapshot.mjs`](https://github.com/tangram-studio/ha-tangram-studio/blob/main/dev/live-snapshot.mjs)
and is kept in
[`src/live/snapshot.json`](https://github.com/tangram-studio/ha-tangram-studio/blob/main/src/live/snapshot.json):

- **Home Assistant's frontend**: its default theme's colours and sizes, the styles of its card and
  icon elements, the way it names states and shows values, and, for the few examples that need
  Home Assistant itself, the cards as it drew them (in
  [`src/live/frozen/`](https://github.com/tangram-studio/ha-tangram-studio/tree/main/src/live/frozen)). Copyright the Home Assistant
  authors, under the [Apache License 2.0](/ha-tangram-studio/licences/Apache-2.0.txt)
  ([home-assistant/frontend](https://github.com/home-assistant/frontend)).
- **Material Design Icons**: the icons, as Home Assistant draws them. By
  [Pictogrammers](https://pictogrammers.com/), under the
  [Pictogrammers Free License](/ha-tangram-studio/licences/Material-Design-Icons.txt): the icons
  under the [Apache License 2.0](/ha-tangram-studio/licences/Apache-2.0.txt).
- **Roboto**, the typeface Home Assistant draws its cards in. Copyright the Roboto Project Authors,
  under the [SIL Open Font License 1.1](/ha-tangram-studio/licences/Roboto-OFL-1.1.txt), served
  from the [Fontsource](https://fontsource.org/) package.

The site is built with [Astro](https://astro.build/) and
[Starlight](https://starlight.astro.build/) (MIT).
