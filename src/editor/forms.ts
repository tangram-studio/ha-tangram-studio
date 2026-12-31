import { ICON_ANIMATIONS, OVERFLOWS } from "../schema/components";
import { ALL_CONTROLS, controlsOf, STEPPER_CONTROLS } from "../schema/controls";
import { MENU_LISTS, menusOf } from "../schema/menus";
import { ALL_COMMANDS, commandsOf } from "../schema/commands";
import { isTemplate } from "../schema/check";
import { isMap } from "../ha/maps";
import { isTinted } from "../ha/types";
import type { Definition, ListParam, Param } from "../schema/tangram";
import {
  THEME_GROUPS,
  styleKey,
  variableKind,
  type ThemeChoice,
  type VariableKind,
} from "../tangram/themes";

// Form descriptions for Home Assistant's own form element, so editing looks like any other card.
export interface Field {
  name: string;
  /** What no form of Home Assistant's has a field for, and the editor of this library's that has. */
  as?:
    | "line"
    | "list"
    | "conditions"
    | "group"
    | "pairs"
    | "confirmation"
    | "address"
    | "width"
    | "sides"
    | "card"
    | "features"
    | "entries"
    | "css";
  /** Of `css`, the type of the part it is for. */
  of?: string;
  /** Of a `list`, the parameter that declares it. */
  param?: ListParam;
  /** Of a `group`, the block of options it is: what each of its options does is said by it. */
  block?: string;
  /**
   * Of `pairs`: what each key is called, the keys there are to pick from (or the entity's states, as
   * suggestions), and each value's field.
   */
  pairs?: { key: string; keys?: readonly string[]; value: Field; states?: boolean };
  type?: "expandable" | "grid";
  title?: string;
  flatten?: boolean;
  required?: boolean;
  selector?: Record<string, unknown>;
  /** A toggle that is on while it is not set, in the Studio. */
  on?: boolean;
  /** Of a `theme:`, the add-ons there are: `theme` shows its look, and `add_ons` these. */
  addOns?: readonly string[];
  schema?: Field[];
}

// Before first use: forms are made when this module loads.
/** Labels where a short option name would read too short in a form. */
const LABELS: Record<string, string | undefined> = {
  ask_code: "Ask for the code",
  show_value_line: "show_value",
  add_ons: "add-ons on top",
  sub_rows: "sub-button rows",
  sub_position: "sub-buttons at",
  sub_radius: "sub-button radius",
  sub_background: "sub-button background",
  sub_text_size: "sub-button text size",
  sub_tinted_color: "sub-button tinted color",
  sub_border_width: "sub-button border width",
  sub_tinted_icon_color: "sub-button tinted icon color",
  with_parent: "hide with parent",
  close_inside: "close on a press inside",
  close_outside: "close on a press outside",
  overflow: "long text",
  filter_entity: "state filter entity",
  artwork: "artwork background",
  animation: "all the time",
  change_animation: "when its state changes",
  appear_animation: "coming and going",
  css: "custom CSS",
  free: "a double tap frees it from its stops",
  show_ticks: "show where each stop begins",
};

export const color = (name: string): Field => ({ name, selector: { ui_color: {} } });
export const choice = (values: readonly string[]) => ({
  select: {
    mode: "dropdown",
    options: values.map((value) => ({ value, label: labelFor(value) })),
  },
});
const section = (title: string, schema: Field[]): Field => ({
  name: "",
  type: "expandable",
  title,
  flatten: true,
  schema,
});
const grid = (...schema: Field[]): Field => ({ name: "", type: "grid", schema });

/** A small mark on an icon's corner, as a form of its own that folds. */
export const badgeForm = (name: string): Field => ({
  name,
  as: "group",
  type: "expandable",
  title: labelFor(name),
  flatten: false,
  schema: [
    { name: "icon", selector: { icon: {} } },
    { name: "text", selector: { text: {} } },
    color("color"),
    { name: "name", selector: { text: {} } },
  ],
});

export const weight = (name: string): Field => ({
  name,
  selector: { number: { min: 100, max: 900, step: 100, mode: "box" } },
});

const percent = (name: string): Field => ({
  name,
  selector: { number: { min: 0, max: 100, mode: "box", unit_of_measurement: "%" } },
});

/** A `style` key's field, by what its variable takes (`variableKind`, the one place that says). */
const STYLE_FIELD: Record<VariableKind, (name: string) => Field> = {
  color,
  length: (name) => ({
    name,
    selector: { number: { min: 0, mode: "box", unit_of_measurement: "px" } },
  }),
  // One length for every side, or one each.
  padding: (name) => ({
    name,
    as: "sides",
    selector: { number: { min: 0, mode: "box", unit_of_measurement: "px" } },
  }),
  percent,
  weight: (name) => weight(name),
  factor: (name) => ({ name, selector: { number: { min: 0, step: "any", mode: "box" } } }),
  font_style: (name) => ({ name, selector: choice(["normal", "italic"]) }),
  text: (name) => ({ name, selector: { text: {} } }),
};

