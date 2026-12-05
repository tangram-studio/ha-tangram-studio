# Work plan: the standard cards, to full polish

Written 2026-11-27, for work done without Ido's input until his next review. Camera, media and
charts are out of scope here (his instruction). The product is `docs/prd.md`, the architecture
`docs/architecture.md`, the earlier gaps G1 to G13 `docs/replication-plan.md`.

Every item ends with something on the dev dashboard and in the Studio, tested in a browser on the
dev instance at 360 px and wider, in light and dark, with unavailable, unknown and long-name states.
Nothing goes on Ido's Home Assistant. Nothing is committed without his yes.

## 1. Where we are

Built: `icon`, `text`, `slider`, `sub_button`, `stepper`, `menu`, `button`, `row`, `list`,
`badge`, `ha_card`, `section`; `when`, `visibility`, `{template: ...}` in most fields; tangrams at
primitive, card and section level with params and slots; the Studio with a form editor, file
editing, rename and aliases; editors for conditions, conditional options and menus.

## 2. What the live dashboard still needs

Measured in Ido's dashboard config (structure only; names and entities are not recorded here).
These are cases where a card was patched with `styles` JavaScript or a long template because the
card itself had no option. G1 to G13 covered most of them; these remain.

| # | Workaround on the live dashboard | Count | What we add |
|---|---|---|---|
| L1 | Icon colour picked by a JavaScript chain over several states (error red, paused amber, running green, else grey) | 7 | A state-to-value map, usable for `color`, `icon`, `background` and text: `{map: {error: red, pause: warning}, default: green}`, reading the component's entity or another one |
| L2 | "Since 14:05" / "3 Dec" built with a 7-line Jinja template | 28 | A time format on text items: `{last_changed: ..., format: time-or-date}` (also `relative`, `time`, `date`, `datetime`), with an optional other entity, so no template is needed |
| L3 | A busy indicator: the state text pulses while an attribute is true; an icon spins while on | 4 | `animation` on icon and text (`pulse`, `spin`, `blink`, `none`), settable from `when` |
| L4 | Disabled while another entity holds: greyed, input blocked, slider fill grey, subtitle says why | 4 | Have `disabled` grey the slider fill and every sub-button; a `disabled_text` shorthand. Check the curtain replica matches tap for tap |
| L5 | "Offline" subtitle and grey look while the entity has no value | 4 | One documented availability behaviour for every component (grey, "Unavailable" text, input blocked), plus sub-buttons that hide while their parent is unavailable (`hide_when_parent_unavailable` is used 6 times) |
| L6 | Slider fill as a gradient (temperature) | 2 | `slider_color` accepts a gradient |
| L7 | An icon-only button: background, name and container hidden, 56 px wide | 1 | An icon-only layout of `button` |
| L8 | Icon on/off by template (`string-lights` vs `-off`) | 2 | Covered by `when` or L1; make the editor offer it |
| L9 | Text of another entity in a subtitle (`{{ states(other) }}`) | 8 | Text items that name an entity: `{state: other}`, `{attribute: x, entity: other}` |

Stays as it is: the sign-in pop-up (JavaScript that closes itself), picture-elements, alarm panel,
markdown, headings.

**Trying it on the real instance (Ido, 2026-11-28).** Once the library is stable enough, it is
installed on Ido's Home Assistant (through the `home-assistant` session, as a spec). The dashboard in
use is not changed at all: a new dashboard, visible only to Ido's user and the MCP user, recreates
everything it has with the library, and only then do improvements start.

## 3. What the reference cards offer, against ours

From the Bubble Card and Mushroom READMEs and Mushroom's per-card docs, and the Ultra Card README,
read 2026-11-27. The Bubble sub-button and module sections were read only in summary, so those
rows are claims until checked against the code.

