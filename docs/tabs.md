# Tabs

Cards split into tabs: a bar of tabs, and under it the cards of the tab picked. Each tab holds cards
as a [group](components.md#group) does. Level: card; it stands on a dashboard, in a section, a
group or a pop-up.

<!-- live: { light.kitchen: { state: "on", attributes: { friendly_name: Kitchen, brightness: 150, color_mode: brightness, supported_color_modes: [brightness] } }, light.table: { state: "off", attributes: { friendly_name: Table, supported_color_modes: [onoff], color_mode: onoff } }, climate.home: { state: heat, attributes: { friendly_name: Home, current_temperature: 20.5, temperature: 21, hvac_modes: ["off", heat] } } } -->

```yaml
type: custom:tangram-tabs
tabs:
  - name: Lights
    icon: mdi:lightbulb-group
    cards:
      - { type: button, entity: light.kitchen, grid_options: { columns: 6 } }
      - { type: button, entity: light.table, grid_options: { columns: 6 } }
  - name: Climate
    icon: mdi:thermostat
    icon_badge: { icon: mdi:fire, color: orange }
    cards:
      - { type: button, entity: climate.home }
```

| Option | What it does |
|---|---|
| `tabs` | The tabs, in order, each with the options below; its `type` can be left out |
| `default` | The name of the tab shown first; the first that shows unless given |
| `remember` | Left out, it opens on `default` each time. `browser`: each browser keeps the tab last picked, on that view. `url`: the tab picked is in the page's address, `#climate` for Climate, so a link, a bookmark or a [`navigate` action](components.md#actions) to `#climate` opens it |
| `swipe` | `true`: on a touch screen, swiping sideways over the cards goes to the next tab or the last. Off unless set, so that it never takes a drag meant for a slider or a map |
| `position` | `top` (the default) or `bottom`: where the bar stands |
| `bar` | `segmented` (the default): Home Assistant's segmented control, as under a tile card, the tab picked filled with its colour. `underline`: Home Assistant's tab bar, as in its dialogs, the tab picked underlined |
| `visibility`, `hidden`, `when`, `theme`, `style`, `grid_options` | As every card |

Each tab takes:

| Option | What it does |
|---|---|
| `name` | What its button says, and how `default` and the address name it. Required |
| `icon` | An icon before the name |
| `color` | Its colour when picked: its fill, or its underline and name; the theme's accent colour unless given |
| `icon_badge` | A mark on the icon's corner, as a [button's](components.md#button) |
| `cards`, `cards_from` | Its cards, as a [group's](components.md#group): what a section takes, except pop-ups and nav bars, and more for the [entities that fit a filter](filters.md) |
| `visibility`, `hidden` | While its conditions do not hold, or while it is `hidden`, the tab and its button are left out; if it was the tab shown, the next that shows is shown. With no tab to show, the card takes no place |
| `theme`, `style` | For its button; its cards take the tabs card's |

A tab's cards are drawn the first time it is shown, then kept while others are shown, so a view
opens as fast as with its first tab alone. With `remember: url`, the address names the tab as its
name in lower case, with a `-` for each space or sign, and a pop-up's `#hash` of the same name opens
both. While the dashboard is being edited, and in the Studio, a tab that would be hidden is shown,
its name in italics, and picking a tab changes neither the address nor what the browser keeps.

The bar is a tab list for screen readers, each button a tab that names its cards. The arrow keys move
to the next tab and pick it, Home and End to the first and the last, and Tab moves on into the cards.
The cards fade in when a tab is picked, and do not move with reduced motion.

The bar's look is the theme's: `tabs-background`, `tabs-selected-color`, `tabs-height` and
`tabs-radius` ([Theming](theming.md#tabs)).
