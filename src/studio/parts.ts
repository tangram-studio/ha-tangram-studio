import { same } from "../schema/same";
import { impliedType } from "../schema/tangram";
import type { Group, Path, TreeNode } from "./draft";

// What the editor's list of parts shows of a tangram: its parts, and nothing that only stands around
// one. A repeat in a list is a part that holds others; a condition, and what finds the one item a part is
// drawn for, are labels on that part. A condition written for several is shown as a group of them. The small parts a button holds are among that button's options.

type Items = Group & { items: TreeNode[] };

/** A part with what finds its item, or shows it only sometimes, around it, the outermost first. */
export interface Part {
  item: TreeNode;
  around: TreeNode[];
}

/** The part that such a thing is around; a repeat in a list is a part itself. */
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
  key.at(-1) === "header" || impliedType(accepts) === "sub_button";

/** The lists whose parts stand under this one in the list of parts. */
export const mainLists = (item: TreeNode): Items[] => item.groups.filter((one) => !isSide(one));
/** The lists that are among its options. */
export const sideLists = (item: TreeNode): Items[] => item.groups.filter(isSide);

/** The cards among its small parts, which are parts like any other: they stand under it too. */
export const cardsIn = (item: TreeNode): TreeNode[] =>
  sideLists(item)
    .flatMap(({ items }) => items)
    .filter((one) => partOf(one).item.type === "ha_card");

/** Whether it is only a drawing: shapes, or a group of nothing else. */
const isDrawing = (item: TreeNode): boolean => {
  const { item: part } = partOf(item);
  const inside = mainLists(part).flatMap(({ items }) => items);
  return part.type === "shape" || (inside.length > 0 && inside.every(isDrawing));
};

/** Whether what is under a part starts folded: the pieces of a drawing are seldom what one looks for. */
export const startsFolded = (item: TreeNode): boolean =>
  partOf(item).item.type !== "shape" && isDrawing(item);

/** The part that the list of parts marks for a selected one: itself, or the one it is an option of. */
export function markedFor(tree: TreeNode, selected: Path): Path {
  const { item } = partOf(tree);
  const within = (path: Path) => path.every((key, i) => same(selected[i], key));
  for (const items of [...mainLists(item).map((list) => list.items), cardsIn(item)]) {
    const next = items.find((one) => within(one.path));
    if (next) return markedFor(next, selected);
  }
  return item.path;
}

/**
 * The list that "Add" under the card adds to: that of the part selected, or else the one it is in.
 * A repeat is added to only while it is itself selected: next to a card it has made stands beside the
 * whole repeat, as with the "+" on that card.
 * Undefined where the outermost part holds none, so something goes around it.
 */
export function listToAddTo(tree: TreeNode, selected: Path): Items | undefined {
  let list: Items | undefined;
  let at: TreeNode | undefined = tree;
  while (at) {
    const { item }: Part = partOf(at);
    const lists = mainLists(item);
    // A tab is added in its own row; what is added to the tabs goes in the tab shown.
    if (item.type === "tabs" && lists.length) {
      const [{ items }] = lists as [Items];
      at = items.find(({ path }) => path.every((key, i) => same(selected[i], key))) ?? items[0];
      list = lists[0];
      continue;
    }
    const passed = item.kind === "each" && selected.length > item.path.length;
    if (!passed) list = lists.at(-1) ?? list;
    at = lists
      .flatMap(({ items }) => items)
      .find(({ path }) => path.every((key, i) => same(selected[i], key)));
  }
  return list;
}
