---
title: A room with a pop-up
description: One card for a room that opens the rest of the room over the dashboard, made by clicking.
---

<script type="module" src="/ha-tangram-studio/live/live.js"></script>

A dashboard stays short when each room is one card, and the rest of the room opens over it. This makes
one for a kitchen: a card that shows the light, and a pop-up with everything else. Press the card:

<div><tangram-live tangram="room_popup" variant="Kitchen" bare tangrams="/ha-tangram-studio/live/tangrams.json"></tangram-live></div>

## 1. The card

1. Edit the dashboard, press **Add card** in a section, and pick **Tangram button** under **By card**.
2. Under **General**, pick the kitchen's light as its **Entity**, and write `Kitchen` as its **Name**.
3. Under **Actions**, set **Tap action** to **Navigate**, and write `#kitchen` as the path.
4. **Save** the card.

## 2. The pop-up

1. In the same view, press **Add card** again and pick **Tangram pop-up**.
2. Write `kitchen` as its **Hash**: the same name, without the `#`.
3. Under **Header** there is a button already. Press it, and give it the same light as its **Entity**
   and `Kitchen` as its **Name**.
4. Under **Cards** there is a list, as an example. Remove it, and press **Add** for each card that
   belongs in the room.
5. **Save** the card.

While the dashboard is edited, the pop-up is drawn in its place, with its cards in it. Press **Done**
and it takes no place at all: press the kitchen's card to open it. The back button, a press outside it
and Escape close it.

## 3. The next room

For a second room, do the same with another name, such as `bedroom`. By the third it is quicker to make
the room a tangram, so that each room is one card that asks for its name and its light:

1. Open the [`room_popup`](/ha-tangram-studio/examples/room_popup/#the-tangram) example and copy its YAML.
2. In the Studio's list of tangrams, open the **⋮** menu, pick **Import** and paste it.
3. Press **Create section** on the dashboard, then **Automatic section**, and pick
   **Tangram: room_popup** under **Community sections**. Fill in the room's name, its light, and a hash
   of its own.

Change `room_popup` in the Studio, and every room follows.

## More

- **Open it by itself**: under **Conditions**, a pop-up's **Trigger** opens it when something happens,
  such as the doorbell. [Pop-up](/ha-tangram-studio/components/pop-up/) has its other options.
- **Move between rooms**: a [nav bar](/ha-tangram-studio/components/nav-bar/) at the bottom of the
  screen can open the same pop-ups.
- **No pop-up**: the standard [`room`](/ha-tangram-studio/examples/room/) puts the whole room on the
  dashboard instead.