export const styleField = (variable: string): Field =>
  STYLE_FIELD[variableKind(variable)](styleKey(variable));

/** Every `style` key, in the Theming page's groups, each a group of fields. */
export const STYLE_GROUPS: { label: string; fields: Field[] }[] = THEME_GROUPS.map(
  ({ label, variables }) => ({ label, fields: variables.map(styleField) }),
);

/** The same, as one form, each group a section of it. */
export const STYLE_FORM: Field[] = STYLE_GROUPS.map(({ label, fields }) => section(label, fields));

/**
 * A part's `theme:` as two fields: its look, of this library's or of Home Assistant's, or any name
 * typed in; and the add-ons on top of it, each on or off.
 */
export function themeFields(themes: readonly ThemeChoice[]): Field[] {
  const options = (wanted: boolean) =>
    themes
      .filter(({ addOn = false }) => addOn === wanted)
      .map(({ value, label }) => ({ value, label }));
  const over = options(true);
  const addOns = over.map(({ value }) => value);
  return [
    {
      name: "theme",
      addOns,
      selector: { select: { mode: "dropdown", custom_value: true, options: options(false) } },
    },
    ...(over.length
      ? [
          {
            name: "add_ons",
            addOns,
            selector: { select: { mode: "list", multiple: true, options: over } },
          },
        ]
      : []),
  ];
}

const sliderSelectors = (domain: string | undefined): Record<string, Record<string, unknown>> => {
  const controls = domain === undefined ? ALL_CONTROLS : controlsOf(domain);
  return {
    enabled: { boolean: {} },
    ...(controls.length > 1 && { control: choice(controls) }),
    stops: STOPS_SELECTOR,
    free: { boolean: {} },
    show_ticks: { boolean: {} },
    activation: choice(["hold", "swipe", "tap"]),
    direction: choice(["right", "left", "up", "down"]),
    show_value: choice(["dragging", "always", "never"]),
    value_position: choice(["end", "start", "center"]),
    min: { number: { mode: "box", step: "any" } },
    max: { number: { mode: "box", step: "any" } },
    step: { number: { mode: "box", step: "any", min: 0 } },
    hold_time: { number: { mode: "box", min: 0.05, max: 2, step: 0.05, unit_of_measurement: "s" } },
    transition: { number: { mode: "box", step: "any", min: 0, unit_of_measurement: "s" } },
    live: { boolean: {} },
    relative: { boolean: {} },
    invert: { boolean: {} },
    haptic: { boolean: {} },
    read_only: { boolean: {} },
    ...((domain === undefined || domain === "light") && {
      saturation: { number: { mode: "slider", min: 0, max: 100, unit_of_measurement: "%" } },
    }),
  };
};

export const sliderForm = (domain?: string): Field[] => [
  ...Object.entries(sliderSelectors(domain)).map(([name, selector]) => ({
    name,
    selector,
    ...(name === "free" && { on: true }),
  })),
  { name: "entity", title: "Value of", selector: { entity: {} } },
];

const text = (name: string): Field => ({ name, selector: { text: {} } });
const icon = (name: string): Field => ({ name, selector: { icon: {} } });
/** A value for each of some keys, as rows. */
export const pairs = (
  name: string,
  key: string,
  value: Field,
  keys?: readonly string[] | "states",
): Field => ({
  name,
  as: "pairs",
  selector: { object: {} },
  pairs: {
    key,
    value,
    ...(keys === "states" ? { states: true } : keys && { keys }),
  },
});

export const menuForm = (domain?: string): Field[] => [
  { name: "enabled", selector: { boolean: {} } },
  { name: "list", selector: choice(domain === undefined ? MENU_LISTS : menusOf(domain)) },
  { name: "show_arrow", selector: { boolean: {} } },
  { name: "options", selector: { text: { multiple: true } } },
  pairs("labels", "Value", text("label")),
  pairs("icons", "Value", icon("icon")),
  { name: "items", as: "entries", selector: { object: {} } },
];

