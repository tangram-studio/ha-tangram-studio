# Swapping parts

A [tangram](tangrams.md) can leave open which tangram stands at a place in it. The name is then a
parameter, like any other value: `tangram: { $param: open }`. One card can be used with different
parts, and each part stays a tangram of its own, made and changed once.

The parts here are three buttons for a switch: `toggle` turns it on and off, `toggle_ask` asks
first, and `toggle_double` needs a double tap. The last two are `toggle` with another action:

```yaml
tangram: toggle_ask
level: part
params:
  switch: { type: entity, required: true }
render:
  type: tangram
  tangram: toggle
  params:
    switch: { $param: switch }
    tap_action: { action: toggle, confirmation: true }
```

### The part as a parameter

This card takes the name of its button. An `enum` offers the parts that fit, so the editor shows a
list to pick from, and a name that is not in it is an error:

```yaml
tangram: outlet
level: card
params:
  switch: { type: entity, required: true }
  button: { type: enum, options: [toggle, toggle_ask, toggle_double], default: toggle }
render:
  type: button
  entity: { $param: switch }
  sub_buttons:
    - type: tangram
      tangram: { $param: button }
      params: { switch: { $param: switch } }
```

Each use picks one:

```yaml
type: custom:tangram-card
tangram: outlet
params: { switch: switch.kettle, button: toggle_ask }
```

- **The parts take the same parameters.** What the card gives, here `switch`, each of them has to
  know, and none may require more.
- **They are of a level that fits the place**, such as `part` for a sub-button.
- **The Studio counts every part on offer as used.** It is listed under **Used in**, deleting it
  warns first, an old name keeps working after a rename, and an export takes the parts along.
  Renaming a part does not change the names on offer, as dashboards may give them: change those
  yourself when it suits you.

### One part or another, by state

To swap while the dashboard is open, put both parts there, each with a `visibility` that shows it
only at its own time. In `socket_gangs`, `open` is the button of an outlet, and `locked` the one
that takes its place while the child lock is on:

```yaml
sub_buttons:
  - $each: gangs
    as: gang
    render:
      - type: tangram
        tangram: { $param: open }
        params: { switch: { $item: gang } }
        visibility: [{ condition: state, entity: { $param: lock }, state: "off" }]
      - type: tangram
        tangram: { $param: locked }
        params: { switch: { $item: gang } }
        visibility: [{ condition: state, entity: { $param: lock }, state_not: "off" }]
```

Here an outlet switches at once, but asks first while the strip is locked. Press the lock, then an
outlet:

<!-- live: { input_boolean.strip_lock: { state: "off", attributes: { friendly_name: Child lock } }, switch.kettle: { state: "on", attributes: { friendly_name: Kettle } }, switch.toaster: { state: "off", attributes: { friendly_name: Toaster } } } -->

```yaml
type: custom:tangram-card
tangram: socket_gangs
params:
  name: Counter
  lock: input_boolean.strip_lock
  gangs: [switch.kettle, switch.toaster]
  open: toggle
  locked: toggle_ask
```

Two parts whose `state` conditions exclude each other need room for one: a button keeps its
sub-buttons beside the name for as long as those that can show together fit.

To change only an option, not the whole part, use [`when`](common.md) instead.

### A whole room from one list

A card made this way can stand in a section that takes a list, and the choice is passed on:
`open: { $param: open }`. `socket_room` draws a strip for each item, and above them a button for all
the locks and one for all the outlets. It is used as a [section](components.md#section):

<!-- live: { input_boolean.counter_lock: { state: "off", attributes: { friendly_name: Counter lock } }, input_boolean.table_lock: { state: "on", attributes: { friendly_name: Table lock } }, switch.kettle: { state: "on", attributes: { friendly_name: Kettle } }, switch.toaster: { state: "off", attributes: { friendly_name: Toaster } }, switch.mixer: { state: "on", attributes: { friendly_name: Mixer } } } -->

```yaml
strategy:
  type: custom:tangram
  tangram: socket_room
  params:
    title: Kitchen
    locked: toggle_ask
    strips:
      - name: Counter
        lock: input_boolean.counter_lock
        outlets: [switch.kettle, switch.toaster]
      - { name: Table, lock: input_boolean.table_lock, outlets: [switch.mixer] }
```

The button for all the outlets takes one flat list, though each item has a list of its own. An item
that is a list goes into the list around it, so this gives `[switch.kettle, switch.toaster,
switch.mixer]`:

```yaml
switches:
  - $each: strips
    as: strip
    render: { $item: strip.outlets }
```

`$each` stands in a list, so it cannot itself be the `render` of another `$each`. Read the inner
list as above, or put the inner `$each` in a list of the part that is repeated, such as its
`sub_buttons`.

A list can name the part of each item too: with a field
`part: { type: enum, options: [toggle, toggle_ask] }`, write `tangram: { $item: strip.part }`.