| # | They have | We have | What we add |
|---|---|---|---|
| R1 | Bubble `card_layout`: normal, large, large with 2 rows, large with a sub-button grid; `rows` | `horizontal`, `vertical`, `grid_options` | A sub-button grid and a two-row layout; sub-buttons that wrap rather than overflow |
| R2 | Sub-button `content_layout` (icon left, top, bottom, right), `fill_width`, `width`, `custom_height`; slider sub-buttons `always_visible` | Icon and content, fixed size | Those four, as options of `sub_button` |
| R3 | Slider: value position `center` and `hidden`; light `white_temp`; hue with forced saturation; `allow_light_slider_to_0`; read-only sliders for any numeric sensor (battery) | Most slider options; `start` and `end` value positions | `center`, a fixed saturation for hue, slide to 0 for lights, read-only for any numeric entity with `min` and `max` |
| R4 | Cover: open, stop and close buttons, tilt buttons placed top, bottom, left, right or hidden, own icons and services; Mushroom `show_buttons_control`, `show_tilt_position_control` | A position slider; buttons only as hand-made sub-buttons | A `cover` control set (buttons, tilt) as a part of `button` |
| R5 | Climate: dual setpoint, hide low or high, `state_color`, main buttons position and alignment | `stepper` and `menu` | Dual setpoint (low and high) in one stepper row, colour by HVAC action, button alignment |
| R6 | Dropdowns over remote `activity_list` and alarm `alarm_modes` | 13 lists | `activity_list`; alarm modes wait with the alarm interface (PRD 12.1) |
| R7 | Mushroom fan: percentage, oscillate, direction, `icon_animation`; vacuum `commands`; number `display_mode` slider or buttons; lock; humidifier target | Slider, stepper, sub-buttons by hand | Control sets for fan, vacuum and lock, like R4; spin from L3 |
| R8 | Mushroom light: brightness, colour temperature and colour controls, `use_light_color` for icon and slider | Sliders per control; tint | A colour control (hue and saturation together), and checking light colour reaches icon, tint and slider in every mode |
| R9 | Conditions `time`, `location` and `template` (Bubble) | HA's `state`, `numeric_state`, `screen`, `user`, `and`, `or`, `not`; templates through `{template}` | `time` and `location` if Home Assistant's own condition format has them (to check), so the format stays HA's |
| R10 | Mushroom chips: a row of small items with `alignment` (start, end, center, justify); types action, back, conditional, entity, light, menu, spacer, template, weather | `badge` | A `badges` row (card and section level) with alignment and a spacer; back and weather as badge content |
| R11 | Mushroom title card with templated title and subtitle and their own tap actions; Bubble separator | HA's heading card | A `heading` component with the text model, sub-buttons and actions |
| R12 | Mushroom template card `badge_icon`, `badge_color`, `badge_text`: a small badge on the icon | None | A corner badge on `icon`, settable from `when` |
| R13 | Mushroom `features` and `features_position`: HA's own card features inside the card | None | Embed HA card features in `button`, so every feature HA adds is available (to check: whether the feature elements can be created from a custom card) |
| R14 | Bubble `scrolling_effect` for long names | Truncation | Scrolling text as an option, off when the user prefers reduced motion |
| R15 | Ultra: a 4-tab editor (General, Actions, Logic, Design), a preset gallery, per-user visibility, embedded native cards | Editor sections, tangrams, `user` condition, `ha_card` | Group the form editor the same way; the gallery is a tangram list (section 5) |
| R16 | Bubble `--bubble-*` CSS variables for every surface; Mushroom themes | `--tangram-*` for card style | Document them, and cover every colour and size the components draw |

Not taken: Bubble pop-ups, footer and horizontal button stack, calendar and modules, Ultra's
drag-and-drop builder and cloud features (section 5, or out of scope).

## 4. Work streams, in order

**S1. Studio test bed (PRD 6.1, 6.2), first, because everything after is checked with it.**
Mocked entity states per preview: unavailable, unknown, missing, long names and values, and any
state or attribute typed in. Named variants saved with a tangram. Light, dark and other installed
themes. Width presets (360 px, a section column, a full row). Inspecting a tangram's instances and
which settings each overrides. Mocks never reach a real entity; actions on mocked entities are
blocked and say so.

**S2. The live-dashboard gaps L1 to L9,** each replayed in the dev replicas until they match the
live cards tap for tap, with the configuration size before and after.

**S3. The reference gaps R1 to R16,** in the order R3, R2, R1, R4, R5, R7, R8, R12, R10, R11, R14,
R9, R13, R6, R16 (small and widely used first).

**S4. Standard cards as dev tangrams,** one per domain, each built only from the primitives, each
viewed in every state: light (dimmable, white, colour), cover (position, tilt, buttons only), fan,
climate (single and dual setpoint), humidifier, water heater, valve, lock, vacuum, number and
input_number, select, switch and input_boolean, scene, script and button, sensor and binary_sensor,
person, update, and room and device-group sections. Any card that cannot be built cleanly becomes a
gap and goes back to S2 or S3.

**S5. Editors for everything,** done with each feature rather than after: every new option in the
form editor; conditions and menus for sub-buttons in the dashboard editor (still YAML);
editors for lists, badges and sections; the editor grouped as General, Actions, Conditions, Look.

**S6. Polish across all components:** keyboard and screen-reader use (PRD 12.3), right-to-left,
reduced motion, frequent-update performance, loading the editors lazily (main bundle now about
75 kB gzip), consistent sizes and spacing between components, a screenshot check per component and
state to catch regressions, and documentation per component with examples.

Approved by Ido 2026-11-28, designed in `proposal-next.md`. **Order agreed with Ido 2026-11-28:**
S7 (done), S14, S8, S9, S10, S11, S15, the trial on his Home Assistant (section 2), S12, S13.
**Confirmed by Ido 2026-11-29:** S10 and S11 now, then the docs site (S15), then the trial on his
Home Assistant; S16 is added; accessibility (S12) and translations (S13) come last, after
everything else, as what matters only before the official release.

**S7. Parameter lists and loops:** a `list` parameter with fields per item, and `$each`, `$item`,
`$index` in a tangram's render; editors for both.

**S8. Reordering by drag in the editors:** one small pointer-events module of our own, also moving
parts between lists; the arrows stay for the keyboard. Built; see `architecture.md` section 7.

