import { ANIMATIONS, SUB_BUTTON_LAYOUTS, TIME_FORMATS } from "../schema/components";
import { ALL_CONTROLS, controlsOf } from "../schema/controls";
import { MENU_LISTS, menusOf } from "../schema/menus";
import { ALL_COMMANDS, commandsOf } from "../schema/commands";
import { isTemplate } from "../schema/check";
import { isMap } from "../ha/maps";
import { MAP_KIND, PLAIN_KINDS, VALUE_KINDS } from "./lines";
import type { Definition, Param } from "../schema/tangram";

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
  schema?: Field[];
}

const px = (name: string, max: number): Field => ({
  name,
  selector: { number: { min: 0, max, mode: "box", unit_of_measurement: "px" } },
});
// Before first use: forms are made when this module loads.
const LABELS: Record<string, string | undefined> = { show_value_line: "show_value" };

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

export const STYLE_FORM: Field[] = [
  grid(
    px("border_radius", 100),
    px("padding", 48),
    px("icon_radius", 100),
    px("sub_button_radius", 100),
    px("border_width", 10),
    px("icon_size", 96),
    px("title_size", 48),
    px("subtitle_size", 48),
  ),
  color("background"),
  color("border_color"),
  color("icon_background"),
  color("slider_color"),
  {
    name: "tint_opacity",
    selector: { number: { min: 0, max: 100, mode: "box", unit_of_measurement: "%" } },
  },
  {
    name: "slider_opacity",
    selector: { number: { min: 0, max: 100, mode: "box", unit_of_measurement: "%" } },
  },
];

const sliderSelectors = (domain: string | undefined): Record<string, Record<string, unknown>> => {
  const controls = domain === undefined ? ALL_CONTROLS : controlsOf(domain);
  return {
    enabled: { boolean: {} },
    ...(controls.length > 1 && { control: choice(controls) }),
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
  Object.entries(sliderSelectors(domain)).map(([name, selector]) => ({ name, selector }));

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
  control: choice(domain === undefined ? ALL_CONTROLS : controlsOf(domain)),
  position: choice(["row", "bottom"]),
  min: { number: { mode: "box", step: "any" } },
  max: { number: { mode: "box", step: "any" } },
  step: { number: { mode: "box", step: "any", min: 0 } },
  delay: { number: { mode: "box", min: 0, max: 5000, unit_of_measurement: "ms" } },
  show_value: { boolean: {} },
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
  position: choice(["row", "bottom"]),
  // Keyed by command, so edited as YAML.
  icons: { object: {} },
});
export const commandsForm = (domain?: string): Field[] =>
  Object.entries(commandsSelectors(domain)).map(([name, selector]) => ({ name, selector }));

/**
 * A field whose value is a template is edited as YAML: the other selectors can't show one.
 * `data` is what the form shows.
 */
/** A value its field's own control can't show: a template, or a map outside a text line. */
export const asYaml = (field: Field, value: unknown): boolean =>
  isTemplate(value) || (isMap(value) && field.selector !== LINE_SELECTOR);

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
    return asYaml(field, data[field.name]) ? { ...field, selector: { object: {} } } : field;
  });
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

export const SUB_BUTTONS_SELECTOR = list(
  {
    entity: { entity: {} },
    name: { text: {} },
    icon: { icon: {} },
    color: { ui_color: {} },
    hide_icon: { boolean: {} },
    picture: { boolean: {} },
    icon_animation: choice([...ANIMATIONS]),
    content: LINE_SELECTOR,
    slider: {
      object: {
        fields: Object.fromEntries(
          Object.entries(sliderSelectors(undefined))
            // Remove the slider to disable it; these two are on unless set, which a list can't show.
            .filter(([name]) => name !== "enabled" && name !== "haptic")
            .map(([name, selector]) => [name, { label: labelFor(name), selector }]),
        ),
      },
    },
    tap_action: { ui_action: {} },
    hold_action: { ui_action: {} },
    double_tap_action: { ui_action: {} },
    tint: { boolean: {} },
    background: { ui_color: {} },
    hide_background: { boolean: {} },
    disabled: { boolean: {} },
    hide_with_parent: { boolean: {} },
    content_layout: choice([...SUB_BUTTON_LAYOUTS]),
    fill_width: { boolean: {} },
    width: { number: { mode: "box", min: 1, unit_of_measurement: "px" } },
    height: { number: { mode: "box", min: 1, unit_of_measurement: "px" } },
    menu: {
      object: {
        fields: Object.fromEntries(
          Object.entries(menuSelectors(undefined))
            .filter(([name]) => name !== "enabled")
            .map(([name, selector]) => [name, { label: labelFor(name), selector }]),
        ),
      },
    },
    visibility: { object: {} },
    hidden: { boolean: {} },
    when: { object: {} },
  },
  "entity",
  "name",
);

export const buttonForm = (entity?: string): Field[] => [
  { name: "entity", selector: { entity: {} } },
  grid(
    { name: "name", selector: { text: {} } },
    { name: "icon", selector: { icon: {} } },
    color("color"),
    { name: "layout", selector: choice(["horizontal", "vertical", "icon"]) },
    { name: "show_icon", selector: { boolean: {} } },
    { name: "picture", selector: { boolean: {} } },
    { name: "tint", selector: { boolean: {} } },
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
  ]),
  section("Sub-buttons", [
    { name: "sub_buttons", selector: SUB_BUTTONS_SELECTOR },
    { name: "sub_button_rows", selector: { number: { mode: "box", min: 1, max: 3 } } },
    { name: "bottom_sub_buttons", selector: SUB_BUTTONS_SELECTOR },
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
  { name: "style", type: "expandable", title: "Design", schema: STYLE_FORM },
  section(
    "Actions",
    [
      "tap_action",
      "hold_action",
      "double_tap_action",
      "icon_tap_action",
      "icon_hold_action",
      "icon_double_tap_action",
    ].map((name) => ({
      name,
      selector: { ui_action: {} },
    })),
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
      return { select: { mode: "dropdown", options: param.options } };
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

/** Slots that take sub-buttons; what other slots take is edited in YAML. */
export const slotsForm = (definition: Definition): Field[] =>
  Object.entries(definition.slots ?? {})
    .filter(([, slot]) => slot.accepts === "sub_button")
    .map(([name]) => ({ name, selector: SUB_BUTTONS_SELECTOR }));
