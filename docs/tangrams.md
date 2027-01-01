# Tangrams

A tangram is a component made of others, with a name. Here is a light card, in steps; the Studio
makes the same from its forms ([Make your first tangram](https://tangram-studio.github.io/ha-tangram-studio/first-tangram/)).

**A component and an input.** `render` is the component drawn. `params` are what each card made
from it fills in, and `{ $param: entity }` is where the value goes:

```yaml
tangram: my_light
params:
  entity: { type: entity, domain: light, required: true }
render:
  type: button
  entity: { $param: entity }
  slider: {}
```

**A slot and a variant.** `slots` are places where a card adds parts of its own, and `variants` are
cases to look at in the Studio, with made-up states:

```yaml
tangram: my_light
params:
  entity: { type: entity, domain: light, required: true }
  name: { type: string }
slots:
  extra: { accepts: sub_button }
render:
  type: button
  entity: { $param: entity }
  name: { $param: name }
  slider: {}
  sub_buttons: [{ $slot: extra }]
variants:
  "Off":
    params: { entity: light.demo_lamp }
    states: { light.demo_lamp: { state: "off" } }
```

**Used on a dashboard:**

```yaml
type: custom:tangram-card
tangram: my_light
params: { entity: light.kitchen, name: Kitchen }
slots:
  extra:
    - { icon: mdi:timer-outline, tap_action: { action: more-info } }
```

**One tangram built from another.** A tangram's `render` can be another tangram, with its
inputs and slots filled in. This one is `my_light` with the timer always there:

```yaml
tangram: my_timer_light
params:
  entity: { type: entity, domain: light, required: true }
render:
  type: tangram
  tangram: my_light
  params: { entity: { $param: entity } }
  slots:
    extra:
      - { icon: mdi:timer-outline, tap_action: { action: more-info } }
```

To change what is inside another tangram instead of only filling it in, [extend
it](#extending-a-tangram).

**Files.** The Studio keeps what it makes in Home Assistant's own storage. A tangram can also be a
YAML file in `config/tangram/`, one per file, that ends in `.yaml` or `.yml`. After changing one by hand, run the action **Tangram
Studio: Reload tangrams**. A file holds plain YAML: tags such as `!include` are refused, and a file larger
than 256 KB, its aliases (`&a`, `*a`) counted written out, is not read. Either way the error names
the file.

**Made-up states.** One is a preset (`unavailable`, `unknown`, `missing`, `long_name`, `long_value`)
or `{ state, attributes, last_changed }`, where `last_changed` is a time or how long ago (`15m`,
`2h`, `3d`; now if left out). The state of a sensor of the class `timestamp` can be a time from now,
`in 24m`. Templates are worked out by Home Assistant, which does not see made-up
states; the Studio says when a template reads one.

**A made-up house.** A made-up state can also say its `area` and that area's `floor`. As soon as one in a
variant has an `area`, the variant is a house of its own: a filter finds only its made-up entities,
areas and floors, whatever the home has, and no press there reaches a real device.

```yaml
variants:
  Evening:
    states:
      light.demo_lamp: { state: "on", area: living_room, floor: ground_floor }
      light.demo_bedside: { state: "off", area: bedroom, floor: first_floor }
```

**Input types.** Each takes `description`, `required`, a `default`, a `name` for its form to call it by in
place of its key, and a `group`: the title of a closed group that the form puts it in, after the rest. The description is shown
under the field in the card editor and the Studio, so say there what the name does not. Inside `{ }`, a text with a
comma needs quotes, `description: "Lights, fans and the rest"`: without them, YAML ends the value at
the comma.

| `type` | Takes | Also |
|---|---|---|
| `entity` | an entity id | `domain`: one or a list, for the picker and the check |
| `area` | an area's id, such as `living_room` | |
| `string` | text | |
| `number` | a number | `min`, `max` |
| `boolean` | `true` or `false` | |
| `icon` | an icon, `mdi:name` | |
| `color` | a [colour](common.md#colours) | |
| `enum` | one of `options` | `options`: the list |
| `text_line` | a [text line](common.md#text-lines), or `false` (or `[]`) for no line, where the option it fills takes `false`, as `subtitle` does | |
| `template` | a template's text, for a `{ template: ... }` | |
| `action` | an [action](common.md#actions) | its `default` may name another input, as in `{ action: popup, tangram: room, params: { area: { $param: area } } }` |
| `conditions` | a list of [conditions](common.md#conditions) | |
| `style`, `slider`, `menu`, `stepper`, `commands` | that block of options; given ones are laid over the default one by one | `options`: which of the block's options the instance may set |
| `list` | any number of items | `of`, `min`, `max`: see [Lists and loops](#lists-and-loops) |

`entity`, `area`, `string`, `number`, `boolean`, `icon`, `color` and `enum` also take a [value that changes
with the state](common.md#values-that-change-with-the-state) or a [template](common.md#templates), whose results are
checked like the value itself.

`{ $param: name }` stands for an input's value and `{ $slot: name }` for whatever an instance puts
in the slot. A slot `accepts` a component type, `card` (what a section takes), or a list,
`[card, divider]`; an item may leave out its `type` where it takes one type, dividers and spacers aside. `max` and `required`
limit the count. `variants` are the cases the Studio shows: inputs, slot contents, and made-up states
for the entities they use, so a tangram can be tried as "off" or "unavailable" without touching the
real one. `thumbnail: Four` names the variant its tile shows where tangrams are listed.
`picker: false` keeps the tangram out of Home Assistant's card picker, and `true` puts it there;
left out, [the integration's options](https://tangram-studio.github.io/ha-tangram-studio/studio/editor/#in-the-card-picker) say.
`category: Garden` lists it under that name in the Studio; left out, it stands by what it is for, as the library's do.
For one you share that uses something new, `min_version: "1.3"` (in quotes) says which Tangram Studio it needs: an older
one then says so, on its cards and when it is imported. A theme takes it too.

### Inputs inside a text

`{ $param: room }` is a whole value. Inside a text, write `${room}`:

```yaml
tangram: room_button
params:
  room: { type: string, required: true }
render:
  type: button
  name: "Lights in ${room}"
  icon: mdi:sofa
  tap_action: { action: navigate, navigation_path: "#${room}" }
```

- It works in any text of `render`, a [template](common.md#templates) too, and fills in texts, numbers
  and `true` or `false`. An input that was not given leaves nothing.
- Inside a [loop](#lists-and-loops), `${strip.name}` is a field of the item.
- A name that is not declared is an error, so a slip shows. The exception is
  [another project's card](#any-card-in-a-tangram), as some have code of their own in `${...}`: there,
  only the tangram's own names are filled in, and the rest stays as written.
- Choose a tangram with `{ $param: ... }`, not in a text: the Studio then knows
  [which are used](swapping.md).

### Extending a tangram

`extends` names a tangram to start from. Only what differs is written, and the rest keeps following
the other when it changes:

```yaml
tangram: hall_light
extends: light
params:
  icon: { type: icon, default: mdi:ceiling-light }   # one input more
render:
  icon: { $param: icon }                             # and the option it sets
  icon_tap_action: null                              # a press on the icon is one on the card
```

- `params`, `slots` and `variants` are laid over the other's by name: a new name is added, and one
  it has already is replaced whole.
- `render` is laid over by option. The blocks `style`, `slider`, `menu`, `stepper` and `commands` are
  laid over option by option too, so `slider: { step: 10 }` keeps the rest of the other's slider.
  Everything else is replaced whole: a list of `sub_buttons` takes the place of the other's.
- Leave out `type`, or repeat it; another `type` replaces the whole `render`.
- An option you write also takes the place of an input that set it. If nothing else uses that input,
  it does nothing, and card editors leave it out unless it is required. To keep the input, change its
  default instead, and repeat what you want to keep of it:
  `params: { slider: { type: slider, default: { show_value: always, step: 10 } } }`.
- `null` takes an input, a slot, a variant or an option away, one in a block too.
- `variant_order` is a list of the variants' names, for another order than the other's:
  `variant_order: [Off, White]` puts these two first, and the rest after them.
- A tangram that extends one that extends another gets both. One that ends up extending itself, or
  a tangram that is not there, is an error that names it.

The Studio writes this for you: **Duplicate** with **Extend** on. Its editor shows the whole
tangram, lists what is **Changed**, and saves only that.

**The library**, the standard tangrams, uses it too. `light` is a tangram that extends `std_light`, the original,
and changes nothing until you do. Changing `light`, in the Studio or with a file of your own that
says `tangram: light` and `extends: std_light`, changes every card made from it, and the standard
tangrams that hold it, such as `room`. `std_light` stays as it ships. A tangram named `light` that
does not extend `std_light` is simply your own: it takes the name, and `room` keeps the original.

What a tangram you changed still gets from a new release:

| What | You did not change it | You changed it |
|---|---|---|
| An input, a slot, a variant | Follows the library | Yours, whole |
| An option of `render` | Follows the library | Yours |
| A block, such as `slider` | Follows the library | Your options in it are yours, the others follow |
| A list, such as `sub_buttons`, `rows`, `cards` or `parts` | Follows the library | Yours, whole: what a release adds to the library's list is not in it |

An input, an option or a variant that a release adds comes to your changed tangram by itself. So
change as little of a list as you can: where the tangram has a slot for what you want to add, fill
that. **Changed** in the editor shows what is yours, and puts any of it back to the library's.

What the library's tangrams say by themselves, such as **All off** and **Batteries**, follows the
language in your Home Assistant profile, and is English where it has no translation. For words of your
own, change the tangram: what you write there stays as you wrote it, in every language. The
translations are in
[`src/words`](https://github.com/tangram-studio/ha-tangram-studio/tree/main/src/words), one file for
each language; corrections and new languages are welcome.

### Any card in a tangram

A tangram is not limited to this library's components. Any card, Home Assistant's own or a custom
one, goes in a tangram inside [`ha_card`](components.md#other-cards), and takes inputs there as
everywhere else. Here Home Assistant's tile card becomes one tangram for every light:

```yaml
tangram: tile_light
params:
  light: { type: entity, domain: light, required: true }
  name: { type: string }
  icon: { type: icon, default: mdi:ceiling-light }
render:
  type: ha_card
  card:
    type: tile
    entity: { $param: light }
    name: { $param: name }
    icon: { $param: icon }
    features: [{ type: light-brightness }]
variants:
  "Off":
    params: { light: light.bed_light, name: Lamp }
    states: { light.bed_light: { state: "off" } }
```

<!-- example: tile_light card -->

On a dashboard it is used as any tangram is, `tangram: tile_light` with
`params: { light: light.kitchen }`, and changing it changes every place that uses it. It gets what
every tangram gets: inputs with defaults and a picker for each in the card editor, use in other
tangrams and in slots that take a `card`, variants with made-up states, and the Studio's preview at
each width. In the Studio, press **New tangram** and then
**From a dashboard**, or pick **Any other card** among the parts; it is
chosen and edited as on a dashboard, with Home Assistant's own card picker and the card's own editor.
**Each value**, under that editor, lists its options, and the link beside one gives it to an
input: `{ $param: name }` in YAML.

What is different inside the card:

- **No theme or `style` reaches inside.** The card draws itself, with Home Assistant's theme.
- **The Studio checks the tangram, not the card.** Its options are the card's own, so a mistake in
  them shows when the card draws, as on a dashboard.
- **Made-up states reach the card**, its features too, and presses in the preview play on them
  rather than on the device. What the card fetches from Home Assistant itself, such as history or
  a template's result, is real. A part that looks the entity up in Home Assistant's entity
  registry, as a tile card's features do, draws nothing for an entity that does not exist, so a
  variant of such a card should use a real entity's id.

### Lists and loops

A `list` input holds any number of items: plain values (`of: { type: entity }`) or a few fields
each, declared like inputs. `$each` repeats part of the render once per item, wherever a list
stands (cards, sub-buttons, rows, badges, an action's `entity_id`):

```yaml
params:
  devices:
    type: list
    min: 1                   # and max, optional
    of:
      switch: { type: entity, required: true }
      name: { type: string }
render:
  type: section
  cards:
    - $each: devices
      as: device             # the source's name if left out
      render:
        type: tangram
        tangram: switch
        params: { entity: { $item: device.switch }, name: { $item: device.name } }
```

Where the items have fields and only one is required, a plain value is that field: `switch.fan` is
`{ switch: switch.fan }` here. So a plain list of entities can be given to such an input.

`{ $item: device.switch }` reads a field, `{ $item: device }` the whole item, `{ $index: device }`
its place from 1. `{ $item: zone.words, default: { $param: words } }` falls back to the default, here an
input of the whole list, for items that leave the field out. An item's own list can be repeated inside: `$each: { $item: device.parts }` within a part of the
`render`, not as the `render` itself. A `render` can be a list of parts, and an item that is itself a
list is put in the list around it, one after another.
What to repeat for can also be what fits [a filter](filters.md) while the card is drawn.
Errors name the item: `input "devices 2" needs "switch"`. In the dashboard editor and the
Studio's Inputs, a list is edited as rows that are added, moved and removed;
`lights`, `socket_gangs`, `devices` and `room` are examples. Which tangram each item is drawn with can be chosen
too: see [Swapping parts](swapping.md).

An action's `entity_id` can be repeated into as well. This button turns every switch it is given on, or
all of them off once all are on, and asks first:

<!-- example: all_switches -->

`where` keeps only the items that have the values it names, all of them. It compares what is
written in the items, not what an entity's state is; [filters](filters.md) are for that. `$index` counts
the items that are kept:

```yaml
- $each: devices
  where: { room: { $param: room } }   # or a value: { room: kitchen }
  as: device
  render: { type: button, entity: { $item: device.switch } }
```

#### So many at a time

`split` gives the part up to that many items at once, as a list, in place of one. Twelve lights with
`split: 4` are three rows of four. Seven are four and then three, or three and then four with
`rest_first: true`. The list goes to an
input that takes one:

```yaml
- $each: lights              # any number of them
  split: 4                   # from 1 to 24, or { $param: columns }
  as: row
  render: { type: tangram, tangram: my_row, params: { lights: { $item: row } } }
```

or is repeated over inside, for a row of your own:

```yaml
- $each: { filter: { domain: person } }
  split: 4
  as: row
  render:
    type: stack
    direction: horizontal
    parts:
      - $each: { $item: row }
        as: person
        render: { type: button, entity: { $item: person }, picture: true, layout: vertical }
```

It works the same over a list, a [filter](filters.md), areas and floors, but not over an attribute's
list. In the smaller group of what a filter finds, a part that is only about one that is not there is left
out. In the Studio it is **How many at a time** under **Drawn**: with a number there, the part is put in a row
and repeated in it, and **Shorter row first** stands below. The standard `lights` and `people` are made this way.

#### One item of a list

`$find` draws its part once, for the first item that `where` fits. It stands anywhere a value does, as
the whole `render` too. So what many cards share is written in one list, and each card says which of it
it needs:

```yaml
tangram: section_title
params:
  id: { type: string, required: true }
  sections:
    type: list
    of:
      id: { type: string, required: true }
      title: { type: string, required: true }
      icon: { type: icon }
    default:
      - { id: lights, title: Lights, icon: mdi:lightbulb-group }
      - { id: climate, title: Climate, icon: mdi:thermostat }
render:
  $find: sections
  where: { id: { $param: id } }
  as: section                # the list's name if left out
  render:
    type: heading
    title: { text: { $item: section.title } }
    icon: { $item: section.icon }
```

```yaml
type: custom:tangram-card
tangram: section_title
params: { id: lights }
```

Where no item fits, the card says so: `sections has no item with id "lihgts"`. With a `default` it
draws that instead, and with `default: null` nothing.

`{ $if: name, render: part }` draws the part only while the input is given (a list: has
items; a boolean: is on), anywhere a value or a list item stands. In a list, `render` can be several parts. The `socket` tangram's second outlet is one, so the
same tangram is a single socket when `right` is left out. `$if: { $item: room.lights }` asks the same of a
field of the item it is drawn for.

With `is`, it asks what the input is, not only whether it is given: one value, or a list of them. So an
input with a few options can change anything:

```yaml
params:
  size: { type: enum, options: [small, medium, large], default: medium }
render:
  type: button
  layout: { $if: size, is: small, render: icon }
  sub_buttons:
    - $if: size
      is: [medium, large]
      render: { icon: mdi:cog, tap_action: { action: more-info } }
```

In the Studio, **Show if** lists each option of such an input.

#### A heading for what is there

`heading` is a part that stands before what `$each` makes, and only while it makes something. So one
loop inside another can fill a whole room by kind, and leave out the kinds it has none of. This is
the middle of `room`, where each use can change the order of `kinds`:

```yaml
- $each: kinds
  as: kind
  render:
    - $each: { filter: { area: { $param: area }, domain: { $item: kind.domain } } }
      as: device
      heading: { type: heading, title: { text: { $item: kind.title } } }
      render: { type: tangram, tangram: { $item: kind.card }, params: { entity: { $item: device } } }
```

A slot can stand in a loop too, and the parts a use puts in it can read the loop's item.

In the Studio, a repeat is in the list of **Parts**, with its parts inside it. It is added from **Add**,
dragged and removed as any part is, and can be made a tangram of its own. A condition is a setting of
the part it is on, **Show if**; see
[repeats and conditions](https://tangram-studio.github.io/ha-tangram-studio/studio/editor/#repeats-and-conditions).

### A different look at each width

A `when` entry with a `width` condition changes options only on a card of that width:

```yaml
when:
  - if: { condition: width, below: 275 }
    set: { sub_position: bottom }
```

A button in a row goes by its own width there, so one rule fits any number of them. In rows made with
[`split`](#so-many-at-a-time), a row of fewer goes by the fullest one, so that all of them look alike. The standard
`lights` draws each row so: cards of their own while there is room, and one card in which each light
stands upright once they are narrow:

```yaml
render:
  type: stack
  direction: horizontal
  parts:
    - $each: { $item: row }
      as: light
      render:
        type: button
        entity: { $item: light.entity }
        frame: true
        slider: { show_value: always }
        when:
          - if: { condition: width, below: 160 }
            set:
              frame: false
              layout: vertical
              slider: { direction: up, show_value: dragging }
```

In the Studio, a part's rules are a row under its name: **Always**, **Narrower than 160 px**, and a plus
for another. Choosing one draws the card as if that rule held, whatever its width now, and what you
then change in the options is written into that entry. An option the rule changes has a line beside it,
and a button that leaves it as it always is. The first rule, for the width shown or any other
condition, is added with **Add a rule**.

The Studio builds a tangram on the card itself, by pressing and dragging its parts: see
[Building on the card](https://tangram-studio.github.io/ha-tangram-studio/studio/editor/#building-on-the-card).

### In a code editor

A code editor can complete the YAML, say what each option does and underline mistakes. It needs a
schema, which is published with this documentation for the latest release. In Visual Studio Code, with
the YAML extension from Red Hat, a comment on the first line of a tangram's file is enough:

```yaml
# yaml-language-server: $schema=https://tangram-studio.github.io/ha-tangram-studio/schema/tangram.json
tangram: hall_lamp
params:
  entity: { type: entity, domain: light, required: true }
render:
  type: button
  entity: { $param: entity }
```

Or, for every tangram at once, in the editor's settings:

```json
"yaml.schemas": {
  "https://tangram-studio.github.io/ha-tangram-studio/schema/tangram.json": "tangram/*.yaml"
}
```

`schema/card.json` is the same for a file that holds one of the cards of a dashboard. Both are JSON
Schemas (draft 7), so other editors and tools read them too. They do not know your entities, nor the
inputs of your tangrams: Home Assistant checks those, and the Studio shows what it finds.