**S9. Pop-ups:** a `popup` card in the browser's own `<dialog>`, opened by `#hash` or by a `popup`
action (Home Assistant's cards through `fire-dom-event`), closed by back. Built; see
`architecture.md` section 7.

**S10. Footer:** a fixed bar of badges that navigate or open pop-ups, marking the current one.
Built; see `architecture.md` section 7.

**S11. Visual builder in the Studio:** a palette dragged into the preview, parts moved in place,
card widths set by dragging; no free positioning. Built; see `architecture.md` section 7.

**S14. YAML export and import in the Studio (Ido, 2026-11-28):** so people can share tangrams
they make; a marketplace of components is for a later brainstorm. Before S8. Built; see the
progress entry and `architecture.md` section 7.

**S15. Documentation and reference site (Ido, 2026-11-28), published with GitHub Pages:** after
S11, once the features have settled; `components.md` is most of its content. GitHub Pages
publishes from a private repository only on a paid plan (GitHub's docs), so the repository is
public by then or the organisation's plan allows it. Built in `site/` (decisions in
`architecture.md` section 10); published at https://tangram-studio.github.io/ha-tangram-studio/
since the repository went public (2026-11-29). Later: a live
playground of the components (Ido, 2026-11-29).

**S18. Live examples on the site (Ido, 2026-11-29):** the Examples pages draw each variant live
instead of its screenshot, and it can be pressed; a variant that needs Home Assistant itself keeps
its screenshot; the licences of what is taken from others checked. Built; see `architecture.md`
section 10 and the progress entry. The playground (editing the parameters on the page) is still
later.

**S17. The Studio at every width (Ido, 2026-11-29):** it was cramped in a window that is not
full screen, and has to work on a phone; before the trial. Built; see `architecture.md` section 7.

**S16. Home Assistant's own way of editing, wherever it has one (Ido, 2026-11-29):** a conditions
editor that works like Home Assistant's own (the visibility tab of its card dialog), in place of
the YAML boxes for `visibility`, `when`, `trigger` and `$if`, and the same for any other option
that has a native way in Home Assistant. Candidates to check in the build, each against what Home
Assistant 2026.11 offers and promises to custom cards: card features, actions (partly done through
the `ui_action` selector), templates (its template editor), and a card's size in a section (its
layout tab). Where the only native way is internal to Home Assistant, the choice is put to Ido, as
with the dialogs in S9. Not ordered yet; before S12 and S13.

Last of all (Ido, 2026-11-29: after everything else; they matter before the official release):

**S12. Full accessibility support, as a feature:** beyond S6's checks, every component and the
Studio and editors usable by keyboard and screen reader end to end, measured against WCAG 2.2 AA,
with what is supported documented for users.

**S13. Translations of the GUI:** the Studio, the editors and the components' own words (such as
"Entity not found") in several languages, following Home Assistant's language setting.

**S19. Themes of the library's own (Ido, 2026-12-04):** designed and approved in
`proposal-themes.md`, and built for 0.1.1: themes from the integration (`shipped/themes/`: Default,
Blue, Slight rounding), from `config/tangram/themes/` and from the Studio (`src/tangram/themes.ts`,
`src/studio/themes-page.ts`); a global theme as a style sheet on the page root; `theme:` on every
part and tangram use, which also takes a Home Assistant theme's name; a theme picker in the
editor's previews. The 20 `std_*` tangrams ship in `shipped/tangrams/`, read-only, listed as
Standard.

### Fixes from the trial

In `trial-findings.md`, with what 0.1.1 does about each. Ido, 2026-12-04: all of them together, in
one release.

The parity list (`trial-findings.md`, the home-assistant session, 2026-12-04) also goes in 0.1.1,
by Ido's decision. Built: type controls, full width by default, the light shade, `state_color`, and
the six new parts of `proposal-parity.md` as Ido decided them. Later, by his decision: a choice of
graph, with one of this library's own among them.

## 5. Needs Ido, later

- UI-managed dashboards, designed with him (PRD 13), before the release, once his own Home Assistant
  runs on the library (Ido, 2026-11-29).
- His re-review of the visibility panel and the Home view.

## 6. Progress

**S1, done 2026-11-27, on the dev instance only.**
- Made-up entity states and variants, shown one at a time or all at once.
- Themes, plus light and dark mode, applied to the preview alone.
- Widths measured from HA's sections view.
- Each instance listed with its own values.
- Variants added to the dev tangrams: socket, curtain, light, radiator, readout and appliance.

Seen through them, for S2 (L5):
- Unavailable looks different from one component to the next. The radiator shows no "Unavailable"
  text where the light does.
- A readout with no data is not greyed, while a missing one is.
- Templates do not see made-up states, so a template subtitle cannot be checked in a variant.

**S2 so far, 2026-11-27, on the dev instance only.**
- L1 value maps, L2 time formats, L3 animations, L7 icon-only layout and L9 text items that name
  another entity: built, with editors (text lines have rows for every item; maps are YAML).
- L4: `disabled` greys the slider fill, sub-buttons, stepper and icon, and blocks input. The curtain
  replica says why through `when`; a `disabled_text` shorthand is not built.
- L5: an offline entity reads "Unavailable" wherever a line reads its state, and its row is grey.
  `hide_with_parent` hides sub-buttons with their parent. All 6 live uses of Bubble's option set it
  to `false`, so the replicas do not need it.
- L6: a gradient in `slider_color` stays in place and is uncovered as the slider fills (checked
  with a throwaway tangram, not a replica).
- L8: the icon can follow a map; there is no dedicated "changes with state" editor yet (S5).
- New replica: `status` (map colours, pulse while starting, "since" time). The socket shows
  "Since HH:MM".

**S3, 2026-11-28, on the dev instance only.** Each item checked with unit tests and with throwaway
tangrams in the dev Studio (made-up states), deleted afterwards.
- R3: slider value in the centre; a fixed saturation for hue. Slide to 0 and read-only sliders for
  any numeric entity were already there.
