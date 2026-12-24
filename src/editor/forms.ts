import { ANIMATIONS, TIME_FORMATS } from "../schema/components";
import { ALL_CONTROLS, controlsOf, STEPPER_CONTROLS } from "../schema/controls";
import { fromStopRows, stopRows } from "./stops";
import { MENU_LISTS, menusOf } from "../schema/menus";
import { ALL_COMMANDS, commandsOf } from "../schema/commands";
import { isNode, isTemplate } from "../schema/check";
import { isMap } from "../ha/maps";
import { MAP_KIND, PLAIN_KINDS, VALUE_KINDS } from "./lines";
import type { Definition, Param } from "../schema/tangram";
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
  type?: "expandable" | "grid";
  title?: string;
  flatten?: boolean;
  required?: boolean;
  selector?: Record<string, unknown>;
  /** A list of conditions, in the Studio. */
  conditions?: boolean;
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
  line: "line after the text",
  sub_radius: "sub-button radius",
  sub_background: "sub-button background",
  sub_text_size: "sub-button text size",
  sub_tinted_color: "sub-button tinted color",
  sub_border_width: "sub-button border width",
  sub_tinted_icon_color: "sub-button tinted icon color",
  with_parent: "hide with parent",
  close_inside: "close on a press inside",
  close_outside: "close on a press outside",
  info_entity: "more-info entity",
  filter_entity: "state filter entity",
  artwork: "artwork background",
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
  // One length for every side; up to four, as CSS takes them, in YAML.
  padding: (name) => ({
    name,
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

/** A part's or a tangram use's theme and style, as one form: `{ theme, style: { ... } }`. */
export const lookForm = (themes: readonly ThemeChoice[]): Field[] => [
  ...themeFields(themes),
  { name: "style", type: "expandable", title: "Style", schema: STYLE_FORM },
];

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
    hold_time: { number: { mode: "box", min: 50, max: 2000, unit_of_measurement: "ms" } },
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

export const sliderForm = (domain?: string): Field[] =>
  Object.entries(sliderSelectors(domain)).map(([name, selector]) => ({
    name,
    selector,
    ...(name === "free" && { on: true }),
  }));

const menuSelectors = (domain: string | undefined): Record<string, Record<string, unknown>> => ({
  enabled: { boolean: {} },
  list: choice(domain === undefined ? MENU_LISTS : menusOf(domain)),
  show_arrow: { boolean: {} },
  // Free-form, so edited as YAML.
  options: { object: {} },
  labels: { object: {} },
  icons: { object: {} },
  items: { object: {} },
});
export const menuForm = (domain?: string): Field[] =>
  Object.entries(menuSelectors(domain)).map(([name, selector]) => ({ name, selector }));

const stepperSelectors = (domain: string | undefined): Record<string, Record<string, unknown>> => ({
  enabled: { boolean: {} },
  control: choice(
    STEPPER_CONTROLS.filter((one) => domain === undefined || controlsOf(domain).includes(one)),
  ),
  position: choice(["side", "end", "bottom"]),
  min: { number: { mode: "box", step: "any" } },
  max: { number: { mode: "box", step: "any" } },
  step: { number: { mode: "box", step: "any", min: 0 } },
  delay: { number: { mode: "box", min: 0, max: 5000, unit_of_measurement: "ms" } },
  show_value: choice(["always", "never"]),
  icon_minus: { icon: {} },
  icon_plus: { icon: {} },
  haptic: { boolean: {} },
});
export const stepperForm = (domain?: string): Field[] =>
  Object.entries(stepperSelectors(domain)).map(([name, selector]) => ({ name, selector }));

const commandsSelectors = (
  domain: string | undefined,
): Record<string, Record<string, unknown>> => ({
  enabled: { boolean: {} },
  buttons: {
    select: {
      multiple: true,
      reorder: true,
      options: (domain === undefined ? ALL_COMMANDS : commandsOf(domain)).map((value) => ({
        value,
        label: labelFor(value),
      })),
    },
  },
  position: choice(["side", "bottom"]),
  // Keyed by command, so edited as YAML.
  icons: { object: {} },
});
export const commandsForm = (domain?: string): Field[] =>
  Object.entries(commandsSelectors(domain)).map(([name, selector]) => ({ name, selector }));

/** A value its field's own control can't show: a template, or a map outside a text line. */
export const asYaml = (field: Field, value: unknown): boolean =>
  isTemplate(value) ||
  (isMap(value) && field.selector !== LINE_SELECTOR) ||
  // An address, where a switch would show it as on and lose it.
  (field.selector !== undefined && "boolean" in field.selector && typeof value === "string");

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

/**
 * Fields for a form of several: a template is edited in Home Assistant's template editor, as its
 * text (see `templateTexts`), and what else a field cannot show as YAML.
 */
export function withTemplates(fields: Field[], data: Record<string, unknown>): Field[] {
  return fields.map((field) => {
    if (field.schema) {
      const inner = field.name && !field.flatten ? data[field.name] : data;
      return {
        ...field,
        schema: withTemplates(
          field.schema,
          typeof inner === "object" && inner !== null ? (inner as Record<string, unknown>) : {},
        ),
      };
    }
    const value = data[field.name];
    if (isTemplate(value)) return templateField(field);
    return asYaml(field, value) ? { ...field, selector: { object: {} } } : field;
  });
}

/** The data for `withTemplates`'s fields: each template as its text. */
export function templateTexts(
  fields: Field[],
  data: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  const visit = (list: Field[], from: Record<string, unknown>, to: Record<string, unknown>) => {
    for (const field of list) {
      if (field.schema) {
        if (!field.name || field.flatten) visit(field.schema, from, to);
        else if (isNode(from[field.name])) {
          const inner = { ...(from[field.name] as Record<string, unknown>) };
          visit(field.schema, from[field.name] as Record<string, unknown>, inner);
          to[field.name] = inner;
        }
        continue;
      }
      const value = from[field.name];
      if (isTemplate(value)) to[field.name] = value.template;
      else if (field.selector === STOPS_SELECTOR && value !== undefined)
        to[field.name] = stopRows(value);
    }
  };
  visit(fields, data, out);
  return out;
}

/** What a form of `withTemplates`'s fields gave, with the texts of `before`'s templates as templates. */
export function fromTemplateTexts(
  fields: Field[],
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...after };
  const visit = (list: Field[], was: Record<string, unknown>, to: Record<string, unknown>) => {
    for (const field of list) {
      if (field.schema) {
        if (!field.name || field.flatten) visit(field.schema, was, to);
        else if (isNode(was[field.name]) && isNode(to[field.name])) {
          const inner = { ...(to[field.name] as Record<string, unknown>) };
          visit(field.schema, was[field.name] as Record<string, unknown>, inner);
          to[field.name] = inner;
        }
        continue;
      }
      if (field.selector === STOPS_SELECTOR && Array.isArray(to[field.name])) {
        const stops = fromStopRows(to[field.name]);
        if (stops === undefined) delete to[field.name];
        else to[field.name] = stops;
        continue;
      }
      if (!isTemplate(was[field.name])) continue;
      const next = fromTemplateText(to[field.name]);
      if (next === undefined) delete to[field.name];
      else to[field.name] = next;
    }
  };
  visit(fields, before, out);
  return out;
}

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

export const LINE_SELECTOR = list(
  {
    show: choice([...PLAIN_KINDS, ...VALUE_KINDS, MAP_KIND]),
    value: { text: { multiline: true } },
    entity: { entity: {} },
    attribute: { text: {} },
    format: choice([...TIME_FORMATS]),
    map: { object: {} },
    default: { text: {} },
    prefix: { text: {} },
    suffix: { text: {} },
  },
  "show",
  "value",
);

/** A slider's stops: a value each, and what to call it. */
export const STOPS_SELECTOR = list({ value: { text: {} }, name: { text: {} } }, "value", "name");

export const buttonForm = (entity?: string): Field[] => [
  { name: "entity", selector: { entity: {} } },
  { name: "area", selector: { area: {} } },
  grid(
    { name: "name", selector: { text: {} } },
    { name: "icon", selector: { icon: {} } },
    color("color"),
    { name: "layout", selector: choice(["horizontal", "vertical", "icon"]) },
    { name: "show_icon", selector: { boolean: {} } },
    { name: "picture", selector: { boolean: {} } },
    { name: "state_color", selector: { boolean: {} }, on: true },
    { name: "light_color", selector: { boolean: {} }, on: true },
    { name: "tint", selector: { boolean: {} } },
    { name: "contrast", selector: { boolean: {} } },
    { name: "artwork", selector: { boolean: {} } },
    { name: "disabled", selector: { boolean: {} } },
    { name: "icon_animation", selector: choice([...ANIMATIONS]) },
    { name: "icon_badge", selector: { object: {} } },
  ),
  section("Text", [
    { name: "title", selector: LINE_SELECTOR },
    { name: "show_subtitle", selector: { boolean: {} } },
    { name: "subtitle", selector: LINE_SELECTOR },
    { name: "subtitle_animation", selector: choice(["none", "pulse", "blink"]) },
    { name: "scroll_text", selector: { boolean: {} } },
    { name: "wrap", selector: { boolean: {} } },
    { name: "heading_level", selector: { number: { mode: "box", min: 1, max: 6 } } },
    { name: "line", selector: { boolean: {} } },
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
    { name: "features", selector: { object: {} } },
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
        // Only a lock's code is asked for on request.
        entity === undefined || entity.startsWith("lock.")
          ? [{ name: "ask_code", selector: { boolean: {} } }]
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
    case "line":
    case "conditions":
      return { object: {} };
    case "enum":
      return {
        select: {
          mode: "dropdown",
          options: param.options.map((value) => ({ value, label: labelFor(value) })),
        },
      };
    case "list":
      // The instance editor shows a list as rows of its own (tgs-list-param-editor); elsewhere YAML.
      return { object: {} };
  }
}

/** One field for each parameter a tangram declares, and a group for a block of options. */
export const paramsForm = (definition: Definition): Field[] =>
  Object.entries(definition.params ?? {}).map(([name, param]) =>
    isBlock(param)
      ? {
          name,
          type: "expandable",
          title: labelFor(name),
          schema: only(BLOCK_FORM[param.type](), param.options),
        }
      : { name, required: param.required ?? false, selector: paramSelector(param) },
  );
