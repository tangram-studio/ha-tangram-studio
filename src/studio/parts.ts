import { same } from "../schema/same";
import { acceptedTypes } from "../schema/tangram";
import type { Group, Path, TreeNode } from "./draft";

// What the editor's list of parts shows of a tangram: its parts, and nothing that only stands around
// one. A repeat or a condition is a label on its part, and the small parts a button holds are among
// that button's options.

type Items = Group & { items: TreeNode[] };

/** A part with the repeats and conditions around it, the outermost first. */
export interface Part {
  item: TreeNode;
  around: TreeNode[];
}

/** The part a repeat or a condition is around; one of several parts at once stays a part itself. */
export function partOf(item: TreeNode): Part {
  const around: TreeNode[] = [];
  let at = item;
  while (at.inner) {
    around.push(at);
    at = at.inner;
  }
  return { item: at, around };
}

/** Whether a list is among the options of the part that has it: small parts, or a pop-up's header. */
export const isSide = ({ key, accepts }: Group): boolean =>
  key.at(-1) === "header" ||
  acceptedTypes(accepts).every((type) => type === "sub_button" || type === "divider");

/** The lists whose parts stand under this one in the list of parts. */
export const mainLists = (item: TreeNode): Items[] => item.groups.filter((one) => !isSide(one));
/** The lists that are among its options. */
export const sideLists = (item: TreeNode): Items[] => item.groups.filter(isSide);

/** The part that the list of parts marks for a selected one: itself, or the one it is an option of. */
export function markedFor(tree: TreeNode, selected: Path): Path {
  const { item } = partOf(tree);
  const within = (path: Path) => path.every((key, i) => same(selected[i], key));
  for (const list of mainLists(item)) {
    const next = list.items.find((one) => within(one.path));
    if (next) return markedFor(next, selected);
  }
  return item.path;
}

/**
 * The list that "Add" under the card adds to: the outermost part's own, or that of the tab the
 * selected part is in. Undefined where the outermost part holds none, so something goes around it.
 */
export function listToAddTo(tree: TreeNode, selected: Path): Items | undefined {
  const { item } = partOf(tree);
  const list = mainLists(item).at(-1);
  if (item.type !== "tabs" || !list) return list;
  const tab =
    list.items.find(({ path }) => path.every((key, i) => selected[i] === key)) ?? list.items[0];
  return tab ? mainLists(partOf(tab).item).at(-1) : list;
}
