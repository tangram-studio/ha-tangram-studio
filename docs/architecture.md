# Tangram Studio: architecture

> The maintainer's design notes: how the product was decided and is built, with the evidence.
> To use Tangram Studio, read the [documentation](https://tangram-studio.github.io/ha-tangram-studio/);
> to report or suggest something, [CONTRIBUTING.md](../CONTRIBUTING.md).

Draft 2, 2026-11-23. **Approved on 2026-11-23** (section 10), and built since: released from
0.1.0. Later decisions are added to section 10 as they are made. `docs/prd.md`
defines what the product must do; this document says how. Each fact is marked with its source. Anything marked *inference* or *to verify* is
a claim, not a measurement.

## 1. Terms

| Term | Meaning |
|---|---|
| **Component** | Code shipped by the library: a Lit custom element such as the button card or the slider |
| **Tangram** | A *component blueprint*: a named YAML definition built from components and other tangrams, with declared parameters and slots (PRD 5.3). The user-facing name, decided by the maintainer. Docs and UI must always say plainly that a tangram is a blueprint **for components**, never to be confused with Home Assistant's automation blueprints. This document says "blueprint" and "tangram" interchangeably |
| **Instance** | A place on a dashboard that references a blueprint and supplies parameters and slot content |
| **Registry** | The integration's live set of loaded blueprints, served to every dashboard and to the Studio |

## 2. What the research established

| Fact | Source |
|---|---|
| A dashboard plugin cannot register a sidebar panel; panels come from `panel_custom` | contributors.home-assistant.io/frontend/custom-ui/ ("Panels are loaded by their own configuration instead") |
| An integration can serve files (`hass.http.async_register_static_paths`), load a module on every page (`frontend.add_extra_js_url`) and register a panel (`panel_custom.async_register_panel`) | HA core 2026.11.2 source: `components/http`, `components/frontend`, `components/panel_custom` |
| When a module is already loaded by `extra_module_url`, "the Marketplace adds no resource, so it is not loaded twice" | Marketplace dashboard guide |
| Integration storage: `helpers.storage.Store` writes JSON under `<config>/.storage/` | core 2026.11.2 `helpers/storage.py` (`STORAGE_DIR = ".storage"`) |
| YAML loading with `!include` and `!secret`: `homeassistant.util.yaml.load_yaml` (built on `annotatedyaml`) | core 2026.11.2 `util/yaml/__init__.py` |
| Integrations add websocket commands (`websocket_api.async_register_command`) and push subscriptions (`connection.send_message(event_message(...))`) | contributors.home-assistant.io/core/internals/websocket-api/ |
| Server-side Jinja for the frontend: websocket `render_template` | core 2026.11.2 `websocket_api/commands.py` |
| Card API: `setConfig`, `hass` setter, `getCardSize`, `getGridOptions` (sections: 12 columns, 56 px rows, 8 px gaps), `getStubConfig`, `getConfigForm` / `getConfigElement`, `window.customCards` | contributors.home-assistant.io/frontend/custom-ui/card/ |
| Strategies (`ll-strategy-dashboard-*`, `-view-*`, `-section-*`) run "every time the dashboard loads", may be async and call `hass.callWS()`; state changes don't re-run them | contributors.home-assistant.io/frontend/custom-ui/strategy |
| `ha-*` elements are not a supported API: "they can change in any release" | contributors.home-assistant.io/frontend/custom-ui/ |
| Tap/hold/double-tap actions: HA's frontend handles a `hass-action` event globally (`src/state/action-mixin.ts`); Mushroom uses it | HA frontend and Mushroom source. **Not documented as a promise to custom cards** |
| HA frontend: Lit 3.3.3, TypeScript 6.0.3, rspack (Vite also present), Vitest, pnpm | home-assistant/frontend `package.json` (dev branch) |
| HA 2026.11 requires Python ≥ 3.14.2; `homeassistant` and `pytest-homeassistant` are on PyPI at 2026.11.2 | core `pyproject.toml`; PyPI. The old `pytest-homeassistant-custom-component` says it "is now broken" |
| Running HA core from a venv is no longer documented for end users (only OS and Container) | home-assistant.io/installation/linux |

**The three reference cards** (their repos and READMEs, read 2026-11-23):

| | Bubble Card | Mushroom | Ultra Card |
|---|---|---|---|
| Licence | MIT | Apache-2.0 (README; `package.json` says ISC) | MIT |
| Stack | Lit 3, JavaScript, webpack, jest | Lit 3, TypeScript 6, Vite 8 | Lit 3, TypeScript 5, webpack, vitest |
| Shape | One versatile button card (switch, slider, state, name) plus pop-ups, climate, media, covers | ~18 focused entity cards plus chips; "not to provide custom card for deep customization" | Visual drag-and-drop builder with ~90 modules in rows and columns |
| Strengths it documents | Sub-buttons (main and bottom rows; button, slider, dropdown), hold-to-slide sliders per domain, `state_content`, section-view layouts, CSS variables, shareable "modules" | Clean, consistent option tables (`primary_info`, `secondary_info`, `icon_type`, `layout`, `fill_container`), Jinja in most template-card fields, HA card features on the template card | Everything editable in the UI, presets gallery, conditional logic per module |
| Reuse | Modules: named YAML blocks of CSS/JS styling, stored by a separate "Bubble Card Tools" integration | None beyond the template card | Presets (copy-in), not live references |
| Delivery | Plugin (+ optional second integration for modules) | Plugin | Plugin + a separate "Ultra Card Connect" integration that carries its panel |

None of them has live, typed reuse; the closest, Bubble's modules, shares styling, not structure.
Bubble and Ultra both needed a second install to get a backend. One integration avoids that.

## 3. System overview

One custom integration, `tangram_studio`, carries everything (decided 2026-11-23):

```
custom_components/tangram_studio/
  __init__.py        set-up: static paths, extra JS module, Studio panel, websocket API
  registry.py        loads blueprint YAML, keeps the registry, pushes changes
  websocket.py       tangram_studio/* commands and subscriptions
  frontend/          built bundle, produced by CI (not committed, see 8.4)
src/                 TypeScript: components, renderer, resolver, schema, Studio
```

- **Install:** the user installs from the Marketplace, restarts, and adds the integration once with
  one click in Settings (a single-instance config flow, `single_config_entry`; decided). After that, every card is available on every dashboard, UI or YAML, without
  adding a dashboard resource, and the Studio appears in the sidebar.
- **One renderer.** Dashboards and the Studio load the same module and the same components, so the
  Studio shows what the dashboard shows (PRD 6.1).
- **Cache busting:** the bundle is served under a versioned path
  (`/tangram_studio/static/<version>/tangram.js`), so an update never serves a stale file.
  *Inference from how static paths work; to verify in the dev instance.*

## 4. Blueprints

### 4.1 Where they live (YAML first)

Blueprints are YAML files in the Home Assistant config folder, one per file:

```
<config>/tangram/
  room_light.yaml
  sections/living_room.yaml
```

The integration loads them with HA's own YAML loader, but refuses tags such as
`!include` and `!secret` on purpose: the registry goes to every logged-in browser, so a secret would leak. It serves
the registry over websocket. This satisfies R7 (versionable, inspectable), R8 (AI-editable files)
and the decision to start with YAML.

**Changes reach every dashboard (R4):** after editing a file, a reload (a `tangram_studio.reload`
action, a Studio button, and later optionally a file watcher) re-reads the folder and pushes the new
registry to every open dashboard through a websocket subscription. Cards re-render immediately.
*HA has no file-watch helper that I verified; watching would add a dependency, so it is deferred.*

**UI-managed** (first version, 2026-11-25, *for the maintainer's review*): tangrams made in the Studio are stored
with `Store` in `.storage/tangram_studio.tangrams`, in the same format, and reach open dashboards the
same way, at once. The registry marks each tangram's origin (`file` or `studio`).

- **Saving and deleting** are admin-only websocket commands (`tangram_studio/save`, `/delete`). Every
  Studio tangram has a revision that changes with each save; an edit of an outdated revision is
  refused, so two editors cannot overwrite each other.
- **A file wins** when both define an id. The Studio's copy is reported and kept, not lost.
- **Files can be edited too**, by admins: existing `.yaml` files in the folder only, never outside it,
  and not when they use tags such as `!include` or are links. A save is refused when the file on disk
  is not the one that was opened, or when its text does not say what the editor showed.
- **The id can be changed.** The old one becomes an alias, so nothing breaks. The Studio lists the
  places that use it. It changes the tangrams among them only if asked to, and never a dashboard:
  dashboards belong to the user, so they keep the old name until the user changes them. Aliases
  are installation state, in their own store (`tangram_studio.aliases`), so freeing one never
  touches a file. An old id stays reserved while anything uses it, and is dropped
  once nothing does: checked 5 minutes after a rename, a dashboard change or startup, hourly while any
  remain, and at once when someone wants the name. Nothing is dropped while a dashboard or file can't
  be read.
- Removing the integration keeps the Studio's tangrams, so reinstalling brings them back. An option
  of the integration (off by default) deletes them instead.

### 4.2 Format

```yaml
# <config>/tangram/room_light.yaml
tangram: room_light
description: A light with brightness slider and a scene sub-button.
params:
  light:
    type: entity
    domain: light
    required: true
    description: The light to control.
  name:
    type: string
    description: Overrides the entity name.
  show_slider:
    type: boolean
    default: true
slots:
  extra_buttons:
    accepts: sub_button
    max: 3
render:
  type: button
  entity: { $param: light }
  name: { $param: name }
  slider: { enabled: { $param: show_slider } }
  sub_buttons:
    - { $slot: extra_buttons }
```

- **Typed references, not string substitution.** `{ $param: name }` and `{ $slot: name }` are
  ordinary YAML maps. They keep their type, are unambiguous for AI tools and validators, and avoid
  the `[[var]]` text substitution that decluttering-card and streamline-card use (PRD 11).
- **Undeclared input is an error (R5):** the resolver rejects any instance parameter the blueprint
  does not declare, naming the parameter and the file.
- **Level:** part, card or section, by what `render` draws, through the blueprints it references
  (`src/tangram/level.ts`; decided 2026-12-25). A `level` in the YAML is not needed; one that says
  otherwise is an error.
- **Nesting (R14):** `render` may reference blueprints where what they draw may stand
  (`type: tangram`, `tangram: <id>`); the resolver rejects other places and cycles, and passes
  only parameters given explicitly.
- **Parameter types, first set:** `string`, `number` (min/max/step), `boolean`, `entity` (with
  optional domain filter), `area`, `icon`, `color`, `action` (HA action config), `template` (Jinja),
  `enum`, `line` (text line), `conditions`, and the blocks `style`, `slider`, `menu` and `stepper`
  (4.3), and `list` (items of one type or of a few fields, `min`, `max`), repeated in the render
  with `$each`, `$item` and `$index` in the same single pass (decided 2026-11-28; over a filter, areas or floors,
  see section 10); `object` is not built. A `{ template: ... }` may be given for a plain value. *Proposed; it grows with the components.*

### 4.3 Instances on dashboards

| Level | How an instance is written | Mechanism |
|---|---|---|
| Part | Inside a tangram or card config: `type: tangram`, `tangram: my_icon` | Resolved by the renderer |
| Card | `type: custom:tangram-card` (a custom element name needs a hyphen), `tangram: room_light`, `params: {...}`, `slots: {...}` | A custom card that resolves from the registry |
| Section | `strategy: { type: custom:tangram, tangram: living_room, params: {...} }` on a section, or `custom:tangram-card` anywhere | A section strategy, so it produces a real HA section; or one card holding a twelve-column grid |

**Design options without CSS:** every part, and every use of a tangram, takes a `style` block with
every `--tangram-*` variable, set inline on it; a theme sets the same ones for every card, and a
part's `theme:` is a class on it. What each variable takes (`variableKind` in
`src/tangram/themes.ts`) makes both the block's schema and its fields in the editors. Every card has a visual editor, and so does a section made from a
tangram (in the section's own dialog): a component's lists its options in two tabs (Options, in
boxes, and Style) and the parts it holds (sub-buttons, rows, badges, cards) as lists, each
part with the same editor; an instance's is generated from the parameters its tangram declares, and
lists what each slot holds the same way (`src/editor/part-editor.ts`). Any option can be
made a parameter. A `style` or `slider` parameter passes a whole block: given options are laid over
the parameter's default one by one, so every level (nested tangram, instance) can override some and
leave the rest to the level below, and `options: [...]` limits which. Nothing is exposed unless the
tangram's author does so (2026-11-24).

The components can also be used directly, without a blueprint: `type: custom:tangram-button`
with a full configuration.

**Sections update live.** Each card of a strategy section resolves the tangram itself, so changes
inside cards appear at once. Added or removed cards need the section made again: our strategy's
`shouldRegenerate` reports a newer registry, and HA asks it whenever any entity changes (verified in
a browser, HA 2026.11), so on an idle instance that part waits for the next state change. HA's own
cards in a strategy section are placed as they are and change with it.

**Tangrams in the dashboard editor.** The section strategy is listed in `window.customStrategies`,
so HA's Create section, Automatic section dialog offers it under Community sections, drawn from its
`getStubConfig` (`room`); picking it opens the section's editor on our tangram editor (verified
in a browser, HA 2026.11). The card picker's Tangram entry starts from `light` the same way.
These two entries hold every tangram. Each of the user's own card-level and section-level tangrams
also gets an entry of its own, and each standard one the home has an entity for
(`src/cards/kinds.ts`): `tangram-pick-<id>`, whose element exists only for
its `getStubConfig`: a plain `custom:tangram-card` instance, or a `custom:tangram` section, with
what the tangram's first use gives it. For one used nowhere an entity is filled in only where the
parameter names its domain, since a card picked by guess could switch anything. Both dialogs make a pick from the stub, so its own type wins (the card picker
makes `{ type, ...getStubConfig() }`; the section dialog saves `{ strategy: getStubConfig() }`;
2026.11's and 2026.12's frontend). The entries follow the registry and the kinds of entity there
are, once HA's `hass` exists. For an entity picked first, `getEntitySuggestion` offers the tangrams
whose one required parameter is of its domain (HA 2026.10). Forty entries with their previews add
about a fifth to the time "By card" takes to settle, and nothing to when it appears (4x slower CPU,
2026-12-23).

### 4.4 Errors and last valid render (R15)

The resolver turns an instance into a fully resolved component configuration. If resolution or
validation fails, the instance renders its **last valid resolved configuration** with a visible
error badge, and the full message (file, path, reason) is shown on the card and in the Studio. The
last valid configuration is kept in memory only, so after a page reload a broken instance shows its
error alone. Keeping it in the browser's local storage, keyed by dashboard, view and position, was
proposed and not built: the key breaks when cards move.

## 5. Components (first release)

Start from one card and grow it, as decided: inspired by Bubble Card, taking Mushroom's option
consistency and Ultra Card's composability.

**The button card** (`tangram-button`) is made of parts, each also usable on its own and
inside blueprints:

| Part | Role | Taken from |
|---|---|---|
| `icon` | Entity, MDI or picture icon; state colour; optional badge | Mushroom `icon_type`, Bubble `force_icon` |
| `text` (title and subtitle) | Primary and secondary info: name, state, attribute, last changed, template, a value picked by state; each may read another entity and have a time `format`, `prefix` and `suffix` | Mushroom `primary_info`/`secondary_info`, Bubble `state_content` |
| `slider` | Fill-the-box slider for a button, sub-button or alone. Lights (brightness, colour temperature, hue, saturation), covers (position, tilt), valves, fans, volume, climate, water heaters, humidifiers, numbers; other numeric entities read-only. Activation `tap` (default, 2026-11-28), `hold` or `swipe`; direction, `invert`, `relative`, `live`, range, step, transition, value display | Bubble's slider types and options |
| `sub_button` | Small buttons in a main and a bottom row, each with its own entity, icon, text and actions; content left, right, above or below the icon, a fixed or filling width and a height; the main row can be a grid of up to 3 rows (`sub_rows`) | Bubble sub-buttons |
| `menu` | A dropdown on a button or sub-button: a list the entity has (select options, HVAC modes, presets, sources, effects), or entries of one's own with actions | Bubble's select |
| `stepper` | Minus, value, plus for anything a slider can set; quick presses are sent once. A climate entity with a low and high target gets one for each | Bubble's climate buttons |
| `commands` | Buttons for what the entity can be told to do: cover and valve open, stop, close (and tilt), lock, unlock and open, vacuum start, pause, stop, return, spot and locate, fan oscillate and direction. Only what the entity supports is shown; one that would change nothing is greyed; a switch-like one is shown pressed. In the main or bottom sub-button row | Bubble's cover buttons, Mushroom's vacuum `commands` |
| `features` | Home Assistant's own card features (any `type` a tile card takes), below the text or the first one beside it (`features_position: inline`) | Mushroom `features` |
| `actions` | Tap, hold, double tap through HA's action handling | Common to all three |

**Icon and body** are separate targets once any `icon_*_action` is set. Any action may name another
`entity`. `tint` colours a body or sub-button while its entity is on. Icons can `spin`, `pulse`,
`blink` or `shake` (`icon_animation`, `animation` on `icon`), a subtitle can `pulse` or `blink`
(`subtitle_animation`), and none of them move when the user prefers reduced motion. `layout: icon`
shows only the icon, keeping the name for screen readers. `scroll_text` slides a title or subtitle
that does not fit (never with reduced motion). An icon can carry a corner badge (`badge` on `icon`,
`icon_badge` on a button) with an icon or a short text. A slider can show its value in the centre,
and a hue slider can set a fixed saturation with each hue. A sub-button with `with_parent`
is hidden while its button's entity is unavailable or missing (Bubble's
`hide_when_parent_unavailable`).

