import { isNode } from "../schema/check";
import type { Tangrams } from "../tangram/resolve";
import { rank, type Texts } from "./catalog";

// Looking for a tangram or a part by what is typed, the same wherever one is chosen.

/** What a part is looked for by, besides its name. */
const ALSO: Record<string, string | undefined> = {
  "new:shape": "circle ring line blob wave path drawing svg",
  "new:stepper": "stepper number counter temperature",
  "new:list": "rows entities table",
  "new:badges": "chips pills",
  "new:badge": "chip pill",
  "new:popup": "popup dialog",
  "new:canvas": "free layers place overlay",
  "new:stack": "column rows together",
  "new:ha_card": "home assistant custom hacs marketplace",
  "new:picture": "image camera photo",
  "new:graph": "history chart line",
  "new:text": "label words",
  "new:tabs": "pages switch",
  "new:nav_bar": "navigation menu",
};

/** Whether a part, as `new:button`, is what is looked for. */
export const findsPart = (value: string, label: string, find: string): boolean =>
  `${label} ${ALSO[value] ?? ""}`.toLowerCase().includes(find.trim().toLowerCase());

/** What a tangram says it is for. */
export function aboutOf(id: string, tangrams: Tangrams): string {
  const definition = tangrams[id]?.definition;
  return isNode(definition) && typeof definition.description === "string"
    ? definition.description
    : "";
}

/** The tangrams that fit what is typed, the best first; as they are given when nothing is. */
export function findTangrams(
  ids: readonly string[],
  tangrams: Tangrams,
  find: string,
): { id: string }[] {
  if (!find.trim()) return ids.map((id) => ({ id }));
  const texts = ids.map((id): Texts => {
    const definition = tangrams[id]?.definition;
    const params = isNode(definition) && isNode(definition.params) ? definition.params : {};
    return {
      id,
      texts: [
        { kind: "name", text: id },
        { kind: "about", text: aboutOf(id, tangrams) },
        ...Object.keys(params).map((name) => ({ kind: "input" as const, text: name })),
      ],
    };
  });
  const found = rank(find, texts);
  return found.length ? found : rank(find, texts, true);
}