- R2, R1: sub-button content left, right, top or bottom, `fill_width`, `width`, `height`; the main
  row as a grid of up to 3 rows.
- R4, R7: a `commands` block for covers (and tilt), valves, locks, vacuums and fan oscillate and
  direction, from HA's feature bits. Fan speed and number buttons were already slider and stepper.
- R5: a climate range gets a low and a high stepper; colour follows `hvac_action` as HA does. Found
  on the way: state colour variables were written with hyphens, so multi-word domains and states
  (`alarm_control_panel`, `fan_only`) missed their theme colour. Fixed.
- R8: the light's colour reaches the icon, tint, slider and card features. A combined colour
  control is not built: HA's own `light-color` feature can be used through R13 (not tried).
- R12: a corner badge on the icon. R10: a `badges` row and card with alignment; `end_badges` is the
  spacer. Back and weather badges are not built: HA has no "back" action.
- R11: no heading component; a button with a larger title and no background does it (checked).
- R14: `scroll_text`. R9: `time` and `location` conditions with HA's rules; `target` takes zone ids
  only.
- R13: `features` and `features_position` embed HA's own card features. They read states through
  Lit context, which the button now answers from its own `hass` (architecture section 5).
- R6: `activity_list` menu for remotes. Alarm modes wait (PRD 12.1); HA's `alarm-modes` feature
  is reachable through R13.
- R16: `--tangram-*` variables for every colour and size drawn, in `docs/theming.md`.
- R15 (editor grouping, gallery) is S5's.

**S4, 2026-11-28, on the dev instance only.** Twenty dev tangrams in `dev/config/tangram/standard/`,
built only from the primitives, all on made-up `demo_` entities, each with variants for its states
(on, off, offline, missing, long name), all clean in the Studio. Light, colour light (the light
with White and Colour sub-buttons in its slot), cover (position, tilt, buttons only), valve, fan,
climate (single and range), humidifier, water heater, lock, vacuum, number (slider or buttons),
select, switch and input_boolean, scene, script and button, sensor and binary_sensor, person,
update (install button, progress), a heading, a room section and a device-group section.
Found and fixed on the way:
- Fan speed read "66.00%"; units are spaced as HA spaces them ("21.5°C", "50%", "21.5 °C" only
  where HA would).
- A button, scene or input_button that was never pressed reads `unknown` and was greyed; it is not.
- A running script was not coloured: `script` was treated as stateless.
- A sub-button whose menu has no items, or whose slider has nothing to set (a fan without
  presets), now hides itself unless the entity is offline. My call; easy to reverse.
Gaps, not fixed (see the entry after S6 for the ones since fixed):
- Param lists wait on Ido (PRD 13), so the device group takes its devices through a slot. (Built in S7.)
- In a variant, "relative time" reads "now" and templates do not see made-up states. (Fixed after
  S6: a made-up state takes `last_changed`; templates still cannot, by design, and the preview says
  which made-up entities a template reads.)
- The colour light's White and Colour sub-buttons show their gradients while the light is off.
  (Fixed after S6.)
- Whether these cards ship with the library is Ido's call (section 5).

**S5, 2026-11-28, on the dev instance only.**
- One editor for a component (`tgs-part-editor`), used by every card on a dashboard: its options
  in four tabs, General, Actions, Conditions and Look (the Studio has the same tabs), and the parts
  it holds as lists, each part opening the same editor. So a sub-button on a dashboard has its own
  conditions, options that change with conditions, and menu entries, no longer YAML.
- New editors: the list, badges and badge cards (a badge that is a tangram gets the instance
  editor), and a section made from a tangram, in Home Assistant's own section dialog (its strategy
  tab). An instance's slots are lists of parts of what each slot accepts, not only sub-buttons.
- L8: any plain option (icon, colour, text, number, choice) can change with the state: rows of
  "state: value" with a value for any other state, on any entity or attribute. Templates stay YAML.
- Tests: every option of every component is in its editor, in a tab; every list of parts has an
  editor; showing and putting back every option changes nothing. That found two bugs, both fixed:
  an empty subtitle line wiped `subtitle: false`, and turning "Show subtitle" on dropped the
  subtitle that was there.
- Not done: the Studio's own option groups and the dashboard editor are two renderings of the same
  groups; the Studio adds parameters. A nested tangram inside a list is edited as YAML there.

**S6, 2026-11-28, on the dev instance only.**
- Loading: the editors are a chunk of their own, loaded when an editor opens (`getConfigElement`
  is async, which HA awaits). Every dashboard now loads 72.1 kB gzip, down from 92.9; the editors
  (5.6 kB) and the Studio (64 kB) come only when used.
- Frequent updates: a part redraws only when an entity it names, or something every part reads,
  changes (`src/ha/watch.ts`). Measured on the dev dashboard: five changes to an entity no card
  uses asked 50 parts to update and redrew none; toggling a light redrew its card with the new
  state. Templates that pick the entity, `ha_card` and HA's card features still redraw on every change.
- Keyboard and screen readers: axe-core found no violations inside any of the 20 standard cards or
  on the dev dashboard. In the Studio it found low-contrast pressed buttons and tabs (fixed: they
  are marked by border, tint and weight, not coloured text) and a link in a group's title (moved
  into the group). Left: links in the theme's primary colour on the default theme fall short of
  4.5:1 (a theme matter), heading order in the Studio, and HA's own YAML editor has no label.