**Redrawing, direction, loading.** HA hands every card a new `hass` on any change in the house; a
part redraws only when a state its configuration names changes, or something every part reads
(language, theme, user, registries). An entity picked by a template, `ha_card` or HA's card features
make it redraw on every change (`src/ha/watch.ts`). In right-to-left languages the layout mirrors
with logical CSS properties, readings are wrapped in `<bdi>`, and a slider without a `direction`
grows the way the text reads. The editors are a separate chunk loaded when one is opened, like the
Studio. The options of every component, with examples, are in `docs/components.md`, and tangrams'
in `docs/tangrams.md`.

**Other components:** `row` and `list` (readouts; card `custom:tangram-list`), `badge`
(`custom:tangram-badge`), `badges`, a row of badges aligned start, centre, end or spread, with a
`spacer` pushing those after it to the far end (`custom:tangram-badges`), `section`, and `ha_card`, which holds
any other dashboard card. A card is composed rather than given built-in parts (2026-12-08):
a `stack` holds parts in one card, with a `divider` between them, a `spacer` to push parts apart, a
`graph`, and a `heading` drawn as the card's header; a group's title is a heading among its cards,
and a pop-up's header is a list of parts.

**Home Assistant's newer elements read context, not `hass`.** Its card features (frontend 2026.11)
take states, the service API, `localize` and the locale through the Lit context protocol
(`context-request` events, answered by the dashboard's root), and ignore the `hass` they are given.
`tgs-features` answers `states` and `hassApi` itself from its own `hass`, so in the Studio the
features show made-up states and their presses go to the mock. The keys and the API's shape are
HA's (`createContext` returns the name). `ha_card` does not do this yet, so an embedded HA card may
show the real state in a variant (not checked).

The library's own ready-made cards are themselves blueprints over these parts wherever
possible. That tests the blueprint model on real components from day one.

**Rules for every component:**

- Deliberate states for loading, unavailable, unknown, missing entity and long names (R10, 7.3),
  each with a Studio variant.
- Sizing for sections (`getGridOptions`) and masonry (`getCardSize`) at every size HA supports.
- Theming through HA's variables (`--ha-*` tokens and the legacy `--primary-color` family), with
  `--tangram-*` variables layered on top for our own styling, one for every colour and size drawn,
  each defaulting to HA's. They are listed in `docs/theme-variables.md`, which a test keeps complete.
- Keyboard and screen-reader support for every interactive element (12.3).
- **No dependence on HA's internal `ha-*` elements** except where the cost of avoiding them is
  disproportionate. The likely exception is `ha-icon`/`ha-state-icon` for icons (bundling all of
  MDI is large, and HA's own icon resolution covers custom icon sets); a Studio check would flag a
  break. *Trade-off to confirm.*
- **Actions:** dispatch HA's `hass-action` event, as Mushroom does. It works today but is not a
  documented promise, so it sits behind one small adapter that can change in one place.
- **Adapters** (2026-12-06): every internal of HA's frontend we
  rely on sits behind one module in `src/ha/adapters/`, which says what it relies on, checks it,
  and falls back in one stated way; the Studio's Compatibility page lists them.

## 6. Dynamic values

| Kind | Where | How |
|---|---|---|
| Parameter references | Blueprints | `{ $param: x }`, resolved in the browser |
| Entity state and attributes | Text, icon colour, visibility | Built-in options (`state`, `attribute: brightness`), no templating needed |
| Value maps | Any option that takes a value, and text items | `{ map: { failed: red, starting: amber }, default: disabled }`, read from the component's entity or `entity`, its state or `attribute`; a missing entity reads as `missing`. YAML 1.1 turns `on`/`off` keys into `true`/`false`, so those match too. Editors show a map of a plain value (icon, colour, text, number, choice) as rows, "while the state is X: Y", and offer one beside each such option; others as YAML |
| Times | Text items | `{ last_changed: true, format: time_or_date }`; formats `relative`, `time`, `date`, `datetime`, `time_or_date` (time today, else date), following the user's locale and 12/24-hour setting |
| Conditions | `visibility` and `when` on any component | HA's visibility conditions, plus `available`, `count`, `template` and `attribute`; evaluated in the browser. `time` (after, before, weekdays, in the zone the user's profile picks) and `location` (where the viewing user's person is: `locations`, or zone entity ids in `target` with `match_mode`, or `away`) follow HA's rules; a component with a time condition re-checks each minute (each second if a time has seconds). HA's `target` also takes devices, areas and labels; we take zone ids only |
| Jinja | Text items, and any option as `{ template: ... }`, except `type`, text lines (which have their own), lists of components and `grid_options` (2026-11-25) | HA's `render_template` websocket subscription, rendered server-side, same semantics as HA templates |

`when: [{ if, set }]` lays options over the rest while its conditions hold; later entries win. What
it sets is checked together with the component's other options when the tangram is resolved, one
entry at a time. A template's result is converted to its option's type; one that doesn't fit is shown
as an error and the option is left unset. Conditions are presentation, not access control. A
mapping with the single key `template` always means a computed value, also inside action data.

**No JavaScript templates in the first release** (Bubble Card has them). They are hard to validate,
hard for AI tools to edit safely, and run arbitrary code in every browser. *Proposed; revisit if
real components need them.* The schema states, per field, which kinds it accepts (PRD 5.5).

## 7. The Studio

A sidebar panel registered by the integration, loaded as a separate chunk so dashboards don't pay
for it. **Admin-only** (decided), since it can run real actions.

- **Browse:** every component and blueprint, with its documentation, parameters and slots (from the
  schema and the registry).
- **Variants:** a tangram file may declare `variants:`, named sets of parameter values, slot contents
  and entity states, which dashboards ignore (format settled 2026-11-27):

  ```yaml
  variants:
    Locked:
      description: A single tap does nothing; a double tap toggles.
      params: { name: Socket, lock: switch.demo_lock }
      states:
        switch.demo_lock: { state: "on", attributes: { friendly_name: Lock } }
        switch.demo_left: unavailable   # or unknown, missing, long_name, long_value
  ```

  The Studio shows one variant at a time or all at once, keeps the current values as a variant, and
  updates or removes one. States may name entities that do not exist, so a variant needs nothing
  from the house it is opened in. Names such as `Off` are quoted in hand-written files: Home
  Assistant reads YAML 1.1, where `Off` is false.
- **Entity states:** the preview is given a `hass` whose `states` are overridden per entity:
  unavailable, unknown, missing, a long name, a long value, or any state and attributes typed in
  (`src/studio/mock.ts`). Actions aimed at a made-up state (toggle, more-info, service calls) are
  stopped before Home Assistant, listed under the preview, and played on the made-up state where the
  result is plain (toggle, on and off, positions, options, values, modes). In a demo, the Studio's
  default (`src/studio/live.ts`, kept in the browser), every entity counts as made up: presses
  change the preview's copy, and no call, more-info, navigation or link leaves the preview but a
  pop-up's `#` path. Live, actions on real entities go to HA for real, and the preview is marked.
  Variants and the small previews are always a demo. Templates are worked out by Home Assistant from the real states, so they do not
  see made-up ones.
- **Sizes and themes:** the preview is half a section, a section, or two sections wide, as measured
  in HA's sections view (a section is 352 to 374 px). Any installed theme, light or dark, applies to
  the preview alone, as CSS variables on its frame. Dark on a light page needs HA's default dark
  palette, which the frontend sets only while the page is dark; `dev/dark-palette.mjs` reads it from
  the dev instance into `src/studio/dark-palette.ts`, to run again after an HA upgrade. On a dark
  page the live values are used. Calling HA's own theme code was rejected: it changes the whole
  app's state and messages the companion app.
- **Live editing:** a YAML editor with schema validation and live preview. Saving a YAML tangram
  writes the editor's exact text back to its file after validation, so comments and layout survive
  (decided). Edits made in the form are put into that text with the `yaml` package: a changed value is
  replaced in place; adding or removing parts lays the file out again, which keeps its comments but
  may change its spacing. Every save of a file shows the text diff first.
- **Inspection:** instances of each blueprint, found by reading dashboard configurations over
  websocket (`lovelace/dashboards/list`, `lovelace/config`), and which settings come from the
  definition versus the instance. Each instance lists the values it gives itself, and can be previewed with
  them. Verified 2026-11-25: YAML-mode
  dashboards can be read this way; generated ones (strategies) have no configuration to read.
- **Deprecations (R17):** warnings appear here, in the card editor and in the browser's console.

Built so far (*first version, for the maintainer's review*): the list of tangrams with previews and use counts;
making one from a component or a copy, or by import (S14); and the editor:

- **Outline, options, preview.** The component as a tree with its children, slots and nested tangrams;
  a form for the selected part; a live preview with sample values at three widths. Undo, and drafts
  that survive a reload of the page.
- **Any option can become a parameter** with the link beside it. Its current value becomes the
  default, so places that use the tangram stay as they are. An entity becomes required instead.
- **A part can become a tangram of its own**, taking the parameters it uses with it.
- **Conditions, conditional options and menu entries** have editors of their own
  (`src/editor/conditions-editor.ts`, `menu-editor.ts`), in the Studio and in the dashboard's card
  editors, for each part. Each condition shows whether it holds now, but for templates. In the Studio
  most of their fields can be handed to a parameter.
- **Options in boxes** (2026-12-27; before, four tabs): Options and Style, in the Studio and on
  dashboards, in the look of the Themes page.
- **Checks before saving:** every use on every dashboard, and every tangram that contains this one, is
  resolved against the draft. Places that work now and would not any more are listed first.
- **From a dashboard:** the editor of each of our cards offers *Make it a tangram* (the card becomes its
  first use), the Studio starts one from any card (`src/studio/from-card.ts`), and the editor of a
  Tangram card links to the Studio.
- **Rules (decided 2026-12-25; before, "Changes only at this width"):** each entry of a part's `when`
  is a choice in a row above its options (`src/studio/rules.ts`). With one chosen, an option changed
  in the inspector goes into that entry, and the preview draws the part as if its conditions held,
  with those of the rules before it that hold wherever it does. For a `width` condition, the card measures its
  own width (`ResizeObserver`), not the screen's, and redraws only when an answer changes. A card in
  a group or a stack measures itself, not what holds it, so a row of any number of buttons needs one
  rule; a part measures the card it is in.
- **Reordering by drag (S8):** `src/editor/drag.ts`, pointer
  events for mouse and touch. Each item of a list of parts (sub-buttons, rows, badges, cards, slot
  contents, a list parameter's items, and the Studio's structure) has a handle; a list carries its
  path and kind, and a part moves to another place in it or to a list of the same kind under the
  same root (a sub-button from the side to the bottom row). The drop goes to that root (the card's
  editor, a tangram instance's editor, a list parameter's editor, or the Studio page) as one
  `tgs-drop` event and is one change, one undo. A line shows where it lands; near the edge of what
  scrolls, it scrolls; Escape cancels. The handle is left out of the tab order and of what screen
  readers read, since the arrow buttons beside it do the same from the keyboard.
- **Pop-ups (S9):** `src/components/popup.ts`. A `popup`
  component (card level, also a section's card, and `custom:tangram-popup`) opens while the address
  ends in its `#hash`, when its `trigger` comes to hold, or by `{ action: popup }`, which our
  `runAction` hands on as a `tgs-popup-open` event; Home Assistant's cards reach the same listener
  through `fire-dom-event` (`ll-custom` on the window). Every opening adds a history entry, so back
  closes it; one opened from a link ending in its hash closes with `replaceState` instead. It is
  the browser's own `<dialog>` opened with `showModal()`, a sheet from the bottom below 600px wide.
  It is put inside the `home-assistant` element's shadow root, not the page's body, because that
  element is where Home Assistant listens for `hass-action` and `hass-more-info` (measured in
  2026.11.2's app.js; a dialog in the body sent actions no one received). In the Studio it opens
  inside the preview (`popupHost`), so made-up states and themes apply. A tangram opened by action
  follows the states through a `state_changed` subscription while it is open. The card hides itself
  in the grid (`card-visibility-changed`) except while the dashboard is being edited.
- **Nav bar (S10, a footer at first; renamed for 0.2.0):** `src/components/nav-bar.ts`. A `nav_bar`
  component (card level, also a section's card, and `custom:tangram-nav-bar`) holding badges. The
  card hides in the grid as a pop-up does; the bar is drawn inside the `home-assistant` element (so
  its badges' actions reach Home Assistant), fixed to the bottom, with the left edge and width of
  `hui-view` (measured in 2026.11.2: beside the sidebar on a wide screen, the whole width on a
  phone), watched with `ResizeObserver`; the view gets that height as bottom padding. The first
  footer connected draws; the others only show in the editor. The current badge is found from its
  `navigate` path or `#hash`, or its `popup` action, on every `location-changed`, `popstate` and
  `hashchange`.
  `sort: last_changed` goes by each badge's own entity.
- **Visual builder (S11):** `src/studio/builder.ts`, with what
  can be tested apart in `builder-model.ts`. While the card is built on (the default; "Test" ends it), the preview resolves as before and
  then marks every component in the result with `$at`, its JSON path there (the Dynamics copy
  entries, so the mark reaches the element that draws it). A press, found with `elementFromPoint`
  through the shadow roots, goes up to the nearest element whose `config` has `$at`; that path is
  the draft's own while nothing on the way expands (a nested tangram, a parameter, a slot), else the
  part that expands. What a `$each` or `$if` draws is the part in it, drawn once or several times; a
  `$each` with a list of parts in its `render` stands for them all. `sourcesIn` in `resolve.ts` tells which item of a list each one
  drawn was made from; all that one `$each`, `$if` or slot makes is one part, moved within its list. Pointer, click and Enter or Space are caught in the capture
  phase on the preview's frame, so parts do not act. A drag marks every list that takes the part
  (the same rule as the list of what to add), and the list under the pointer is the part's own, then the one
  it is in, then upwards; the place in it is in reading order among the drawn items, mirrored right
  to left. Moves reuse S8's `landing` and `transfer`, as one undo step. The width handle rounds to the
  section's twelve columns. The boxes are fixed elements on `document.body`, placed each frame from
  the elements' rectangles, as is the + on a part's nearer edge. The list of parts and the menu of
  the options are the keyboard way.
- **Loading after Home Assistant's app:** the module on every page (`src/index.ts`) defines nothing
  itself: it waits for the `home-assistant` element (`pageReady`) and then loads `src/main.ts`. The
  app replaces the page's element registry when it starts, and 2026.10 loads modules like ours beside
  it, in no order. Elements defined before that could no longer be made once the Studio defined more,
  and its previews stayed empty. Later releases load such modules after the app.
- **The Studio at every width (S17, two columns since 2026-12-25):** the card is on the left at a
  dashboard's width, with its parts and inputs under it, and the options of the selected part have
  the rest: making and changing need the room, looking at the card does not. The editor lays itself
  out by its own width, measured with `ResizeObserver` (Home Assistant's sidebar takes part of the
  window): both columns from 760 px, below that one at a time, with Card and Options in a bar at the
  bottom. The options are in two columns where 620 px fit (a container query); the tools above the
  card keep only their icons below 440 px (their names stay as `aria-label`). A card that takes less
  than 45% of its column stays in sight while what is under it scrolls. A condition is a
  label on its part, not a level of the list, and sub-buttons are in their card's options.
- **Export and import (decided 2026-11-28, S14):** to share templates with other people, not to
  back up a house (`src/studio/share.ts`). Export gives the tangram and every tangram it uses, at any
  depth, as YAML documents separated by `---`; one that uses none is a plain tangram file. No entity id
  of the house goes out: a parameter's default that names one is dropped; one written into the render
  becomes, as the person picks in the export dialog, a required entity parameter or a placeholder
  `<fill:light_1>` listed under `fill:` (inside a template, or in a tangram another one of the bundle
  uses, only a placeholder); variants keep working with neutral ids (`light.example_1`) and made-up
  states copied from the real ones, without their names or pictures. Ids are found by Home Assistant's
  entity domains, skipping keys that name actions. User ids in `user` conditions are kept or become placeholders
  (`<fill:user_1>`, `type: user`), as the person picks (2026-11-28). Import (the list's Import button) takes pasted text
  or a file, asks for an entity of the right domain, or one of this house's users, for each placeholder, skips a tangram that is
  already the same here, and for a different one replaces a Studio tangram (showing the diff) or takes
  another id, with the bundle's references renamed to match; beside a file's tangram it can only take
  another id. Imports are Studio tangrams, saved used-first.

Form elements and other cards come from HA's dashboards, which may not be loaded when the Studio is
opened first. HA has no public way to ask for them, so the Studio uses its panel loader
(`src/studio/backend.ts`); this is an internal of HA's frontend and may need care when it changes.

## 8. Tooling and repository

### 8.1 Frontend

| Choice | Proposal | Why |
|---|---|---|
| Language | TypeScript (6.x) | Type safety for a schema-heavy codebase; HA frontend, Mushroom and Ultra Card all use it |
| Components | Lit 3.3 | What HA itself and all three reference cards use; small, standard web components |
| Bundler | Vite 8 (library mode, ES modules, a separate Studio chunk) | Mushroom's choice; fast watch builds; current release 8.3.8 |
| Tests | Vitest for logic (resolver, schema), Playwright for rendering in a real HA | Vitest matches HA and Ultra Card. `playwright-core` (no browser download) drives `dev/screens.mjs`, a picture of every variant of every dev tangram compared with `dev/screens/` |
| Schema | Zod 4 (current 4.6.7) defines every component and blueprint config; `z.toJSONSchema` generates the published JSON Schemas (`src/schema/publish.ts`, on the site at `schema/tangram.json` and `schema/card.json`) | One definition drives validation, error messages, TypeScript types and the R8 schema; `src/schema/help.ts` says what each option does, for the editors and the schemas |
| Lint, format | ESLint, Prettier | Standard |
| Package manager | npm | Already installed with Node 26; nothing to gain from a second tool now |

### 8.2 Integration

Python 3.14 (system 3.14.4 meets HA's ≥ 3.14.2), `ruff` for lint and format, `pytest` with
`pytest-homeassistant` 2026.11.2 for tests, hassfest and the HACS action in CI. The Python side
stays small: loading, serving, websocket. Validation lives in the TypeScript schema; the integration
reports YAML syntax errors with file and line, and the frontend reports schema errors.

### 8.3 Development loop

- A project venv (`.venv/`, git-ignored) with `homeassistant==2026.11.2` and the test tools. Not
  `pip install --user`, and nothing system-wide.
- A committed development config in `dev/config/` (a YAML dashboard and the `demo` integration),
  with its runtime files git-ignored. It lists its integrations instead of `default_config`, which
  also loads the voice pipeline; that needs `ffmpeg` and Python headers the dev machine doesn't have.
  Template entities for rare states come with the first component.
- `requirements-dev.txt` pins `homeassistant`, `pytest-homeassistant` and the
  `home-assistant-frontend` package that HA's `frontend` integration requires, so tests run the
  real panel and module registration.
- `npm run hass` (`hass -c dev/config`) on port 8123, with `custom_components/tangram_studio` linked in, and
  `vite build --watch` writing the bundle into the integration. Edit, refresh, see it.
- **Loopback only.** `dev/pin-loopback.py` rewrites HA's stored HTTP settings before every start
  (127.0.0.1:8123, trusting only the local proxy, no pending changes), because in 2026.11 the
  `http:` YAML block is deprecated and an admin on this instance can run code as the user it runs as. The run
  script also restarts HA when it exits with code 100 (its restart request).
- This is a separate throwaway instance, never a real home's Home Assistant.
- **Checks against a real Home Assistant:** `dev/screens.mjs` (pictures, drawn with the
  fonts in `dev/fonts.conf`), `dev/parity.mjs` (Bubble Card's measured values), `dev/speed.mjs` (a view of 102
  cards at 4x slower CPU, against the same cards as Home Assistant's own), `dev/theme-gallery.mjs`
  (the Themes page's preview shows every theme variable), `dev/adapters.mjs` (the Compatibility
  page), `dev/contrast.mjs` and `dev/use.mjs`. CI's job `ha` runs them all, the pictures on the latest release only, in Home Assistant's container,
  onboarded by `dev/ci-setup.mjs`, on the oldest supported release (`hacs.json`'s `homeassistant`),
  the latest and the one before, for pull requests, pushes to `main` and tags.

### 8.4 Releases

A GitHub Actions workflow builds the frontend, attaches the integration as a zip to a draft
release, and publishes that, so that no release is ever without its zip (`zip_release` in `hacs.json`, supported for integrations), so built files never enter git.
CI runs lint, type check, tests, build, hassfest and the HACS action on every push.
*The HACS action can only pass once the repository is public.*

**Versioning** (2026-12-08): [semantic versioning](https://semver.org/), shifted one place
while pre-release.

- **Before 1.0.0: `0.MAJOR.MINOR`.** A breaking change (an option renamed or removed, a config that
  worked and no longer does) raises the middle number: 0.1.8 to
  0.2.0. Anything else, a new feature, a fix or a changed look, raises the last: 0.1.7 to 0.1.8. Breaking changes are
  expected and get no compatibility shims; the release notes say what to change.
- **From 1.0.0: `MAJOR.MINOR.PATCH`.** Breaking changes raise MAJOR, new features MINOR, fixes
  PATCH.
- **Each release** is proposed with the version its changes call for, and why, for the maintainer's approval.

## 9. Deferred

- **Overrides (R18):** decided 2026-11-24 for options: through parameters, at every level (4.3).
  Overriding arbitrary keys a tangram doesn't expose is not supported.
- **Side-by-side versions (R19):** custom element names are global per page, so two versions would
  need versioned tag names and registry namespaces. Explore after the first release.
- **UI-managed dashboards** (section 4.1 is about tangrams): designed with the maintainer.
- **File watching** for blueprint changes (4.1).

## 10. Decisions

Decided 2026-11-23: the overall shape (section 3 and 4); the user-facing name "tangram",
always explained as a component blueprint; the Studio is admin-only; installation is one click in
Settings; the tooling in 8.1; the Studio saves edits back to YAML tangram files as exact text (7).

Decided 2026-11-25: UI-managed tangrams come early, starting from a working first version.

Also decided then: files are edited both as text and through the form, with the diff shown before
saving; renaming keeps the old id as an alias until nothing uses it; removing the integration keeps
the Studio's tangrams unless the user chose otherwise (4.1).

Decided 2026-11-28: parameter lists and loops, pop-ups, a navigation footer and drag and
drop, built as S7 to S11; full accessibility support and translations of the GUI come last (S12,
S13).

Decided 2026-11-29, for the documentation site (S15): Astro Starlight (0.43.2 on Astro
7.4.13, pinned, in its own `site/` package so the library's dependencies stay as they are);
screenshots from the screenshot check for now, a live playground later; built now and published with
GitHub Pages once the repository is public (on GitHub's Free plan, which the organisation is on,
Pages publishes only from public repositories). The site's pages are made from `components.md`,
`common.md`, `tangrams.md`, `swapping.md`, `filters.md`, `tabs.md`, `theming.md`, `theme-variables.md` and the dev tangrams by `site/scripts/gather.mjs`, so those stay the one source.

Decided 2026-12-23: the site describes the last release. A push to `main` only builds it;
`release.yaml` publishes it with each release.

Decided 2026-11-29, for the site's examples (S18): each variant is drawn live and can be
pressed; one that needs Home Assistant itself (templates, its cards or card features) keeps its
screenshot. Built with the library's own code (the Studio's preview and its made-up states) and a
snapshot of what the cards need from Home Assistant, read from the dev instance
(`dev/live-snapshot.mjs`), rather than Home Assistant's frontend on the page; the snapshot is
refreshed after a Home Assistant upgrade or when an example names a new entity or state. What it
takes from Home Assistant's frontend and Material Design Icons is Apache-2.0, Roboto OFL-1.1; the
site carries their texts and a Credits page.

Decided 2026-12-04, for themes (S19): a tangram theme is the
library's own, a named set of `--tangram-*` values with light and dark modes, shipped (Tile,
Soft, Pill, Glass, Midnight and Dusk, and add-ons over any of them), made in the Studio, or a file in `<config>/tangram/themes/`. From weakest to
strongest: the defaults, the global tangram theme, a Home Assistant theme setting `--tangram-*`
(the user's or the view's), the card's `theme:`, the part's `style`. The `std_*` tangrams ship
read-only and update with the integration.

Decided 2026-12-23, for the standard tangrams: a tangram may `extends` another and hold only what
differs. The client lays the two together where the registry arrives (`src/tangram/extend.ts`), so
everything after it sees whole tangrams; the integration stores and sends what was written. `light`
is made there as a tangram that extends the shipped `std_light`, for as long as nobody has a
`light` of their own; changing it in the Studio stores a `light` with the difference. Shipped
tangrams that hold `std_light` hold `light` where it extends it.

Decided 2026-12-23: a theme is a look or, with `add_on: true`, an add-on. A look sets every
`--tangram-*` variable, those it leaves out to `initial` (so a `var()` takes its fallback), so
nothing of an outer theme shows through; an add-on sets only its own. A `theme:` is one name or a
list, laid in order into one class, since the order of separate classes' rules would follow the
style sheet instead of the list. A tangram's use adds its `theme` after the tangram's own.
The global theme is a name or a list too: one look, and add-ons that stay over every look, a card's
own included, since an add-on such as High contrast is for the person and not for one card. It can
be for some users only: each connection's snapshot holds that user's.

Decided 2026-12-26: `$each` also takes `{ filter }` or `{ entity, attribute }`, in place of the
options `cards_from`, `rows_from` and `badges_from`. What fits is known only while the card is drawn,
so the resolver leaves such an item in its list with its part resolved, a mark standing for the
entity (`src/schema/found.ts`), and the component that has the list draws the part for each
(`src/components/made.ts`). So it stands in any list of parts, and the Studio edits it as any repeat.

Decided 2026-12-27: `$each` in a list is a container in the Studio's structure: added, dragged, filled
and made a tangram like a group (`src/studio/draft.ts`). `$if` is a setting of the part in it. No
component was added for them: it would draw a box between a section and its cards. `render` may hold several parts, and
`heading` stands before what is made; `split` gives the part a list of so many. A loop saved as a tangram is held in a `group`, whose cards go to
the section around it.

Open: the shape of that first version (4.1 and 7), until the maintainer has reviewed it.
