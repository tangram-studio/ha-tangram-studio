---
title: A dashboard with several views
description: From one crowded page to a few short ones, each with a job of its own, with one nav bar between them.
---

<script type="module" src="/ha-tangram-studio/live/live.js"></script>

A dashboard often starts as one page and grows until nothing on it is found at a glance. The way out is
a few short pages, which Home Assistant calls **views**, each for one question. This guide makes three:

| View | Its question | What is on it |
|---|---|---|
| **Home** | Is anything going on? | the house at a glance, what is on, what needs a look |
| **Rooms** | What do I want to change? | one card for each room, the rest in its pop-up |
| **Safety** | Is the house closed? | the alarm, the locks, the cameras |

Nearly everything on them is ready-made and finds your devices by itself, so it takes a few cards, not
a few dozen.

## 1. The views

Edit your dashboard. Press the pencil beside its first tab and call it Home; then press the **+**, once
for Rooms and once for Safety. Give each a **Title**, and check that the **URL** under it is short and in
plain letters, such as `rooms`: the nav bar goes there by that name. Leave the layout at **Sections**.

## 2. Home: what is going on

Press **Add card**, open **By card**, pick **Tangram** and choose
[`status_strip`](/ha-tangram-studio/examples/status_strip/); **Save** adds it to the view. It says how the whole
house is, and a press on a word shows which lights, or which doors:

<div><tangram-live tangram="status_strip" variant="Evening" bare tangrams="/ha-tangram-studio/live/tangrams.json"></tangram-live></div>

Under it goes [`needs_attention`](/ha-tangram-studio/examples/needs_attention/): an open window, a low battery, a leak.
It takes no room while all is well. Then [`active`](/ha-tangram-studio/examples/active/), with a button that turns off
what was left on.

<div><tangram-live tangram="needs_attention" variant="A few things" bare tangrams="/ha-tangram-studio/live/tangrams.json"></tangram-live></div>

A card that you press twice a day may join them; what is wanted once a week belongs on another view.

## 3. Rooms: what to change

One card is the whole view. [`rooms`](/ha-tangram-studio/examples/rooms/) draws a card for every area that
has devices, under its floor if you have floors, and a press opens everything in that room:

<div><tangram-live tangram="rooms" variant="Two floors" bare tangrams="/ha-tangram-studio/live/tangrams.json"></tangram-live></div>

A new lamp appears here as soon as it has an area. [A room with a pop-up](/ha-tangram-studio/room-popup/) shows how to
put something of your own in every room.

## 4. Safety: is it closed

Three more from the library: [`alarm`](/ha-tangram-studio/examples/alarm/), a
[`lock`](/ha-tangram-studio/examples/lock/) for each lock, and a
[`camera`](/ha-tangram-studio/examples/camera/) for each camera. Each starts with one of
yours; change it under **Entity**.

## 5. One nav bar for all of them

The bar is the same on every view, so it is a tangram: made once, used three times.

1. Open **Tangram Studio**, press **New tangram**, then **Build your own**, and choose **Nav bar**.
2. It starts with two badges. Pick one under **Parts** and give it its title and icon. Under
   **When pressed**, its **Tap action** is already **Navigate**: open the address below it and pick your
   view.
3. With the second one done, press **Duplicate** at the top right, and give the copy its own title, icon
   and view.
4. **Save** it as `house_bar`.

<div><tangram-live component="{&quot;type&quot;:&quot;nav_bar&quot;,&quot;badges&quot;:[{&quot;icon&quot;:&quot;mdi:home&quot;,&quot;title&quot;:{&quot;text&quot;:&quot;Home&quot;},&quot;tap_action&quot;:{&quot;action&quot;:&quot;navigate&quot;,&quot;navigation_path&quot;:&quot;#home&quot;}},{&quot;icon&quot;:&quot;mdi:sofa&quot;,&quot;title&quot;:{&quot;text&quot;:&quot;Rooms&quot;},&quot;tap_action&quot;:{&quot;action&quot;:&quot;navigate&quot;,&quot;navigation_path&quot;:&quot;#rooms&quot;}},{&quot;icon&quot;:&quot;mdi:shield-home&quot;,&quot;title&quot;:{&quot;text&quot;:&quot;Safety&quot;},&quot;tap_action&quot;:{&quot;action&quot;:&quot;navigate&quot;,&quot;navigation_path&quot;:&quot;#safety&quot;}}]}" tangrams="/ha-tangram-studio/live/tangrams.json"></tangram-live></div>

Now add a card to each view and pick **Tangram: house_bar**, one bar for each. While you edit, the bar is drawn where you
put it; afterwards it stays at the bottom of the screen, and the badge of the view you are on is marked.
When a fourth view comes, add its badge in the Studio, and all the bars have it.

## 6. One look

Choose the look once, on the Studio's [**Themes**](/ha-tangram-studio/change-the-look/) page, and every view has it.
A change that several cards need, such as smaller corners, goes in an
[add-on](/ha-tangram-studio/theming/#how-they-combine), so that it is made once too.

## A phone and a wall tablet

The same views serve both: sections stand side by side where there is room, and one under another where
there is not. For a wall tablet, press **Create section** on Home and put `active` in the second one. For something that only one of them should show, such as a clock on the wall, open the
card's **Visibility** tab and add a **Screen** condition. Press **Done** when the views are as you want
them.

## In YAML

The bar is a file in `config/tangram/`. `/lovelace` is the address of your dashboard; after adding the file,
run the action **Tangram Studio: Reload tangrams**:

```yaml
# config/tangram/house_bar.yaml
tangram: house_bar
render:
  type: nav_bar
  badges:
    - icon: mdi:home
      title: { text: Home }
      tap_action: { action: navigate, navigation_path: /lovelace/home }
    - icon: mdi:sofa
      title: { text: Rooms }
      tap_action: { action: navigate, navigation_path: /lovelace/rooms }
    - icon: mdi:shield-home
      title: { text: Safety }
      tap_action: { action: navigate, navigation_path: /lovelace/safety }
```

And this is the whole dashboard:

```yaml
views:
  - title: Home
    path: home
    type: sections
    sections:
      - cards:
          - { type: custom:tangram-card, tangram: status_strip }
          - { type: custom:tangram-card, tangram: needs_attention }
      - cards:
          - { type: custom:tangram-card, tangram: active }
          - { type: custom:tangram-card, tangram: house_bar }
  - title: Rooms
    path: rooms
    type: sections
    sections:
      - cards:
          - { type: custom:tangram-card, tangram: rooms }
          - { type: custom:tangram-card, tangram: house_bar }
  - title: Safety
    path: safety
    type: sections
    sections:
      - cards:
          - { type: custom:tangram-card, tangram: alarm, params: { entity: alarm_control_panel.house } }
          - { type: custom:tangram-card, tangram: lock, params: { entity: lock.front_door } }
          - { type: custom:tangram-card, tangram: camera, params: { entity: camera.front_door } }
          - { type: custom:tangram-card, tangram: house_bar }
```

## Next

- [Designing a dashboard](/ha-tangram-studio/designing/): what should be a tangram, an input or a theme.
- [Nav bar](/ha-tangram-studio/components/nav-bar/): badges that open a pop-up, or that show a state.