- Right to left: corner badges, scrolling text and slider arrow keys follow the direction, a slider
  without a `direction` grows the way the text reads, and readings are isolated with `<bdi>` so
  "21.5 °C" keeps its order. Checked in the browser on parts placed in a `dir="rtl"` container,
  not with HA set to a right-to-left language.
- Reduced motion: a test fails any component whose CSS animates without a `prefers-reduced-motion`
  rule.
- Sizes and spacing, measured across button, row, list, badge, sub-button, stepper and slider:
  titles 14 px, subtitles and badge text 12 px, small icons 18 px in badges and sub-buttons, 24 px
  in buttons and rows, 36 px for sub-buttons, stepper buttons and badges. Consistent; nothing
  changed.
- Screenshot check: `node dev/screens.mjs` pictures every variant of every dev tangram (122) and
  compares them with `dev/screens/`; `--update` takes new ones after an intended change. Two runs in
  a row matched; a swapped picture was caught (exit 1, with a diff picture). Tangrams without
  variants were pictured with live states (since given variants; see below).
- Documentation: `docs/components.md`, every component's options with examples.

**Gaps after S6, fixed 2026-11-28, on the dev instance only.**
- A made-up state can say when it last changed (`last_changed: 15m`, or a time), so a variant can
  read "2 hours ago"; the Studio form has a field for it. The screenshot check runs on a fixed clock,
  and the eight dev tangrams that had no variants have some, so every picture (129) comes from
  made-up states rather than the live ones.
- Templates cannot see made-up states, since Home Assistant works them out; the preview now names
  the made-up entities a template reads, rather than showing their real state silently.
- A colour or white slider keeps its colours hidden while the light is off, until it is dragged.
- In the dashboard editors, a tangram in a list of cards opens in the instance editor rather than
  YAML, and a card list or slot can add one.
- Studio: links and variant names now reach 4.5:1 (the theme colour pulled toward the text colour),
  and the structure headings are in order. Left: Home Assistant's own YAML editor does not connect
  its label to the text area (in Home Assistant's forms too); not patched from here.
- Checked with Home Assistant set to Hebrew: the dashboard mirrors, sliders fill from the right,
  readings keep their order. Card error messages, which are English, now read left to right, and
  so does the Studio, whose previews keep the dashboard's direction. The editors' labels are
  English and not translated.

**S7, parameter lists and loops, 2026-11-28, on the dev instance only.**
- `type: list` with `of` (one type, or fields), `min`, `max` and a default; `$each` with `as` and
  `render`, `$item` and `$index`, nested loops, and errors that name the item. Unit tests for the
  resolver and for renaming or removing a list parameter in the Studio.
- The dashboard editor and the Studio's "Try it with" show a list as rows of small forms (add,
  move, remove; add stops at `max`, a note below `min`). The Studio's parameter editor sets the
  fields, and its tree shows a loop as "For each device in devices", edited as YAML.
- `std_device_group` takes its devices as a list (its picture is unchanged), and the new
  `socket_gangs` has one to six outlets behind a child lock. 132 pictures in the screenshot check.

**QA of the socket cards, 2026-11-28, on the dev instance only.** Asked for by Ido.
- `socket_single` is gone (Ido's yes): `socket` takes an optional `right` and is a single socket
  without it, through the new `$if` (a part drawn only while a parameter is given). My call, easy
  to reverse. `socket_gangs` stays for power strips.
- Both socket cards colour their icon as Ido's own socket card does: amber while an outlet is on,
  blue while only the lock is on, grey otherwise.
- A different look per width, approved by Ido: a `width` condition on the card's own width, a
  button option `sub_buttons_position: bottom`, and the Studio's "Only at this width", which writes
  the `when` entries for the width shown. The socket cards put their buttons below the name when
  narrower than 275 px.
- Fixed: the Studio filled a variant's missing parameters from the tangram's first use on a
  dashboard, so a variant without `right` still drew it; a variant now shows only what it gives.
  The appliance variants name their icon, which they had been getting that way.
- The room tangrams (`room`, `std_room`) take `lights`, a list of at least one, with a card for
  each, as Ido asked; the dev dashboard's living room has two.

**Asked for by Ido, 2026-11-28** (the docs site and YAML export are S15 and S14 above):
- To look into later: editing conditions with the same, or a similar, interface as Home
  Assistant's own condition editor (card visibility), since the closer the editors stay to Home
  Assistant's, the easier the library is to adopt. Ours also has conditions Home Assistant's
  lacks (`template`, `width`), and its editor is internal to Home Assistant's frontend.

**Sliders set by any press, 2026-11-28 (Ido).** The default `activation` is now `tap`: a press or
drag sets the value at once. A slider beside a tap, hold or double-tap action or a menu needs `hold`
or `swipe`, as before; `room_light` now says `hold`. The test cards on the dev dashboard's Sliders
tab say how each one is set, and a Hold card shows that mode.

**S14, export and import, 2026-11-28.** Ido's answers: export takes the tangrams it uses along; an
import of a tangram whose id is taken by a different one asks, per tangram, to replace it or take
another id; and what is shared is the template, not the house, so no entity ids go out (a fixed one
becomes a parameter or a placeholder filled in on import, as the exporter picks; variants keep
neutral ids). User ids in `user` conditions: the exporter keeps each or makes it a placeholder,
and the importer picks one of their own users for it. An Export button in the editor opens a dialog with the text, Copy and Download; Import
on the list page reads pasted text or a file. Checked in the dev instance (`room` with `light` and
`radiator` imported under new ids with references renamed; a tangram with a fixed switch and a
template id exported with a parameter and placeholders and imported with entities picked), and
with axe on both screens.

**S8, reordering by drag, 2026-11-28.** A handle on every item of the editors' lists and of the
Studio's structure; parts move within a list or to another list of the same kind (side and bottom
sub-buttons, a section's cards, a tangram's slots), as one change. Checked in the dev instance with
the mouse in the Studio and in Home Assistant's card dialog, with a finger (touch events) in the
dialog, for a list parameter and a slot of a tangram instance, and that Escape cancels and one undo
takes a move back.

