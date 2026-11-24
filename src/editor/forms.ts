import type { Definition, Param } from "../schema/tangram";

// Form descriptions for Home Assistant's own form element, so editing looks like any other card.
export interface Field {
  name: string;
  type?: "expandable" | "grid";
  title?: string;
  flatten?: boolean;
  required?: boolean;
  selector?: Record<string, unknown>;
  schema?: Field[];
}

const px = (name: string, max: number): Field => ({
  name,
  selector: { number: { min: 0, max, mode: "box", unit_of_measurement: "px" } },
});
const color = (name: string): Field => ({ name, selector: { ui_color: {} } });
const flag = (name: string): Field => ({ name, selector: { boolean: {} } });
const options = (name: string, values: string[]): Field => ({
  name,
  selector: {
    select: {
      mode: "dropdown",
      options: values.map((value) => ({ value, label: labelFor(value) })),
    },
  },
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
];

/** Options the form doesn't list (text lines, sub-buttons) stay in YAML and are kept as they are. */
export const BUTTON_FORM: Field[] = [
  { name: "entity", selector: { entity: {} } },
  grid(
    { name: "name", selector: { text: {} } },
    { name: "icon", selector: { icon: {} } },
    color("color"),
    options("layout", ["horizontal", "vertical"]),
  ),
  {
    name: "style",
    type: "expandable",
    title: "Design",
    schema: STYLE_FORM,
  },
  {
    name: "slider",
    type: "expandable",
    title: "Slider",
    schema: [flag("enabled"), flag("read_only"), options("activation", ["hold", "tap"])],
  },
  {
    name: "",
    type: "expandable",
    title: "Actions",
    flatten: true,
    schema: ["tap_action", "hold_action", "double_tap_action"].map((name) => ({
      name,
      selector: { ui_action: {} },
    })),
  },
];

export function labelFor(name: string): string {
  const text = name.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function selector(param: Param): Record<string, unknown> {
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
    case "enum":
      return { select: { mode: "dropdown", options: param.options } };
  }
}

/** One field for each parameter a tangram declares. */
export const paramsForm = (definition: Definition): Field[] =>
  Object.entries(definition.params ?? {}).map(([name, param]) => ({
    name,
    required: param.required ?? false,
    selector: selector(param),
  }));

/** Forms leave cleared fields behind as empty values; an absent key is what they mean. */
export function withoutEmpty(config: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(config).filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    ),
  );
}
