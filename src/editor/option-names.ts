import type { Node } from "../schema/check";
import type { InStudio, Named } from "../schema/tables";
import { TABS, TAB_LABELS, optionGroups } from "./component-form";
import { BLOCK_FORM, labelFor, type Field } from "./forms";
import { JOINED, blockLayout, layoutOf } from "./option-layout";

// Where the Studio and the card editors have an option, and what they call it there: for the
// documentation's tables of options, which name each as both the YAML and the Studio do.

/** What the Studio says for these in place of the option's name. */
const SAID: Record<string, string | undefined> = {
  visibility: "Show when",
  when: "Change when",
  sub_buttons: "Sub-buttons",
  bottom: "Row below the text",
};
/** Parts are added on the card itself, or on a section's first tab; these are not in the forms. */
const ON_THE_CARD = new Set(
  "sub_buttons bottom rows badges elements cards parts header tabs".split(" "),
);
const APART: Record<string, Named | undefined> = {
  style: { name: "Style", tab: TAB_LABELS.look },
  grid_options: { name: "Width", tab: "In a section" },
};

const nameOf = (field: Field): string => SAID[field.name] ?? field.title ?? labelFor(field.name);
/** The options a line asks for: its own, or the few it asks as one. */
const optionsOf = (field: Field): readonly string[] => JOINED[field.name]?.parts ?? [field.name];

/** A part's options that have a line there. */
function namesOf(type: string): Map<string, Named> {
  const out = new Map<string, Named>();
  const node: Node = { type };
  for (const tab of TABS) {
    const groups = optionGroups(type).filter(
      (group) => group.tab === tab && group.block !== "style",
    );
    const { sections, more } = layoutOf(type, tab, groups, node);
    for (const item of [...sections.flatMap(({ items }) => items), ...more]) {
      if (item.kind === "block") {
        const { block, title } = item.group;
        if (block) out.set(block, { name: title, tab: TAB_LABELS[tab] });
        continue;
      }
      for (const option of optionsOf(item.field))
        if (!out.has(option)) out.set(option, { name: nameOf(item.field), tab: TAB_LABELS[tab] });
    }
  }
  return out;
}

const parts = new Map<string, Map<string, Named>>();

export const inStudio: InStudio = (type, option, block) => {
  if (block) {
    const { items, more } = blockLayout({ title: "", block, fields: BLOCK_FORM[block]() });
    const field = [...items, ...more].flatMap((item) =>
      item.kind === "field" && optionsOf(item.field).includes(option) ? [item.field] : [],
    )[0];
    return field && { name: nameOf(field) };
  }
  let names = parts.get(type);
  if (!names) parts.set(type, (names = namesOf(type)));
  return (
    names.get(option) ??
    APART[option] ??
    (ON_THE_CARD.has(option)
      ? { name: SAID[option] ?? labelFor(option), tab: "On the card" }
      : undefined)
  );
};
