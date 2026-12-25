/** Constants and small helpers of the tangram editor (editor-page.ts and its inspector). */

import { same as sameValue } from "../schema/same";
import { BLOCK_FORM, isBlock, labelFor, paramSelector, type Field } from "../editor/forms";
import { isNode, type Node } from "../schema/check";
import { PARAM_TYPE_NAMES, paramSchema, slotKindSchema, type Param } from "../schema/tangram";
import type { RegistryEntry } from "../tangram/resolve";
import type { Path } from "./draft";

export type Change = CustomEvent<{ value: Node }>;
export type Selection =
  | { kind: "node"; path: Path }
  | { kind: "param"; name: string }
  | { kind: "slot"; name: string }
  | { kind: "about" }
  | { kind: "yaml" };

export const ICONS: Record<string, string | undefined> = {
  button: "mdi:gesture-tap-button",
  sub_button: "mdi:circle-medium",
  list: "mdi:format-list-bulleted",
  badges: "mdi:label-multiple-outline",
  picture: "mdi:image-outline",
  group: "mdi:card-multiple-outline",
  tabs: "mdi:tab",
  tab: "mdi:tab",
  popup: "mdi:dock-window",
  nav_bar: "mdi:dock-bottom",
  row: "mdi:table-row",
  section: "mdi:view-grid-outline",
  ha_card: "mdi:home-assistant",
  heading: "mdi:format-header-pound",
  stack: "mdi:card-outline",
  divider: "mdi:minus",
  graph: "mdi:chart-line",
  forecast: "mdi:weather-partly-cloudy",
  spacer: "mdi:arrow-expand-horizontal",
  slider: "mdi:tune-variant",
  stepper: "mdi:plus-minus-variant",
  badge: "mdi:label-outline",
  icon: "mdi:emoticon-outline",
  text: "mdi:format-text",
  tangram: "mdi:puzzle-outline",
  slot: "mdi:tray-arrow-down",
  each: "mdi:repeat",
  if: "mdi:eye-check-outline",
  other: "mdi:code-braces",
};
// As wide as Home Assistant's sections view makes them, measured in 2026.11 at desktop and phone
// widths: a section is 352 to 374 px, so half of one is about 180.
export const PARAM_TYPES = PARAM_TYPE_NAMES;
export const SLOT_TYPES = slotKindSchema.options;
export const BLOCKS = ["style", "slider", "menu", "stepper", "commands"];
export const MAX_UNDO = 100;
export type Layout = "wide" | "medium" | "narrow";
/**
 * Widths of the page itself, without Home Assistant's sidebar: three panes need the structure
 * (270 px) and the options (400 px) beside a preview a section fits in; two need the options beside
 * a preview as wide as a phone.
 */
export const WIDE = 1150;
export const MEDIUM = 720;
/** What a section's or a pop-up's cards can be, as the Add menu offers them. */
export const OUTSIDE_POPUPS = ["popup", "nav_bar"];

export const draftKey = (id: string): string => `tangram-studio-draft:${id}`;
/** A value in a few words. */
export const short = (value: unknown): string => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
};
export const label = (field: Field): string => field.title ?? labelFor(field.name);

export const same = (a: RegistryEntry, b: RegistryEntry): boolean =>
  // The definition too: it follows the tangram it extends, whose changes give it no new revision.
  a.revision === b.revision && sameValue(a.definition, b.definition);

export const MARK = { same: "  ", added: "+ ", removed: "- " };

export const VISIBILITY: Field = { name: "visibility", selector: { object: {} } };

/** The parameter that can be passed on to this one. */
export const kindOf = (param: Param): Node =>
  Object.fromEntries(
    Object.entries(param).filter(([key]) => key !== "default" && key !== "required"),
  );

export const stringOf = (value: unknown): string => (typeof value === "string" ? value : "");

export const select = (options: readonly string[], multiple = false): Record<string, unknown> => ({
  select: {
    mode: "dropdown",
    ...(multiple ? { multiple } : {}),
    options: options.map((value) => ({ value, label: labelFor(value) })),
  },
});

/** An item a repeat goes through, or a field of one, in words: `each light`, `each strip's lock`. */
export const eachText = (item: string): string => {
  const [name, ...fields] = item.split(".");
  return `each ${name}${fields.map((field) => `'s ${field.replaceAll("_", " ")}`).join("")}`;
};

/** When a part that depends on a parameter is shown: `climate is given`. */
export const givenText = (name: string, param: unknown): string => {
  const type = isNode(param) ? param.type : undefined;
  return `${name} ${type === "boolean" ? "is on" : type === "list" ? "has items" : "is given"}`;
};

/** Whether Ctrl+Z belongs to where it is pressed: a field with text, or a dialog. */
export const hasOwnUndo = (path: readonly EventTarget[]): boolean =>
  path.some(
    (at) =>
      at instanceof HTMLElement &&
      (at.isContentEditable ||
        at.matches(
          "textarea, ha-dialog, input:not([type=checkbox], [type=radio], [type=range], [type=color])",
        )),
  );

/** Whether a declared parameter can set an option that wants this kind. */
export function alike(kind: Node, param: Node): boolean {
  if (kind.type === param.type) {
    return (
      kind.type !== "enum" ||
      (Array.isArray(param.options) &&
        Array.isArray(kind.options) &&
        param.options.every((option) => (kind.options as unknown[]).includes(option)))
    );
  }
  return kind.type === "string" && param.type === "template";
}

export function fieldsOfParam(param: Node): Field[] {
  const type = String(param.type);
  const number = { number: { mode: "box", step: "any" } };
  const fields: Field[] = [
    { name: "type", selector: select(PARAM_TYPES) },
    { name: "description", selector: { text: {} } },
    { name: "required", selector: { boolean: {} } },
  ];
  if (type === "number")
    fields.push({ name: "min", selector: number }, { name: "max", selector: number });
  if (type === "entity") {
    fields.push({
      name: "domain",
      title: "Only these domains",
      selector: { text: { multiple: true } },
    });
  }
  if (type === "enum") {
    fields.push({ name: "options", title: "Option", selector: { text: { multiple: true } } });
  }
  if (type === "list") {
    const count = { number: { min: 0, mode: "box", step: 1 } };
    fields.push(
      { name: "min", title: "At least", selector: count },
      { name: "max", title: "At most", selector: count },
      { name: "default", selector: { object: {} } },
    );
    return fields;
  }
  const parsed = paramSchema.safeParse(param);
  if (!parsed.success) return fields;
  const valid: Param = parsed.data;
  if (isBlock(valid)) {
    const names = BLOCK_FORM[valid.type]()
      .flatMap((f) => (f.schema ? f.schema : [f]))
      .map((f) => f.name);
    fields.push(
      {
        name: "options",
        title: "Only these options",
        selector: {
          select: {
            multiple: true,
            mode: "list",
            options: names.map((value) => ({ value, label: labelFor(value) })),
          },
        },
      },
      { name: "default", selector: { object: {} } },
    );
  } else {
    fields.push({
      name: "default",
      selector: paramSelector(valid),
      ...(valid.type === "conditions" && { conditions: true }),
    });
  }
  return fields;
}

/** A section of one column span, as the cards of a section tangram are laid out. */
export const SECTION = { type: "grid" };
