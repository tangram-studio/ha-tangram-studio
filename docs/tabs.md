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

<!-- options: tabs -->

Each tab takes:

<!-- options: tab -->

While a tab's `visibility` does not hold, or it is `hidden`, the tab and its button are left out; if
it was the tab shown, the next that shows is shown. With no tab to show, the card takes no place. A
tab's `theme` and `style` are for its button; its cards take the tabs card's.

A tab's cards are drawn the first time it is shown, then kept while others are shown, so a view
opens as fast as with its first tab alone. With `remember: url`, the address names the tab by its
`id`, or else its name, in lower case, with a `-` for each space or sign, and a pop-up's `#hash` of the same name opens
both. While the dashboard is being edited, and in the Studio, a tab that would be hidden is shown,
its name in italics, and picking a tab changes neither the address nor what the browser keeps.

The bar is a tab list for screen readers, each button a tab that names its cards. The arrow keys move
to the next tab and pick it, Home and End to the first and the last, and Tab moves on into the cards.
The cards fade in when a tab is picked, and do not move with reduced motion.

The bar's look is the theme's: `tabs-background`, `tabs-selected-color`, `tabs-height` and
`tabs-radius` ([Theming](theme-variables.md#tabs)).
