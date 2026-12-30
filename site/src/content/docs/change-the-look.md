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
    <button type="button" data-look="soft" aria-pressed="false">Soft</button>
    <button type="button" data-look="pill" aria-pressed="false">Pill</button>
    <button type="button" data-look="glass" aria-pressed="false">Glass</button>
    <button type="button" data-look="midnight" aria-pressed="false">Midnight</button>
    <button type="button" data-look="dusk" aria-pressed="false">Dusk</button>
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

Press **Switch to Pill** under it. Every tangram card on every dashboard has that look now, and it
says **Current**. **Undo** is there for a few seconds; to go back to the look of Home Assistant's
tiles, press **Switch to Tile**.

## 2. Make it yours

1. With the look shown, press any value to change it. **Find a setting** finds one by its name:
   **Border radius** is the corners, **Background** the card, **Active color** what is on. Pick a value
   from the list that opens, use the colour dot or the slider, or type your own.
2. The preview follows. The sun and moon at the end of a line set a value for light and for dark apart.
3. Press **Save** and give your changes a name. They are kept on top of any look, and applied to your
   cards at once.

![Changes to a look: the settings, and the preview with them](/ha-tangram-studio/studio/add-on.png)

Leave everything else as it is: a line with a pale bar at its start, or none, is as the look has it.
What you save is an **add-on**: it holds only your choices, so the look under it still gets better with
each release.

## 3. Switch looks, and keep your changes

Press **Switch to** under another look. Your add-on stays on top of it. Any number of add-ons can be
applied at once: **Glow**, **High contrast**, **Paper** and **Small corners** come with Tangram Studio.

To have a whole look of your own instead, choose **Make a look of its own** when you save, or later in
the **⋮** menu of your add-on. It does not change when the look it came from does.

[Theme variables](/ha-tangram-studio/theme-variables/) says what each value does.

## One card, or one kind of card

- **One card**: edit it on the dashboard and pick a **Theme** or an add-on under **Style**. It
  keeps that one, whichever look is current.
- **Every light card**: press **Change light everywhere** in the editor of one, or open `light` in the
  Studio's list. Change it (another icon, a line of text more, what a tap does) and press **Save**.
  Every card made from it follows, and [what you did not change](/ha-tangram-studio/studio/#changing-one-from-the-library) still gets better
  with each release.

[Designing a dashboard](/ha-tangram-studio/designing/) says which of these a change belongs in.
