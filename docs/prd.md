# Tangram Studio: Product Requirements Document

> The maintainer's design notes: how the product was decided and is built, with the evidence.
> To use Tangram Studio, read the [documentation](https://tangram-studio.github.io/ha-tangram-studio/);
> to report or suggest something, [CONTRIBUTING.md](../CONTRIBUTING.md).

Version 3, 2026-11-23. Product definition and base requirements. This document defines product
intent, user experience and requirements; it does not prescribe implementation architecture or
technology choices.

Changes since v2 (2026-11-22): product named Tangram Studio; the Studio runs inside Home Assistant
only; distribution, naming and repository decisions recorded (section 9). Updated 2026-11-23:
distribution is the Home Assistant Marketplace as a single integration; licence AGPL-3.0 (section 9).

## 1. Product overview

Tangram Studio is a library of configurable, composable Home Assistant dashboard components, built
around **component blueprints** and shipped with a **Studio** for building and testing components
in isolation. It targets users who want more control and consistency than existing cards give,
without building every element from scratch.

Users define a component, card or section once as a component blueprint, then
reference it in many places. Changing the blueprint updates every instance; instances supply
declared parameters and slot content.

The Studio plays the role Storybook plays for frontend teams: every component and blueprint can be
rendered across its variants, sizes, themes and entity states. It runs inside Home Assistant.

**Goals:** a useful open-source project that people adopt and add to.

## 2. Problem statement

Users who build highly customised Home Assistant dashboards duplicate configuration and keep copies
in sync by hand, because reuse is not available at every dashboard level.

- Existing cards may not offer the required combination of functionality, options and visual
  behaviour.
- Complex elements are assembled from several cards, with repeated configuration and inconsistent
  interaction patterns.
- Existing templating tools reuse cards, but not sections, and do not define
  parameter types or override rules (see section 11).
- Some visualisation components are hard to customise precisely or misbehave in particular layouts.
- There is no way to see a component across all its states (unavailable, unknown, missing history,
  long names) before it reaches a real dashboard.
- Configuration should work as a source of truth, including when edited through an AI coding
  assistant.

## 3. Target users

**Primary:** advanced Home Assistant users who build and customise their own dashboards.

- Comfortable with YAML and entity-based configuration.
- Want detailed control over appearance, layout, behaviour and data presentation.
- Maintain several dashboards, rooms or installations and benefit from reuse.
- Prefer explicit, inspectable configuration over hidden or duplicated state.
- Use AI coding tools and want configuration that can be read and edited reliably.

**Secondary:** users who want sophisticated components without designing each one themselves.

**Contributors:** developers building or extending components, who use the Studio to develop and
test them.

## 4. Product principles

- **Configurable:** expose meaningful options rather than a fixed appearance or interaction model.
- **Composable:** components work alone and as building blocks for larger ones.
- **Reusable:** definitions are referenced, never copied.
- **Declarative:** configuration is explicit, inspectable, versionable and a source of truth.
- **Typed:** every parameter a blueprint accepts is declared, so invalid configuration is caught
  and explained.
- **AI-friendly:** a predictable structure an AI assistant can read and edit without undocumented
  UI state.
- **Consistent:** components share interaction, layout and visual behaviour.
- **Testable:** every component can be seen in every state it can reach before it ships.
- **Local-first:** core functionality works within Home Assistant without a hosted service.

## 5. Core capabilities

### 5.1 Component library

Purpose-built components with a meaningful range of configuration, not a small set of fixed
presentations. Product areas to explore, not all committed for the first release:

- Controls and control surfaces: remotes, media, lighting, climate, room controls.
- Information and status: presence, security, alarm, sensor status.
- Camera and doorbell interfaces, including two-way audio or quick responses where the device and
  integration expose them.
- An entity's history as a graph.
- Scenes and household modes: holiday, guest, away.

Component capability must reflect what Home Assistant entities, services and integrations actually
expose.

### 5.2 Charts

The [graph](components.md#graph) component draws an entity's history, and stays. Improving it, and chart components beyond it, are out
until after 1.0 (decided 2026-12-23). Until then, a card from a charting library goes
[inside a tangram](tangrams.md#any-card-in-a-tangram) and gains its parameters and variants.

### 5.3 Component blueprints

A component blueprint is a named, reusable definition; an instance references it and supplies its
inputs. Blueprints exist at three levels:

| Level | What it defines | First release |
|---|---|---|
| Part | A button, indicator, chart or control | Yes |
| Card | A complete card, often composed of parts | Yes |
| Section | A group of cards and their layout | Yes |

What a blueprint draws decides its level; nobody has to say it.

**Parameters.** A blueprint declares every parameter it accepts: name, type, default, whether it
is required, and a description. An instance may set only declared parameters; anything else is a
validation error with a clear message.

**Slots.** A blueprint can mark named places where an instance supplies its own content, such as a
card in a section or an extra control in a card. Slots are how instances vary structure without
copying the definition.

**Overrides.** An instance sets what the blueprint offers as a parameter or a slot, and any option can be
made one (decided 2026-11-24). It cannot override other keys.

**Nesting.** A blueprint may reference blueprints at its own level or below (section → card →
part), never above. Reference cycles are errors. Parameters reach a nested blueprint only when
the parent passes them explicitly; there is no implicit inheritance.

**Propagation.** Changing a blueprint updates every instance that references it. If a change makes
an instance invalid, that instance shows a clear error and keeps its last valid render; it never
fails silently.

**Inspection.** Users can see which instances use a blueprint, which settings come from the
definition and which from the instance.

### 5.4 Shared sections

A section can be defined once and reused across dashboards, keeping its structure and shared
settings everywhere it is used. This makes cross-dashboard consistency practical.

### 5.5 Configuration and dynamic values

Configuration is declarative and designed to be edited directly. Dynamic values and Home Assistant
templates are supported where the platform and configuration context support them. The
documentation states which fields accept which kinds of dynamic expression; not every field
supports Jinja.

- A published schema covers every component and blueprint, usable for validation and editor
  support.
- Examples are complete, realistic and documented.
- Invalid or unsupported configuration produces an understandable error.
- Ordinary changes never require a graphical editor.

## 6. The Studio

The Studio is where components and blueprints are built, previewed and tested in isolation, the
way Storybook works for frontend component libraries. It is a development and inspection tool, not
a dashboard editor.

### 6.1 Where it runs

The Studio runs inside Home Assistant, as part of the same product, not as a separate app. It
renders components with the same code that renders them on a dashboard, so what the Studio shows is
what the dashboard shows. It can render against the user's real entities and against mocked entity
states, so states that are rare or hard to reproduce (unavailable, unknown, missing history) can be
seen on demand.

### 6.2 Capabilities

- Browse every component and blueprint, with its documentation and declared parameters and slots.
- Render each one across named variants: different parameters, slot contents and configurations.
- Switch entity states, including unavailable, unknown, missing history and unusually long names or
  values.
- Preview at the dashboard sizes and layouts Home Assistant supports, and in light, dark and custom
  themes.
- Edit configuration live, with schema validation and clear errors.
- Inspect a blueprint: its instances, and which settings come from the definition versus each
  instance.
- Show deprecation warnings for components and parameters scheduled for removal (see section 8).
  They appear in the card editor and the browser's console too (section 13).

### 6.3 Why it matters

The Studio is how requirement R10 and section 7.3 (unavailable entities, missing data, every
layout) are verified rather than assumed. It also makes the project easy to demonstrate and to
contribute to.

## 7. User experience requirements

### 7.1 Creating and configuring

- Users add a component to a dashboard and configure its data, appearance and behaviour.
- Users turn a component or composed structure into a named component blueprint and reference it
  elsewhere.
- Users can tell which settings belong to the shared blueprint and which to an individual instance.
- Users configure components without knowing implementation details.

### 7.2 Composition

- Users combine components into cards and cards into sections.
- Users reuse a card or section across dashboards.
- Composition produces coherent layout and consistent behaviour.
- Nesting rules (section 5.3) are documented and enforced with clear errors.

### 7.3 Responsive and reliable presentation

- Components stay usable at every dashboard size and layout Home Assistant supports.
- Loading, unavailable, unknown and missing-data states are handled deliberately.
- Controls show their state and give predictable feedback.
- Nothing depends on a single fixed layout or screen size.

## 8. Versioning and compatibility

The library follows semantic versioning: breaking changes ship only in major versions, and minor
versions stay backward compatible.

- **Deprecations** are used only when a breaking change is known to be coming, to warn users ahead
  of it. They are shown in the Studio, the card editor and the browser's console, never on a card.
- **Broken instances** (for example after a user changes their own blueprint) show a clear error
  and keep their last valid render (section 5.3).
- **Running several library versions side by side** is desirable, so users can migrate dashboards
  gradually. It is to be explored, not a committed feature.
- **Supported Home Assistant version:** 2026.10 and later (section 13). From 1.0 a minor version may raise
  the oldest.

## 9. Distribution, naming and repository

| What | Decision |
|---|---|
| Product name | Tangram Studio |
| GitHub | Org `tangram-studio`, repo `ha-tangram-studio` |
| Repository layout | One repo for the component library and the Studio; they share the renderer, the schema and the version |
| Distribution | The Home Assistant Marketplace, which replaces HACS from Home Assistant 2026.11 and keeps HACS's catalog (`hacs/default`) and `hacs.json` ([Marketplace publishing docs](https://contributors.home-assistant.io/marketplace/)). It ships as one custom integration that also carries the frontend (decided 2026-11-23) |
| Packaging | One integration, domain `tangram_studio`, in `custom_components/tangram_studio/`. It serves the card code and the Studio's sidebar panel itself, so users install one thing and add no dashboard resource. The Marketplace allows one item of one type per repository, and a dashboard plugin cannot register a sidebar panel |
| Licence | AGPL-3.0: free to use, copies and modified versions must stay AGPL and open; use in closed software needs a separate licence from the project. Contributors sign an agreement (`CLA.md`) so that separate licences stay possible |
| npm | Not needed for the first release. Scope `@tangram-studio` is registered for later use, e.g. an SDK or schema package for third-party components |

Name checks, 2026-11-22: no "tangram" entry in the HACS default integration, plugin or theme
lists and no matching topics on the Home Assistant community forum. The bare npm name `tangram` is
taken by an unrelated WebGL map library. "Tessera" was rejected because two Home Assistant
dashboard projects already use it.

## 10. Base requirements

| ID | Requirement | Priority |
|---|---|---|
| R1 | A cohesive library of configurable Home Assistant dashboard components. | Must |
| R2 | A user can define a component blueprint and reference it in multiple places. | Must |
| R3 | Blueprints work at part, card and section level. | Must |
| R4 | Changes to a blueprint are reflected in every instance that references it. | Must |
| R5 | Instances accept only declared, typed parameters; undeclared input is a validation error. | Must |
| R6 | Users compose components into cards and cards into reusable sections. | Must |
| R7 | Configuration is explicit, inspectable and suitable for version control. | Must |
| R8 | A published schema and documented examples cover every component and blueprint, sufficient for AI-assisted editing. | Must |
| R9 | Improvements to the graph, and chart components beyond it. | Out until after 1.0 |
| R10 | Unavailable, unknown or unsupported entity capabilities are handled clearly. | Must |
| R11 | Core functionality does not require an external hosted service. | Must |
| R12 | The project suits public development and community contributions. | Must |
| R13 | Blueprints can declare named slots that instances fill. | Must |
| R14 | Nesting references only the same or lower levels; cycles are errors; parameters pass explicitly. | Must |
| R15 | An instance made invalid by a blueprint change shows a clear error and keeps its last valid render. | Must |
| R16 | A Studio inside Home Assistant renders every component and blueprint across variants, real and mocked entity states, sizes and themes. | Must |
| R17 | Breaking changes ship only in major versions; what is on its way out is deprecated first, with a warning (section 13). | Must |
| R18 | Any option can be made a parameter and overridden at every level; nothing is exposed by default. | Must |
| R19 | Several library versions can run side by side. | Explore |

## 11. Prior art and differentiation

Existing tools substitute variables into card templates; none offers reuse at every level with
typed parameters, defined override rules, instance inspection or a component studio. Based on each
project's own documentation, read 2026-11-22.

| Tool | What it reuses | Sharing across dashboards | Parameters |
|---|---|---|---|
| [decluttering-card](https://github.com/custom-cards/decluttering-card) | Any card; picture-elements | Templates at the dashboard root; docs show YAML mode only | `[[var]]` substitution with defaults; override rules not documented |
| [streamline-card](https://github.com/brunosabot/streamline-card) | Any card; badges; picture-elements | Global templates file, or per dashboard in UI mode | `[[var]]` substitution, defaults, JavaScript-evaluated keys; override rules not documented |
| [HA strategies](https://contributors.home-assistant.io/frontend/custom-ui/strategy/) | Generated dashboards, views and sections | Options passed per use | Free-form options to JavaScript code; output inspectability not documented |

button-card templates were not verified: its README has no templates section, and the docs site
was not read.

Strategies are the only built-in mechanism that works at section and dashboard level, and may be
worth evaluating as an implementation route. That decision belongs to the implementer.

**Differentiation:** reuse at part, card and section level; declared, typed
parameters and slots; explicit nesting rules; inspectable relationships between blueprints and
instances; and the Studio.

## 12. Scope, non-goals, quality and success

### 12.1 First release

The first releases proved the component blueprint model and the Studio with a small set of
components; the library has grown since.

- A small, useful set of configurable components.
- Component blueprints at part, card and section level, with parameters, slots and nesting
  rules.
- The Studio, inside Home Assistant.
- A published schema, documented configuration, examples and limitations.

**After 1.0:** a marketplace for packs of tangrams that others made, its own and not Home Assistant's
(decided 2026-12-31). A pack is sent as a pull request to one repository of the project's, holds no
JavaScript, and may move into the library. A pack is a folder (decided 2027-01-01): a small `pack.yaml`
with its name, author, description, version and the Tangram Studio version it needs, one file for each
tangram in `tangrams/`, and `themes/` and `pictures/` where it has any, as the library itself is laid
out. One can take a pack whole or only some of its tangrams, with the parts those are made of. The single
file that the Studio exports stays, to share a few by copy and paste.

**Candidate follow-ons**, ordered later by feedback and feasibility: advanced control surfaces and media remotes, camera and doorbell interfaces, presence, security and
alarm interfaces, scene and household-mode interfaces.

### 12.2 Non-goals

- Replacing the Home Assistant dashboard system.
- A general-purpose visual dashboard editor. The Studio previews and tests components; it does not
  lay out dashboards.
- Until after 1.0, chart components of its own beyond the graph (5.2).
- A generic monitoring or log-inspection interface for AI agents.
- A cloud account or hosted backend for core functionality.
- Jinja support in every configuration field.
- Device or integration features Home Assistant does not expose.

### 12.3 Quality attributes

- **Visual quality:** consistent, polished rendering and interaction.
- **Configurability:** options are meaningful, discoverable and documented.
- **Predictability:** the same configuration always produces the same result.
- **Maintainability:** shared definitions reduce duplication and drift.
- **Performance:** responsive with live, frequently changing data.
- **Accessibility:** interactive elements work with keyboard and assistive technology.
- **Compatibility:** supported Home Assistant versions are documented (section 8).

### 12.4 Success criteria

Success is judged by real use and feedback, not download counts.

- A user creates a card blueprint, uses it in several places, and changing it updates every
  instance without repair.
- A user reuses a section across dashboards with a consistent result.
- A user configures a component well beyond a fixed set of presets.
- Every shipped component can be viewed in the Studio in all its entity states.
- Users who have tried existing alternatives consider the components reliable and customisable.
- The project attracts useful issues, feedback, contributions or adoption from the community.

## 13. Open questions

To be answered through product exploration or by the implementer, not assumed here.

**Product (the maintainer decides)**

- What is the right balance between ready-made components and primitives users compose themselves?
- How are community contributions and component quality maintained as the library grows?

**Decided 2026-11-23**

- **First components:** start from the basics. The inspiration is Bubble Card, taking the good
  parts of Mushroom and Ultra Card. Work begins with one simple card, then builds on it:
  sub-buttons, title and subtitle controls, a slider, icons and similar building blocks.
- **Dashboard modes:** cards work on dashboards edited in Home Assistant and on those kept in YAML. Everything
  can be set in the interface; YAML is there for those who want it (2026-12-25).
- **UI-managed tangrams, 2026-11-25:** early rather than late, inspired by the component libraries
  above, starting from a working first version that is then improved.
- **Studio actions:** the Studio can trigger real actions on entities. It is a playground for
  testing, viewing and managing components and blueprints.
- **Name:** users know a component blueprint as a **tangram**. Documentation and UI must make it
  plain that a tangram is a blueprint for components, distinct from Home Assistant's automation
  blueprints.
- **Overrides (R18), 2026-11-24:** full flexibility through parameters. A user can make any option a
  parameter and override it at every level; nothing needs to be enabled by default.
- **Studio access:** administrators only.
- **Installation:** one click in Settings after installing from the Marketplace.

**Decided 2026-12-09**, after the first outside review of the documentation site:

- **Tangrams as files:** the Studio can save tangrams as YAML files in `config/tangram/`, not
  only in Home Assistant's storage, so a user can keep them in git. How it is offered is to be
  proposed before it is built.
- **Home Assistant versions:** support the latest release and the one before, and further back
  as far as it costs nothing: no feature lost, no part measured differently from Home Assistant's
  own. Measured, then stated in the documentation. Measured the same day: 2026.10 costs nothing
  (2026.9 breaks the Studio's Themes page; 2026.8 and older cannot load the integration, which
  uses `probatio`), so the floor is 2026.10, and CI tests it with the latest and
  previous releases.
- **Deprecation from 1.0:** an option or behaviour on its way out keeps working, with a warning in
  the card editor and the browser's console, until the next major version: what works in 1.0 works in every
  1.x. A component's defaults stay as long. Stated in the documentation. Before 1.0 the 0.MAJOR.MINOR rule stands: a 0.MAJOR release
  may break, a 0.x.MINOR one never does.
- **From 1.0, updates do not change what is used, 2026-12-31:** a ready-made tangram or theme that somebody uses
  stays as it was until they take the new version in the Studio, one at a time or all at once. Fixes reach
  everyone at once, and a major release moves everyone. How a component itself is drawn is not covered.
- **No dashboard level, 2026-12-17:** tangrams stop at sections. A whole dashboard is views and a
  layout of sections, which Home Assistant's editor already does, and a dashboard made from a
  tangram could not have its cards edited there without cutting the link to it. UI-managed
  dashboards (above) are unaffected: they are about tangrams working in Home Assistant's editor.
- **Comparisons and migration:** the documentation has a page for each library users are likely to
  come from (Bubble Card, Mushroom, streamline-card, decluttering-card), each with a comparison and
  a guide to moving over.

**Implementation (implementer researches and proposes)**

Answered by `docs/architecture.md`, approved 2026-11-23 (its section 10); kept here for the
record.

- How blueprints are stored and resolved so one definition reaches every dashboard, including
  parameters and slots.
- Which dynamic expression types each configuration field supports, given Home Assistant's
  differing template capabilities.
- Whether several library versions can run side by side, and how (R19).

## 14. Summary

Tangram Studio is a reusable, configurable component system for Home Assistant dashboards. Its core
is the component blueprint: define once at part, card or section level, reference
anywhere with typed parameters and slots, and update every instance by changing the definition. The
Studio, running inside Home Assistant, lets every component be built, previewed and tested across
its states. The first release proves both with a small set of excellent components, open source and
community-oriented.