**S9, pop-ups, 2026-11-28.** A `popup` component and `custom:tangram-popup` card, also allowed in a
section, so a room tangram carries its own pop-up (`dev/config/tangram/room_popup.yaml`, used as
a card and as a strategy section on a Pop-ups tab of the dev dashboard). Checked in the dev instance: opened by our action, by Home
Assistant's `navigate` to the hash, by a tangram through our action and through Home Assistant's
`fire-dom-event`, and by a trigger; closed by back, Escape, the close button, a click outside,
`auto_close` and a pull down on a phone-width sheet (mouse and finger); a link that lands on the hash closes to the
same page; a card inside acts, and a more-info opened from it comes above and works; the Studio
shows it in place and opens it in the preview; focus stays inside; right to left; axe clean. The
"Paste a tangram" box on the New page is replaced by a link to Import (S14).

**S10, footer, 2026-11-29.** A `footer` component and `custom:tangram-footer` card; a shared one,
`dev/config/tangram/nav_footer.yaml`, is on the dev dashboard's Pop-ups and Home tabs. Checked in
the dev instance: the bar beside the sidebar and at full width on a phone, scrolling sideways; the
view leaves room for it; the current view marked, and a pop-up's badge while it is open; navigation
and pop-ups from its badges, by mouse and by keyboard; behind an open pop-up; one bar for two
footers; `order: last_changed`; drawn in place while editing and in the Studio; axe clean.

