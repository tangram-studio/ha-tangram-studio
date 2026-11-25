# Plan: replicate Ido's dashboard with Tangram Studio

Proposed 2026-11-24; Ido's decisions of 2026-11-25 are in section 6. Phases 0 to 4 were built
after it (section 7). Measured read-only on Ido's Home Assistant
(2026.11.3, main dashboard). Names of people, rooms' entities and devices are left out on purpose,
because this repository will become public.

## 1. What is on the dashboard

Six views, 233 kB of configuration. 272 distinct entities outside the Lab view, out of 1,785.

| View | Size | What it is |
|---|---|---|
| Home | 27 kB | One column: people, doorbell, then 9 rooms shown only to whoever is in them |
| Overview | 107 kB | The same devices by function: lights, utilities, sockets |
| System | 52 kB | Readout rows, service switches with a status line, graphs, a sign-in pop-up |
| Lab | 22 kB | Experiments. Not a target |
| Cameras | 13 kB | Live cameras, notification switches, floodlights |
| Alarm | 11 kB | Alarm panel and detector rows |

Custom cards in use, all views (Lab included): 149 Bubble cards. Outside Lab: 41
`template-entity-row`s, plus layout-card, Mushroom badges and card-mod in single places.

| Bubble card | Count | Notes |
|---|---|---|
| Slider button | 61 | 56 use step 5; 39 fill from the left with the value on the right |
| State button | 43 | 28 are sockets; the rest are appliances and status |
| Switch button | 19 | Most toggle by double tap on the body |
| Climate | 18 | 16 share one configuration shape, entity aside; 2 are a towel rail |
| Select, media player | 3 + 3 | |
| Name, pop-up | 1 + 1 | |
| Sub-buttons inside them | 220 | 120 have a visibility condition; 27 are dropdowns; 4 are sliders |

## 2. Where the pain is

1. **Sockets.** 28 cards, 82 kB: **76% of Overview and 35% of the dashboard.** Every card is the
   same shape (27 have two gangs, 1 has one). A Python script generates them, because they are not
   maintainable by hand. Each power button exists twice so that it needs a double tap while the
   child lock is on.
2. **The same device twice.** 41 of Home's 45 Bubble cards are on Overview too. 22 of Overview's
   cards are identical to Home's apart from visibility, so every change is made twice.
3. **CSS and JavaScript as configuration.** 45 `styles` values run JavaScript. They do a few jobs:
   colour an icon by status, grey out and disable a card, tint one sub-button.
4. **Conditions.** 176 `state` and 24 `user` conditions. Each room on Home repeats the same
   "this user, in this room" block.

Entity capabilities that the replica must handle: lights with colour temperature (22), of which 14
also have xy and 1 rgb colour, and 4 brightness-only; 5 covers, all with position; 10 heat-only
climates, 9 with a target temperature and 1 that is driven by presets; 1 fan; 6 media players; 11
selects. 319 of the 1,785 entities were unavailable or unknown when read, so those states are
everyday ones.

## 3. Covered today, and missing

**Covered, by the current schema (not yet tried against these entities):** light, cover and fan
sliders with step, range and relative drag; sub-buttons with their own entity and actions; Jinja
titles and subtitles; design options; `perform-action` and confirmation through Home Assistant's
actions. Of the 22 light sliders on Overview, 21 need nothing new except choosing where the value
sits; the other needs an icon that follows its state.

| # | Missing | Needed by |
|---|---|---|
| G1 | Separate actions for the icon and the body | Switches, sockets, appliances, status cards |
| G2 | Icon, colour and name that follow state or a template | Appliances, status, festive lights |
| G3 | Conditional settings: "when X, change these options" (see 4.1) | Sockets, disabled curtains, offline cameras |
| G4 | Show or hide a sub-button by condition | 120 sub-buttons |
| G5 | Switch look: the body is tinted while on | 19 cards |
| G6 | Disabled look that also blocks input | Curtains while the alarm is armed, cameras |
| G7 | Dropdown: as a card and as a sub-button | 27 + 3, and every climate card |
| G8 | Climate card: value, plus/minus, mode dropdown | 18 |
| G9 | Section tangrams, holding Tangram cards and ordinary Home Assistant cards | Rooms, shared device groups |
| G10 | Readout row: icon, name, secondary text, value, status colour | 41 rows |
| G11 | Media player | 3, plus 4 core media controls |
| G12 | Slider value position | 39 sliders |
| G13 | Badges with template content and status colour | 2 Mushroom badges |

## 4. Three design decisions

### 4.1 One mechanism for conditions: `when`

Any component may carry a list of overrides, applied in order while their condition holds:

```yaml
type: sub_button
entity: { $param: gang }
tap_action: { action: toggle }
when:
  - if: { condition: state, entity: { $param: lock }, state: "on" }
    set: { tap_action: { action: none }, double_tap_action: { action: toggle } }
```

Conditions use Home Assistant's own visibility format (`state`, `numeric_state`, `user`, `and`,
`or`, `not`), which covers those in use except one template. `set` takes the
component's own options plus `hidden`, `disabled`, `icon` and `color`. This gives G3, G4 and G6,
most of G2, and replaces nearly all of the JavaScript. A test of availability must be explicit, so
missing data shows grey and never a healthy colour.

A dashboard condition only changes what is shown. It is not access control; Home Assistant's
permissions are.

### 4.2 Two kinds of tangram

- **Patterns, with parameters:** `light`, `curtain`, `radiator`, `socket`, `guarded_switch`,
  `appliance`.
- **Shared instances, without parameters:** one tangram per device or room group, for example a
  garage group, placed on both Home and Overview. This is what removes the duplicated cards;
  patterns alone would only make each copy shorter.

The socket pattern takes a name, the lock, two gangs and the last-switched sensor. The single-gang
socket gets its own small tangram, so no loops or conditional structure are needed yet.

### 4.3 Templates in more fields

The architecture allows Jinja only in text fields. Decided: also allow it, explicitly as
`{ template: ... }`, in any field where a value can sensibly be computed (section 6, 3), starting with
`icon`, `color`, `name`, `hidden`, `disabled` and the conditions of `when`. JavaScript stays out. Where `when` is enough it
is preferred, since it needs no server round trip and can be validated.

## 5. Order of work

Each phase ends with something on the dev dashboard next to its Studio or dev variants, including
unavailable, unknown, missing and long-name states, at 360 px wide.

| Phase | Build | Replicates |
|---|---|---|
| 0 | Dev entities that match the capabilities in section 2, with invented names. Helpers and templates, no real data | The test bed |
| 1 | G1, G2, G5, G12, `when` (G3, G4, G6) | All 28 sockets, light and curtain cards, switches, appliances |
| 2 | Dropdown (G7), climate (G8) | Climate, towel rail, selects, service switches |
| 3 | Section tangrams (G9) | Rooms, and one definition for both Home and Overview |
| 4 | Readout rows (G10), badges (G13) | System and Alarm readouts |
| 5 (later) | Media player (G11), own visualisations | Media; the graphs on System |

Kept as Home Assistant's own cards for now: live cameras, picture-elements, alarm panel, markdown,
headings. PRD 12.1 lists camera and alarm interfaces as follow-ons. The media player is in the first
release by Ido's decision, after the basics work. The sign-in pop-up stays in Bubble Card.

**Why sockets first:** they are the largest block, their shape is fixed, and they need most of the
phase 1 features at once. Expected result, to be measured: 28 short instances and one definition in
place of 82 kB and the generator.

**Success, per phase:** every replaced card behaves the same under the same taps; a change to one
tangram reaches every place; no `styles`, JavaScript or generator; smaller configuration, reported
before and after.

**Trying it for real:** nothing goes on the live dashboard. Once a phase works in dev, a spec goes to
the `home-assistant` session for its Lab view, with Ido's yes. This needs the integration installed
on that instance, which is a separate yes.

**Interaction rules to keep:** toggles that matter use a double tap on the body, with tap and hold
set to none; icons open more-info; no hold actions on card bodies. Because these are Ido's choices
and not a universal default, they live in his tangrams, not in the library's defaults.

## 6. Ido's decisions, 2026-11-25

1. The order does not matter. Implement it all (phases 0 to 4), then Ido does a QA round and the work
   continues from there.
2. `when` is the condition mechanism. Expand it later if it proves not enough.
3. Templates everywhere they can apply: the more flexibility the better. This amends architecture
   section 6.
4. Section tangrams may contain ordinary Home Assistant cards, with the same view on flexibility.
5. The media player is in the first release, but not in this round: the basics come first. Own
   visualisations wait with it.

## 7. State of phases 0 to 4, 2026-11-25

Built and tested in a browser on the dev instance only, with invented entities (dashboard
`tangram-dev`, view Home). Not tried on Ido's instance.

| Gap | Result |
|---|---|
| G1 to G7, G12 | Options of the button and sub-button |
| G8 | `stepper` and `menu`; the `radiator` dev tangram |
| G9 | `section`, as a strategy or as a card; the `room` dev tangram |
| G10, G13 | `row`, `list`, `badge`; the `readout` dev tangram |
| G11 | Not in this round |

Left out: param lists and loops, pop-ups, a person card, graphs, editors for lists and badges (YAML
only). Adding or removing a card in a strategy section shows on the next state change (architecture
4.3). A section used through the strategy applies its `visibility`, but not `hidden` or `when`.