const stepperSelectors = (domain: string | undefined): Record<string, Record<string, unknown>> => ({
  enabled: { boolean: {} },
  control: choice(
    STEPPER_CONTROLS.filter((one) => domain === undefined || controlsOf(domain).includes(one)),
  ),
  position: choice(["side", "end", "bottom"]),
  min: { number: { mode: "box", step: "any" } },
  max: { number: { mode: "box", step: "any" } },
  step: { number: { mode: "box", step: "any", min: 0 } },
  delay: { number: { mode: "box", min: 0, max: 5, step: 0.1, unit_of_measurement: "s" } },
  show_value: choice(["always", "never"]),
  icon_minus: { icon: {} },
  icon_plus: { icon: {} },
  haptic: { boolean: {} },
});
export const stepperForm = (domain?: string): Field[] =>
  Object.entries(stepperSelectors(domain)).map(([name, selector]) => ({ name, selector }));

export const commandsForm = (domain?: string): Field[] => {
  const commands = domain === undefined ? ALL_COMMANDS : commandsOf(domain);
  return [
    { name: "enabled", selector: { boolean: {} } },
    {
      name: "buttons",
      selector: {
        select: {
          multiple: true,
          reorder: true,
          options: commands.map((value) => ({ value, label: labelFor(value) })),
        },
      },
    },
    { name: "position", selector: choice(["side", "bottom"]) },
    pairs("icons", "Command", icon("icon"), commands),
  ];
};

/**
 * A value its field's own control can't show: a template, a map, or what is no value of the option's
 * at all. An option with an editor of its own shows whatever it can hold.
 */
export const asYaml = (field: Field, value: unknown): boolean =>
  !field.as &&
  (isTemplate(value) ||
    isMap(value) ||
    // Where a switch would show it as on and lose it.
    (field.selector !== undefined && "boolean" in field.selector && typeof value === "string"));

/** What is said under a template, which is edited as its text alone. */
export const TEMPLATE_HELP =
  "A template, worked out by Home Assistant. Empty it to set the option without one.";

/** A field whose value is a template, in Home Assistant's template editor. */
export const templateField = (field: Field): Field => ({
  name: field.name,
  ...(field.title !== undefined && { title: field.title }),
  selector: { template: {} },
});

/** A template's text, back as a template; none when it was emptied. */
export const fromTemplateText = (text: unknown): unknown =>
  typeof text === "string" && text.trim() !== "" ? { template: text } : undefined;

/** A list the user can add to, edit, reorder and remove from. */
const list = (fields: Record<string, unknown>, label: string, description: string) => ({
  object: {
    multiple: true,
    label_field: label,
    description_field: description,
    fields: Object.fromEntries(
      Object.entries(fields).map(([name, selector]) => [name, { label: labelFor(name), selector }]),
    ),
  },
});

/** A line of text, in the editor of its items (`tgs-line-editor`). */
export const line = (name: string): Field => ({ name, as: "line", selector: { object: {} } });

/** A slider's stops: a value each, and what to call it. */
export const STOPS_SELECTOR = list({ value: { text: {} }, name: { text: {} } }, "value", "name");

/** The entity's own picture, or one at an address. */
export const picture: Field = { name: "picture", as: "address", selector: { boolean: {} } };

export const buttonForm = (entity?: string): Field[] => [
  { name: "entity", selector: { entity: {} } },
  { name: "area", selector: { area: {} } },
  grid(
    { name: "name", selector: { text: {} } },
    { name: "icon", selector: { icon: {} } },
    color("color"),
    { name: "layout", selector: choice(["horizontal", "vertical", "icon"]) },
    { name: "show_icon", selector: { boolean: {} } },
    picture,
    { name: "state_color", selector: { boolean: {} }, on: true },
    { name: "use_light_color", selector: { boolean: {} }, on: true },
    // On unless set for what is switched on and off: a light, a switch.
    { name: "tint", selector: { boolean: {} }, on: isTinted(entity) },
    { name: "frame", selector: { boolean: {} } },
    { name: "contrast", selector: choice(["auto", "always", "never"]) },
    { name: "artwork", selector: { boolean: {} } },
    { name: "disabled", selector: { boolean: {} } },
    { name: "icon_animation", selector: choice([...ICON_ANIMATIONS]) },
    badgeForm("icon_badge"),
  ),
  section("Text", [
    line("title"),
    { name: "show_subtitle", selector: { boolean: {} } },
    line("subtitle"),
    { name: "subtitle_animation", selector: choice(["none", "pulse", "blink"]) },
    { name: "overflow", selector: choice([...OVERFLOWS]) },
    { name: "heading_level", selector: { number: { mode: "box", min: 1, max: 6 } } },
  ]),
  // The sub-buttons themselves are parts of their own (`part-editor.ts`).
  section("Sub-buttons", [
    { name: "sub_rows", selector: { number: { mode: "box", min: 1, max: 3 } } },
    {
      name: "sub_position",
      selector: {
        select: {
          mode: "dropdown",
          options: [
            { value: "side", label: "Beside the text" },
            { value: "bottom", label: "In the row below" },
          ],
        },
      },
    },
  ]),
  {
    name: "slider",
    type: "expandable",
    title: "Slider",
    schema: sliderForm(entity?.split(".")[0]),
  },
  {
    name: "menu",
    type: "expandable",
    title: "Menu",
    schema: menuForm(entity?.split(".")[0]),
  },
  {
    name: "stepper",
    type: "expandable",
    title: "Plus and minus",
    schema: stepperForm(entity?.split(".")[0]),
  },
  {
    name: "commands",
    type: "expandable",
    title: "Commands",
    schema: commandsForm(entity?.split(".")[0]),
  },
  // Home Assistant's own features, written as for a tile card.
  section("Card features", [
    { name: "features", as: "features", selector: { object: {} } },
    { name: "features_position", selector: choice(["bottom", "inline"]) },
  ]),
  section("Conditions", [
    { name: "hidden", selector: { boolean: {} } },
    { name: "when", selector: { object: {} } },
  ]),
  section(
    "Actions",
    [
      "tap_action",
      "hold_action",
      "double_tap_action",
      "icon_tap_action",
      "icon_hold_action",
      "icon_double_tap_action",
    ]
      .map((name): Field => ({ name, selector: { ui_action: {} } }))
      .concat(
        // Only a lock asks before it opens, or for its code on request.
        entity === undefined || entity.startsWith("lock.")
          ? [
              {
                name: "confirm_unlock",
                title: "Ask before unlocking",
                as: "confirmation",
                on: true,
                selector: { object: {} },
              },
              { name: "ask_code", selector: { boolean: {} } },
            ]
          : [],
      ),
  ),
];