**S11, visual builder, 2026-11-29.** "Arrange" in the Studio's preview, with a palette above it.
Checked in the dev instance: a press selects a card or a sub-button without acting; sub-buttons and
cards moved in the preview, the selection following; Escape cancels; a part dropped where it is not
taken goes to the nearest list that takes it, or nowhere; a Button dragged from the palette into a
section, and a Sub button pressed in the palette added to the selected card; a card's width set by
its handle; nothing marked or boxed once Arrange is off. The fix to S8's drag in the structure for
nested parts, committed with S10, is checked here too (a sub-button of a section's card).

**S15, documentation site, 2026-11-29.** `site/`, Astro Starlight, built with `npm run build`
there. `scripts/gather.mjs` makes the Components pages (one per section of `components.md`, their
links pointed at the pages), Theming, and an Examples page for each dev tangram, with its variants'
screenshots, parameters and YAML; Introduction, Getting started and The Studio are written for the
site. Checked: 61 pages, every one of the 4,504 links and anchors inside the site resolves, no
console errors or broken pictures, readable at phone width. `.github/workflows/docs.yaml` builds and
deploys it with GitHub Pages. Published 2026-11-29, once the repository was public: Pages turned on
with GitHub Actions as the source, the run built and deployed it, and a crawl of the live site found
60 pages and 148 pictures and files with no broken link.

**S17, the Studio at every width, 2026-11-29.** Measured before: at a 1366 px window the preview
had 440 px between the structure and the options, at 1100 px 174 px, and a phone scrolled sideways.
Now three layouts by the editor's own width (`architecture.md` section 7). Checked in the dev
instance at 1366, 1100, 900, 768 and 390 px: no sideways scrolling in any pane; picking a part shows
its options; on a phone the preview comes first, the menu holds Export and closes with Escape or a
press outside, and arranging works in the preview pane.

**S18, live examples, 2026-11-29.** `<tangram-live>` (`src/live/live.ts`, built by
`npm run build:live` into the site) holds each variant's screenshot and draws the variant instead
with the Studio's preview, given a `hass` made from `src/live/snapshot.json`. The snapshot is read
from the dev instance by `dev/live-snapshot.mjs`: the default theme's variables, the styles of
`ha-card` and the icon elements, the states of the three real entities the examples name, and for
each entity in each state its variants give it (and toggled, unavailable, unknown) the icon and the
text Home Assistant shows, attribute units and words, and every `mdi:` icon the tangrams and the
cards' code name. Every entity is made up, so a press plays on the page as in the Studio, with what
it would have called written under the card. Found on the way: `ha-state-icon` works out a state's
icon only inside `<home-assistant>`, where its context is, and draws its domain's icon anywhere
else. Checked: 133 of the 138 variants draw live and the other 5 keep their picture (`appliance`, a
template; `room`, a Home Assistant card); each live one side by side with its screenshot, the same
but for the clock (the screenshots' is fixed) and a fan that spins (the screenshots are taken with
reduced motion); a press switches a light on, a swipe dims it, dark mode follows the site's, no
sideways scrolling at 390 px, the picture stays without the script, no console errors on any page,
and every link of the built site resolves. Licences: Home Assistant's frontend Apache-2.0, Material
Design Icons Apache-2.0 (Pictogrammers Free License), Roboto OFL-1.1, each text on the site and
listed in Credits.

**S18, first round of review, 2026-11-30.** From Ido's look at the published examples:
- **Gestures:** the dev tangrams use the default gestures unless a tangram is about another one.
  `room_light`'s slider swipes instead of waiting for a hold. `curtain`, `std_cover` and
  `std_valve` use the default tap slider, and `std_colour_light` no longer states it.
- **How to use:** each live example has a line under it, worked out from its resolved
  configuration as its states are now, with its `when` rules applied: for example "Tap: switch on
  or off · Hold: details · Swipe sideways: brightness · Tap the icon: details". So `guarded_toggle`
  "Locked" says "Double-tap: switch on or off".
- **Caption:** the line saying what a press did keeps its place, so nothing below it moves.
- **Variants folded:** a variant that only shows what pressing an earlier one shows is left off
  the site and named under that one ("Press it to see “Off” as well"). That covers the same
  parameters and slots, and a difference only in the state of the card's own entities, in domains a
  press sets, or in what a press sets.
- **Held variants:** a variant showing a state no press could set again (`std_lock` "Jammed",
  `std_cover` "Opening") takes no presses and says so.
- **Fixes:**
  - a water heater's mode now changes its made-up state (the Studio too);
  - a state the snapshot never captured keeps the entity's icon;
  - the light-mode picture no longer flashes before an example is drawn in dark mode;
  - "Edit page" opens the file a generated page is made from, where it used to give a 404.
- **Checked:**
  - 611 tests;
  - all 138 screenshots unchanged;
  - 115 live examples and 5 pictures, with no page errors;
  - pressing, the held lock, the folds, the water heater's menu, dark mode before and after the
    script, no movement after a press at 1300 and 390 px;
  - all 43 edit links point at tracked files.
- **Drawn by Home Assistant:** the 5 variants that need Home Assistant itself (`appliance`, a
  template; `room`, one of its cards) are no longer pictures.
  - `dev/live-snapshot.mjs` writes them as the dev instance's Studio draws them, as HTML in
    `src/live/frozen/`, using `dev/frozen.mjs`.
  - The HTML keeps their shadow roots and styles. Home Assistant's elements are renamed, so that
    the site's own stand-ins do not take them over.
  - The site shows them without presses, and says why under each. Being HTML, they follow dark
    mode, which a picture could not.
  - Checked: each one is the same as its screenshot in light mode and follows dark mode; no page
    errors; a crawl of the built site found 61 pages and no broken link.

**S18, second round of review, 2026-11-30.** From Ido's review of the docs.
Still open, and left open by Ido's decision: whether `step`, `show_value: always` and `relative`
become defaults, and the plan for the trial on the real Home Assistant.
- **Installing:** the site points at the Marketplace. Trying a build in another instance moved to
  the README.
- **Component pages:** every component has at least one live example above its YAML (a
  `<!-- live: {made-up states} -->` marker in `docs/components.md`). The "From docs/…" footer is
  gone.
- **Getting started:** a "Words used here" list (component, part, card, tangram, instance, level,
  parameter, slot, variant). "A first card" shows the card live. "A first tangram" goes step by
  step, from New tangram to using it on a dashboard.
- **The Studio page** is a guide with 10 pictures: the list, New tangram, the editor and each
  pane, made-up states, all variants at once, Arrange, Export, and a phone.
  - The pictures come from `dev/studio-shots.mjs`, which opens things and saves nothing, and
    leaves out Home Assistant's sidebar.
  - `dev/login.mjs` is the login it shares with `dev/screens.mjs` and `dev/live-snapshot.mjs`.
- **Examples:**
  - the sidebar is grouped into standard cards and worked examples, and the index explains the
    `std_` prefix;
  - each page says its level once, with a link to what levels are;
  - the how-to line no longer lists a default "Hold: details";
  - the caption names an entity by its name, not its id;
  - `appliance` shows "Running" instead of "Ready" while washing, and is drawn live instead of
    from Home Assistant's HTML.
- **Snapshot:** `dev/live-snapshot.mjs` also reads the icons and made-up states the docs' examples
  name, so they show Home Assistant's own icons and texts ("Closed" for a door, not "Off").
- **Checked:**
  - 611 tests, lint, types and formatting;
  - the 12 component examples, the first card, and 118 example variants, all live with no page
    errors;
  - dark mode before the script loads;
  - no movement after a press;
  - a crawl of the built site found 61 pages and no broken link.

**S16, conditions, 2026-11-30.** Ido chose to use Home Assistant's own editors
(A), in two layers.
- **Measured in Home Assistant 2026.11.2:**
  - Its Visibility editor (`ha-card-conditions-editor`) writes conditions in its automation
    format, with `entity_id`, `for`, `value_template`, `sun`, `zone` and `device`.
  - Its dashboards check the older card kinds in the browser and the rest through the websocket
    command `subscribe_condition`, which any user may call and which says again whenever the answer
    changes.
- **Layer 1, the format and checking it:**
  - A condition in that format is passed through, and Home Assistant checks it, with one
    subscription per different condition on the page (`src/components/server-conditions.ts`).
  - This library's own kinds are still checked in the browser, and its schema keeps its messages.
  - Without `entity_id`, a `state` or `numeric_state` is about the part's own entity.
  - In the Studio, the preview names made-up entities such a condition reads.
  - Checked on the dev instance:
    - each kind holds or not as it should, including `for` and a mistyped kind, which shows Home
      Assistant's error;
    - one subscription for two identical conditions;
    - the answer follows the light when it is toggled (and back);
    - the subscription ends with the card.
- **Layer 2, the editor:**
  - Home Assistant's editor is loaded through its conditional card's editor
    (`src/editor/ha-conditions.ts`), with its dashboards' words.
  - It is used in the Studio and the dashboard editors wherever it can say what is meant.
  - This library's editor stays for a parameter's value, the part's own entity, and a template
    reading `entity`; a button switches between them.
  - Our `template` conditions are given to it as `value_template`.
  - Checked in the Studio (adding a sun condition writes it into the draft), with a parameter (our
    editor, with the reason), and in the dashboard card editor's "change options while".
- **Left in S16:** card features, templates (its template editor), and a card's size in a section;
  done in the entry below.

**S16, the rest, 2026-11-30.** Ido: "go ahead with the rest of S16", under his choice A (Home
Assistant's own editors where they exist, this library's where they are missing).
- **Measured in Home Assistant 2026.11.2:**
  - Templates have a public selector, `template`, already used for template conditions and
    parameters.
  - The features editor (`hui-card-features-editor`) is internal and comes with the tile card's
    editor. It adds, removes and orders features. Opening one asks its holder to show the feature's
    own editor, which the feature names as a custom one does (`getConfigElement` or `getConfigForm`).
  - The size editor (`hui-card-layout-editor`, the Layout tab) is internal and comes with the
    conditional card's editor. It is given the card and works out the size the card asks for from a
    preview of it.
  - All three are loaded the same way (`src/editor/ha-editors.ts`).
- **Templates:** an option holding a template is edited as its text in Home Assistant's template
  editor, in the Studio and the card editors, instead of as YAML. Emptying it leaves the option
  without a template.
- **Card features** (`src/editor/features-editor.ts`):
  - Home Assistant's list, and each feature's own editor, with a back arrow.
  - YAML where they are missing, a parameter gives the list, or the part has no entity.
- **A card's size in a section:**
  - In the Studio, Home Assistant's own Layout editor, given the card as a dashboard has it
    (`cardConfig`), so its recommended size is the one the card asks for.
  - The fields of before where it is missing or a parameter is involved.
  - On a dashboard, Home Assistant's dialog already has its Layout tab for our cards.
- **Checked on the dev instance:**
  - In `std_light`, adding "Light color favorites" writes it into the draft and the preview draws
    it; opening it shows its own editor.
  - An icon given by a template shows in the template editor, with the hint.
  - In `room`:
    - the heading's recommended size reads "Full width × Fit content", and a button card's reads
      "6 columns × Fit content";
    - Full width writes `columns: full`, and the recommended size again removes `grid_options`.
  - In the dashboard card editor of a `custom:tangram-button`, removing its only feature gives the
    card without `features`.
  - Nothing was saved.

**S12, 2026-12-02.** Ido: "go ahead with S12". His choices: keys and a list of actions for hold and
double tap; the swipe and hold sliders stay, with the ways that need no drag documented; a
`heading` option.
- **Measured first, on the dev instance in Chromium:**
  - axe-core against WCAG 2.2 AA;
  - a Tab walk of each dashboard and Studio page;
  - the accessibility tree of each component;
  - the keys on each kind of part.
- **Found and fixed:**
  - Error text was 3.36 to 4.3:1. It is now `--tgs-error-text`, settable as
    `--tangram-error-text-color`.
  - The Studio's main buttons were 3.25:1.
  - A part's state was not read with it. An icon with its own action had the part's name. A
    sub-button's name left out its visible text (2.5.3).
  - Hold could not be reached from the keyboard.
  - Escape in a menu left focus nowhere.
  - Going to another Studio page left focus nowhere.
  - The structure tree read "lightentity".
  - On a phone, 14 of 140 Tab stops were hidden behind the footer (2.4.11). The page's
    `scroll-padding-bottom` is now the bar's height, and 0 are hidden.
- **Added:**
  - Enter or Space held for 0.5 s holds, and pressed twice double-taps.
  - Shift+F10 or the Menu key opens a list of the part's actions (`src/components/action-list.ts`).
    What hold and double tap do is in the part's description (`src/ha/action-words.ts`).
  - `heading: 1-6` on a button, used by `std_heading`.
  - The Accessibility page on the site.
- **Checked after:**
  - axe finds nothing on the component pages, light and dark.
  - In the Studio, axe finds only Home Assistant's YAML editor, which has no label.
  - Holding Enter opens the details dialog. A short Enter or Space toggles once.
  - Picking "Hold: Details" from the list opens the details dialog.
  - Escape in either list returns focus to the part.
  - The pictures are unchanged.
- **Not done:**
  - No person using a screen reader has tried it. That needs Ido, or users.
  - Footer badges that navigate are still buttons, not links.
