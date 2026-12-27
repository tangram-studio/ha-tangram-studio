---
title: A room with a pop-up
description: One card for a room that opens the rest of the room over the dashboard, made by clicking.
---

<script type="module" src="/ha-tangram-studio/live/live.js"></script>

A dashboard stays short when each room is one card, and the rest of the room opens over it. The
ready-made [`room_popup`](/ha-tangram-studio/examples/room_popup/) is that: a card that shows the room's
temperature, and a pop-up with its lights and its thermostat. Press the card:

<div><tangram-live tangram="room_popup" variant="Living room" bare tangrams="/ha-tangram-studio/live/tangrams.json"></tangram-live></div>

## 1. The first room

1. Edit the dashboard, press **Create section**, then **Automatic section**, and pick
   **Tangram: room_popup** under **Community sections**.
2. Write the room's **Name**, such as `Living room`, and a **Hash**, such as `living-room`. The hash is
   what the pop-up is opened by: letters, digits, `-` and `_`, and another for each room.
3. Pick its **Lights**, and its **Temperature** and **Climate** if it has them.
4. **Save**.

Press **Done**, then the room's card. The back button, a press outside the pop-up and Escape close it.

## 2. The next rooms

Do the same for each, with another name and another hash. Every room is the same tangram, so they look
and work alike, and there is nothing to keep in step.

## 3. Something of your own in it

**More**, in the same editor, takes cards of your own for one room, such as the blinds or a media player.
They come after the rest in the pop-up.

For a change in every room, open `room_popup` in the Studio and
[change it](/ha-tangram-studio/studio/#changing-a-standard-tangram): another icon, a row of badges over
the lights, a camera. Every room follows.

## From parts instead

A pop-up is a card as any other, so it needs no tangram:

1. Add a **Tangram pop-up** to the view, and write its **Hash**, such as `kitchen`. While the dashboard
   is edited it is drawn in its place, with its cards in it; afterwards it takes no place at all.
2. Add its cards with the **+** in it.
3. Add a **Tangram button**, and under **When pressed** set **Tap action** to open the pop-up `kitchen`.

## More

- **Open it by itself**: under **Opens by itself**, a pop-up's **Trigger** opens it when something happens,
  such as the doorbell. [Pop-up](/ha-tangram-studio/components/pop-up/) has its other options.
- **Move between rooms**: a [nav bar](/ha-tangram-studio/components/nav-bar/) at the bottom of the
  screen can open the same pop-ups.
- **No pop-up**: the ready-made [`room`](/ha-tangram-studio/examples/room/) puts the whole room on the
  dashboard instead.