export function labelFor(name: string): string {
  const text = (LABELS[name] ?? name).replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type BlockParam = Extract<Param, { type: "style" | "slider" | "menu" | "stepper" | "commands" }>;
export const isBlock = (param: Param): param is BlockParam =>
  param.type === "style" ||
  param.type === "slider" ||
  param.type === "menu" ||
  param.type === "stepper" ||
  param.type === "commands";

export const BLOCK_FORM: Record<BlockParam["type"], () => Field[]> = {
  style: () => STYLE_FORM,
  slider: () => sliderForm(),
  menu: () => menuForm(),
  stepper: () => stepperForm(),
  commands: () => commandsForm(),
};

function only(fields: Field[], options: readonly string[] | undefined): Field[] {
  if (!options) return fields;
  return fields
    .map((f) => (f.schema ? { ...f, schema: only(f.schema, options) } : f))
    .filter((f) => (f.schema ? f.schema.length > 0 : options.includes(f.name)));
}

export function paramSelector(param: Exclude<Param, BlockParam>): Record<string, unknown> {
  switch (param.type) {
    case "string":
      return { text: {} };
    case "number":
      return {
        number: {
          ...(param.min !== undefined && { min: param.min }),
          ...(param.max !== undefined && { max: param.max }),
          step: "any",
          mode: "box",
        },
      };
    case "boolean":
      return { boolean: {} };
    case "entity":
      return { entity: param.domain ? { filter: { domain: param.domain } } : {} };
    case "area":
      return { area: {} };
    case "icon":
      return { icon: {} };
    case "color":
      return { ui_color: {} };
    case "template":
      return { template: {} };
    case "action":
      return { ui_action: {} };
    case "enum":
      return {
        select: {
          mode: "dropdown",
          options: param.options.map((value) => ({ value, label: labelFor(value) })),
        },
      };
    // In editors of their own (see `paramField`).
    case "text_line":
    case "conditions":
    case "list":
      return { object: {} };
  }
}

/** The field of a parameter, under a name of its own or, as its default's, another. */
export function paramField(name: string, param: Param): Field {
  if (isBlock(param)) {
    return {
      name,
      as: "group",
      block: param.type,
      type: "expandable",
      title: param.name ?? labelFor(name),
      schema: only(BLOCK_FORM[param.type](), param.options),
    };
  }
  const field: Field = {
    name,
    ...(param.name !== undefined && { title: param.name }),
    required: param.required ?? false,
    selector: paramSelector(param),
  };
  if (param.type === "list") return { ...field, as: "list", param };
  if (param.type === "text_line") return { ...field, as: "line" };
  if (param.type === "conditions") return { ...field, as: param.type };
  return field;
}

/** One field for each parameter a tangram declares, and a group for a block of options. */
export const paramsForm = (definition: Definition): Field[] =>
  Object.entries(definition.params ?? {}).map(([name, param]) => paramField(name, param));

/** The parameter that can be passed on to this one. */
export const passedTo = (param: Param): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(param).filter(
      ([key]) => !["name", "default", "required", "description", "group"].includes(key),
    ),
  );
