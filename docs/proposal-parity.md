# Proposal: the new parts the parity list asks for (0.1.1)

Status: **approved by Ido, 2026-12-04**, with the decisions under each item. Background: on 2026-12-04 the home-assistant session listed every gap
between the trial dashboard and the live Bubble one (`trial-findings.md`, "The parity list"). Ido
decided that all of it goes into 0.1.1. The items that needed no design are built. This file covers
the six that add something new. Each one says what exists, what is proposed, and what Ido decides.

Evidence is labelled: **measured** (read on this machine, from Home Assistant 2026.11's frontend
bundle and core in `.venv`), **documented** (source named), or **claim**.

## 1. A graph along the bottom of a list or a button

**What the live dashboard does:** the entities card's `footer: {type: graph, entity, hours_to_show,
detail}`. It draws a small history line under the rows (System: CPU, memory, load).

**Home Assistant's graph (measured):**
- It is `hui-graph-header-footer`. Its options are `entity`, `hours_to_show` (24), `detail` (1 or 2)
  and `limits: {min, max}`. It subscribes to history itself.
- A press opens more-info.
- The line is `--accent-color`, 2px wide, at 0.8 opacity, with a fill under it at 0.1.
- Its height is a fifth of its width (`padding-bottom: 20%` inside its own shadow root).
- Cards can make one with `loadCardHelpers().createHeaderFooterElement(config)`. Our `ha_card`
  already uses the same helpers' `createCardElement`.

**Two ways:**

| | A. Home Assistant's own graph inside our card | B. Our own line, from `history/stream` |
|---|---|---|
| Looks like live | Exactly, being the same element | Close; the averaging that `detail` does would be our copy of theirs |
| Line colour | `--accent-color` set on its wrapper, so a `color` option works | Any |
| Height | Fixed at a fifth of the width; it cannot be set from outside | Any |
| Studio and site | Draws the real entity's history; nothing with made-up states, and nothing on the docs site | Variants can give made-up history, as they give made-up states |
| Code | Small: one wrapper | A history subscription (core's `history/stream`, measured in `history/websocket_api.py`), the drawing, tests |
| Depends on | `hui-graph-header-footer` staying the same: it is not a documented API (**claim**: undocumented, though every card helper uses it) | Only the documented websocket |

**Proposed: A** for 0.1.1. A `graph` option on a button and on a list:

```yaml
graph: { entity: sensor.cpu, hours_to_show: 24, detail: 2, color: amber }
```

The graph is drawn under the rows of a list and under the main line of a button, inside the card.
`entity` defaults to the card's own. A press opens more-info. Its height is a fifth of the card's
width, as live. If a set height or made-up history in the Studio matters more, B comes later.

**Decided (Ido, 2026-12-04):** A, Home Assistant's graph, for now. Later the graph is a choice,
with our own (B) as one of the options.

## 2. Media controls

**What the live dashboard does:** Home Assistant's media-control card, with play/pause, next,
previous and volume.

**What exists (measured):**
- A button's `commands` already draws an entity's actions as sub-buttons for covers, valves, locks,
  vacuums and fans (`src/schema/commands.ts`). It shows only what the entity supports, and disables
  those that would do nothing.
- The slider already sets a media player's volume (`volume_set`).
- The feature numbers are in core's `media_player/const.py`: PAUSE 1, VOLUME_MUTE 8,
  PREVIOUS_TRACK 16, NEXT_TRACK 32, TURN_ON 128, TURN_OFF 256, STOP 4096, PLAY 16384.

**Proposed:** `media_player` gets `commands`:
- `previous`, `play_pause` (its icon is pause while playing, play otherwise), `next`, `stop`;
- `mute` (pressed while muted), and `power` (turn on or off).

So a media card is a button with a volume slider and `commands`, and a tangram can name it once, as
the standard ones do. A standard `std_media` tangram ships with it. No new component.

**Decided (Ido, 2026-12-04): both.** The commands and `std_media`, and a media card: the picture
card of item 3 with the player's artwork behind it, the commands, a volume slider, and a progress
bar for the track's position.

## 3. A picture or camera

**What the live dashboard does:** `picture-entity`, `picture-glance` and the MagiCam
`picture-elements` cards.

**What exists (measured):**
- A camera's state carries `entity_picture`, a `/api/camera_proxy/` address with its token. Home
  Assistant's own element for pictures, `hui-image`, refreshes it every few seconds. It shows the
  live stream through `ha-camera-stream` (`camera_view: live`).
- Both are internal elements, not documented (**claim**). They are defined once any picture card
  has been created.

**Proposed:** a `picture` card:
- What it shows: `image` (an address), or `entity`, which is a camera's still image refreshed every
  10 seconds, or with `camera_view: live`, its stream through Home Assistant's own element.
  `aspect_ratio` sets its shape.
- On top of the picture, our own parts: a title line, and sub-buttons along the bottom.
- The card takes our card theme: corners, border, tint.

That covers picture-entity and picture-glance. **picture-elements stays an `ha_card`**: its elements
placed at percentages over the picture are a separate design, and only MagiCam uses them.

**Decided (Ido, 2026-12-04): both.** The picture card, and for picture-elements, `elements`: our
own parts placed at `top` and `left` percentages over the picture, as Home Assistant places them.

## 4. A titled group of cards

**What the live dashboard does:** each room on Home is a vertical stack with a title and its own
visibility.

**What exists (measured):** `section` lays cards on twelve columns (`src/components/frame.ts`), but
a section is a whole section of a view. Nothing groups cards inside one.

**Proposed:** a `group` card:
- It holds `cards` (what a section holds, except pop-ups) on the same twelve
  columns, with its own `grid_options`. That includes other groups.
- It takes a `title` (a text line), an `icon`, `visibility`, `hidden` and `when`.
- The title is drawn as a heading. It is sized by the `--tangram-heading-size` and
  `--tangram-heading-weight` just added for headings, with `style` keys for one group.

So a room is one card-level tangram, and a section can hold several rooms.

**Decided (Ido, 2026-12-04):** the name `group`. He asked whether the limit is needed. It is not:
the resolver already refuses a tangram that uses itself (`resolve.ts`, "cycle"), and a group could
reach another group through a tangram card anyway. So a group can hold groups.

## 5. Pop-up header action, and closing on a condition

**What the live dashboard does:** a press on the pop-up's header starts a sign-in and opens a link.
The pop-up closes once a state turns `success`.

**What exists (measured):**
- `popup` takes `trigger`, conditions that open it when they come to hold, and `auto_close`.
- A press on its header toggles its `entity`.

**Proposed:**
- `tap_action`, `hold_action` and `double_tap_action` on the pop-up are the header's. Left out, a
  tap toggles the entity as now.
- `close_trigger`: conditions in the same format as `trigger`. The pop-up closes when they come to
  hold. Named to pair with `trigger`; the request said `close_when`, but `when` already means
  something else in this library (changes by state).

**Decided (Ido, 2026-12-04): what other implementations do.** Bubble Card's README (read
2026-12-04) has, beyond what we have: the header as a full button (entity, name, icon, the three
actions, sub-buttons); `trigger_close` (closes when the `trigger` conditions stop holding, on by
default); `close_on_click`; `close_by_clicking_outside` (on by default); `open_action` and
`close_action`; `show_header` and `show_close_button`. All of these, with Bubble's names. Not taken:
its previous-pop-up button, and `trigger_entity`/`trigger_state`, which `trigger` covers. So
"closes on success" is `trigger` on the waiting state with `trigger_close`, and replaces the
`tap_action` and `close_trigger` proposed above.

## 6. A text or number box in a row

**What the live dashboard does:** the sign-in code field is an entities-card row for an
`input_text`.

**What exists (measured):**
- `input_text`, `text`, `input_number` and `number` all take `set_value` (core).
- Their state attributes give `min`, `max`, `pattern` and `mode` (`password`, `box`, `slider`).

**Proposed:** a row option `input: true`:
- The row's value becomes a box: text for `input_text` and `text`, a number for `input_number` and
  `number`.
- It sends `set_value` on Enter or when it loses focus.
- It honours `min`, `max`, `pattern` and password mode. The value is checked before it is sent, with
  the problem shown under the row.
- It is our own `<input>`, styled with our variables, not Home Assistant's text field, so its look
  is ours and does not depend on an internal element.

**Decided (Ido, 2026-12-04): automatic, as Home Assistant's entities card** (its frontend gives
`input_text`, `text`, `input_number` and `number` their own input rows, measured). A row of an
`input_text` or `text`, or of an `input_number` or `number` in box mode, draws the box by itself;
`input: false` shows the value instead. In slider mode the row shows its value as before.

## Order of work

These go in this order:
1. Media commands (small).
2. Pop-up additions.
3. Text box.
4. Group.
5. Graph.
6. Picture.

Each comes with:
- tests;
- variants of a standard tangram, so the Studio and the site show it;
- docs.

0.1.1 is released after all six, as decided.
