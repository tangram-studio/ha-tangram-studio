---
title: A room with a pop-up
description: One card for a room that opens the rest of the room over the dashboard, made by clicking.
---

<script type="module" src="/ha-tangram-studio/live/live.js"></script>

A dashboard stays short when each room is one card, and the rest of the room opens over it. The
ready-made [`room_summary`](/ha-tangram-studio/examples/room_summary/) is that: a card with the room's
temperature and what is on there. Press the card for everything in the room:

<div><tangram-live tangram="room_summary" variant="Evening" bare tangrams="/ha-tangram-studio/live/tangrams.json"></tangram-live></div>

## 1. The first room

1. Edit the dashboard, add a card, pick **Tangram** and then `room_summary`.
2. Pick the **Area**. Its name, icon, temperature, lights and the rest come from Home Assistant.
3. **Save**.

Press **Done**, then the room's card. The back button, a press outside the pop-up and Escape close it.

## 2. The next rooms

Do the same for each area; or use [`rooms`](/ha-tangram-studio/examples/rooms/), which has this card for
every room by itself, under its floor.

## 3. Something of your own in it

The pop-up is another ready-made tangram, [`room`](/ha-tangram-studio/examples/room/).
For a change in every room, open it in the Studio and
[change it](/ha-tangram-studio/studio/#changing-one-from-the-library): the order of the kinds, what each
is drawn with, a camera after the rest. Every room follows.

For one room alone, set the card's **Tap action** to open a tangram of your own, or a page.

## From parts instead

A pop-up is a card as any other, so it needs no tangram:

1. Add a **Tangram** card to the view, choose **Pop-up** under **Parts**, and write its **Hash**, such as `kitchen`. While the dashboard
   is edited it is drawn in its place, with its cards in it; afterwards it takes no place at all.
2. Add its cards with the **+** in it.
3. Add another, choose **Button**, and under **When pressed** set **Tap action** to open the pop-up `kitchen`.

## More

- **Open it by itself**: under **Opens by itself**, a pop-up's **Trigger** opens it when something happens,
  such as the doorbell. [Pop-up](/ha-tangram-studio/components/pop-up/) has its other options.
- **Move between rooms**: a [nav bar](/ha-tangram-studio/components/nav-bar/) at the bottom of the
  screen can open the same pop-ups.
- **No pop-up**: the ready-made [`room`](/ha-tangram-studio/examples/room/) puts the whole room on the
  dashboard instead.
