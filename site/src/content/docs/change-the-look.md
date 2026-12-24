---
title: Change the look of every card
description: Choosing a look for every tangram card, putting your own changes in an add-on that stays when you change looks, and changing one kind of card, all by clicking.
---

Tangram cards look like Home Assistant's own tile cards until you say otherwise. Choose a **look**, and
put what you want different in an **add-on**: your own corners, colours and text sizes, which stay
whichever look you choose. All of this is in the Studio, and nothing is written by hand.

Try it. The add-on here has small corners, bold names and one purple colour for everything that is on:

<div class="example keeps">
  <p class="looks">
    <button type="button" data-look="tile" aria-pressed="true">Tile</button>
    <button type="button" data-look="pill" aria-pressed="false">Pill</button>
    <button type="button" data-look="glass" aria-pressed="false">Glass</button>
    <button type="button" data-look="bubble" aria-pressed="false">Bubble</button>
    <label><input type="checkbox" checked /> The add-on</label>
  </p>
  <tangram-live
    component='{"type":"section","cards":[{"type":"button","entity":"light.lamp","slider":{},"tap_action":{"action":"toggle"},"grid_options":{"columns":12}},{"type":"button","entity":"fan.bedroom","tap_action":{"action":"toggle"},"grid_options":{"columns":12},"sub_buttons":[{"entity":"switch.heater","tap_action":{"action":"toggle"}}]}]}'
    states='{"light.lamp":{"state":"on","attributes":{"friendly_name":"Lamp","brightness":150,"color_mode":"brightness","supported_color_modes":["brightness"]}},"fan.bedroom":{"state":"on","attributes":{"friendly_name":"Bedroom fan","percentage":60}},"switch.heater":{"state":"on","attributes":{"friendly_name":"Heater","icon":"mdi:radiator"}}}'
    look='{"values":{"border-radius":"6px","icon-radius":"6px","sub-radius":"6px","title-weight":"700","active-color":"#8e4ec6","light-color":"var(--tangram-active-color)"}}'
    bare
    tangrams="/ha-tangram-studio/live/tangrams.json"
  ></tangram-live>
</div>
<script type="module" src="/ha-tangram-studio/live/live.js"></script>
<script type="module">
  const box = document.querySelector(".keeps");
  const live = box.querySelector("tangram-live");
  const own = JSON.parse(live.getAttribute("look")).values;
  const themes = await (await fetch("/ha-tangram-studio/live/themes.json")).json();
  const draw = () => {
    const id = box.querySelector("[aria-pressed=true]").dataset.look;
    const { values, modes } = themes[id].definition;
    const mine = box.querySelector("input").checked ? own : {};
    const over = (mode) => ({ ...modes?.[mode], ...mine });
    live.setAttribute(
      "look",
      JSON.stringify({
        values: { ...values, ...mine },
        modes: { light: over("light"), dark: over("dark") },
      }),
    );
    // A see-through look has something to show through.
    live.classList.toggle("over-picture", id === "glass");
  };
  for (const button of box.querySelectorAll("button"))
    button.addEventListener("click", () => {
      for (const one of box.querySelectorAll("button"))
        one.setAttribute("aria-pressed", String(one === button));
      draw();
    });
  box.querySelector("input").addEventListener("change", draw);
</script>

## 1. Choose a look

Open **Tangram Studio** in the sidebar, then the **Themes** tab. Press **Pill**, or another name: the
preview shows it, in light and in dark, and no dashboard changes.

![The Themes page: the looks, with Pill shown, and the add-ons under them](/ha-tangram-studio/studio/themes.png)

Press **Use everywhere** beside it. Every tangram card on every dashboard has that look now, and it
says **In use**. **Undo** is there for a few seconds; to go back to the look of Home Assistant's
tiles, press **Use everywhere** beside **Tile**.

## 2. Make it yours, with an add-on

1. With the look shown, press **New add-on**. Or press a value, to start with that one.
2. Give the add-on a name.
3. Change what you want different. **Find a setting** finds one by its name: **Border radius** is the
   corners, **Background** the card, **Active color** what is on. Pick a value from the list that
   opens, use the colour dot or the slider, or type your own.
4. The preview follows, with your changes on the selected look; press another look to see them on it.
   The sun and moon at the end of a line set a value for light and for dark apart.
5. Press **Save**, then turn on **On everywhere** beside your add-on.

![A new add-on: its settings, and the preview with it on top of the look](/ha-tangram-studio/studio/add-on.png)

Leave everything else as it is: what the look sets is dimmed. An add-on holds only your choices, so the look under it still gets better
with each release.

## 3. Change looks, and keep your changes

Press **Use everywhere** beside another look. Your add-on stays on top of it. Any number of add-ons can
be on at once: **High contrast** and **Small corners** come with Tangram Studio.

To design a whole look of your own instead, press **New theme**, or **Duplicate** to start from a copy.
A copy does not change when the look it came from does. One you have already can be cut down to an
add-on: open it and press **Turn it into an add-on**.

[Theming](/ha-tangram-studio/theming/) says what each value does.

## One card, or one kind of card

- **One card**: edit it on the dashboard and pick a **Theme** or an add-on under **Appearance**. It
  keeps that one, whatever is used everywhere.
- **Every light card**: open `light` in the Studio's list, change it (another icon, a line of text more,
  what a tap does) and press **Save**. Every card made from it follows, and
  [what you did not change](/ha-tangram-studio/studio/#changing-a-standard-tangram) still gets better
  with each release.

[Designing a dashboard](/ha-tangram-studio/designing/) says which of these a change belongs in.
