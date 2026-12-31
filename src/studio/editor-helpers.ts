/** Constants and small helpers of the tangram editor (editor-page.ts and its inspector). */

import { same as sameValue } from "../schema/same";
import { BLOCK_FORM, isBlock, labelFor, paramField, type Field } from "../editor/forms";
import { isNode, type Node } from "../schema/check";
import { PARAM_TYPE_NAMES, paramSchema, slotKindSchema, type Param } from "../schema/tangram";
import { without } from "../tangram/extend";
import type { RegistryEntry } from "../tangram/resolve";
import type { Path } from "./draft";
import type { PartPiece } from "./piece-options";

export type Change = CustomEvent<{ value: Node }>;
export type Selection =
  /** A part, or a piece of it. */
  | { kind: "node"; path: Path; piece?: PartPiece }
  | { kind: "param"; name: string }
  | { kind: "slot"; name: string }
  | { kind: "about" }
  | { kind: "yaml" };

// As wide as Home Assistant's sections view makes them, measured in 2026.11 at desktop and phone
// widths: a section is 352 to 374 px, so half of one is about 180.
export const PARAM_TYPES = PARAM_TYPE_NAMES;
export const SLOT_TYPES = slotKindSchema.options;
export const BLOCKS = ["style", "slider", "menu", "stepper", "commands"];
export const MAX_UNDO = 100;
export type Layout = "wide" | "medium" | "narrow";
/** The column with the card: a section at its real width, in its frame, with room around it. */
export const CARD = 470;
/**
 * Widths of the page itself, without Home Assistant's sidebar: from the second on, the options stand
 * beside the card; from the first, there is room for words beside the icons over them.
 */
export const WIDE = 1000;
export const MEDIUM = 760;
/** What a section's or a pop-up's cards can be, as the Add menu offers them. */
export const OUTSIDE_POPUPS = ["popup", "nav_bar"];

export const draftKey = (id: string): string => `tangram-studio-draft:${id}`;
/** Unsaved changes to what somebody has saved since: apart, so what is changed next leaves them. */
export const behindKey = (id: string): string => `tangram-studio-behind:${id}`;
/** A value in a few words. */
export const short = (value: unknown): string => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
};
export const label = (field: Field): string => field.title ?? labelFor(field.name);

export const same = (a: RegistryEntry, b: RegistryEntry): boolean =>
  // The definition too: it follows the tangram it extends, whose changes give it no new revision.
  a.revision === b.revision && sameValue(a.definition, b.definition);

/** When a use of a tangram inside this one is shown. */
export const USE_CONDITIONS: Field[] = [
  { name: "hidden", selector: { boolean: {} } },
  { name: "visibility", as: "conditions", selector: { object: {} } },
];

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
export const givenText = (name: string, param: unknown, is?: unknown): string => {
  if (is !== undefined) return `${name} is ${[is].flat().map(String).join(" or ")}`;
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

/** The parameter as its schema has it, or undefined while something in it is not right yet. */
const asParam = (param: Node): Param | undefined => {
  // Whatever its default is: that is what is about to be edited.
  const parsed = paramSchema.safeParse(without(param, "default"));
  return parsed.success ? parsed.data : undefined;
};
const defaultOf = (param: Param): Field => ({
  ...paramField("default", param),
  title: "Default",
  required: false,
});

export function fieldsOfParam(param: Node): Field[] {
  const type = String(param.type);
  const number = { number: { mode: "box", step: "any" } };
  const fields: Field[] = [
    {
      name: "type",
      required: true,
      selector: {
        select: {
          mode: "dropdown",
          options: PARAM_TYPES.map((value) => ({ value, label: labelFor(typeWord(value)) })),
        },
      },
    },
    { name: "name", title: "Called in forms", selector: { text: {} } },
    { name: "description", selector: { text: {} } },
    { name: "group", title: "In a group", selector: { text: {} } },
    { name: "required", selector: { boolean: {} } },
  ];
  if (type === "number")
    fields.push({ name: "min", selector: number }, { name: "max", selector: number });
  if (type === "entity") {
    fields.push({
      name: "domain",
      title: "Domain",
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
    );
    // A list's default is edited as each use's list is, once what its items are is settled.
    const list = asParam(param);
    if (list) fields.push(defaultOf(list));
    return fields;
  }
  const valid = asParam(param);
  if (!valid) return fields;
  if (isBlock(valid)) {
    const names = BLOCK_FORM[valid.type]()
      .flatMap((f) => (f.schema ? f.schema : [f]))
      .map((f) => f.name);
    fields.push({
      name: "options",
      title: "Only these options",
      selector: {
        select: {
          multiple: true,
          mode: "list",
          options: names.map((value) => ({ value, label: labelFor(value) })),
        },
      },
    });
  }
  fields.push(defaultOf(valid));
  return fields;
}

/** A parameter's type as a person says it: YAML's "string" is text. */
export const typeWord = (type: unknown): string =>
  type === "string" ? "text" : type === "enum" ? "choice" : String(type ?? "").replaceAll("_", " ");
