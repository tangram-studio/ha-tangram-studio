import { isMap } from "../ha/maps";
import { isTemplate } from "../schema/check";
import { moreMenu, type MenuItem } from "../studio/ui";
import { labelFor, type Field } from "./forms";
import { mappable, templatable } from "./map-model";

/** The ways an option can have its value: one value, one for each state, or a template. */
export interface Kinds {
  items: readonly (MenuItem & { on: boolean })[];
  pick(value: string): void;
  /** The option's name in words. */
  name: string;
}

/** The ways an option can have its value, or nothing where it has only one. */
export function kindsOf(
  field: Field,
  value: unknown,
  set: (value: unknown) => void,
): Kinds | undefined {
  if (field.name === "add_ons" || !templatable(field) || isMap(value)) return undefined;
  const template = isTemplate(value);
  const now = template ? undefined : value;
  return {
    items: [
      { value: "one", label: "One value", on: !template },
      ...(mappable(field) ? [{ value: "map", label: "Change with the state", on: false }] : []),
      { value: "template", label: "A template", on: template },
    ],
    pick: (to) => {
      if (to === "map") set({ map: {}, ...(now !== undefined && { default: now }) });
      else if (to === "template" && !template) set({ template: startOf(now) });
      else if (to === "one" && template) set(undefined);
    },
    name: field.title ?? labelFor(field.name),
  };
}

/** The menu of them, where no parameter can set the option: the Studio's link menu has them too. */
export const kindMenu = ({ items, pick, name }: Kinds) =>
  moreMenu(
    items.map(({ on, ...item }) => ({ ...item, icon: on ? "mdi:check" : "mdi:blank" })),
    pick,
    `What sets ${name}`,
    "mdi:state-machine",
    items[0]!.on,
  );

/** A template that gives what the option is now, to go on from. */
const startOf = (value: unknown): string =>
  ["string", "number", "boolean"].includes(typeof value) && value !== ""
    ? String(value as string | number | boolean)
    : "{{ none }}";
