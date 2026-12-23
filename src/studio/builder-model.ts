// The visual builder (S11): which part of the draft a component drawn in the preview stands for,
// which list a dragged part would go into, and where in it. Kept apart from the elements so it can
// be tested on its own.
import { isNode, type Node } from "../schema/check";
import { COMPONENT_LEVEL } from "../schema/components";
import { eachOf, ifOf, paramOf, slotOf, type Group, type Path, type TreeNode } from "./draft";

/** The key the preview's components carry, in builder mode: their path in what was resolved. */
export const AT = "$at";

/** The type the items of a list have when they don't say. */
const IMPLIED: Record<string, string> = {
  sub_buttons: "sub_button",
  bottom: "sub_button",
  rows: "row",
  badges: "badge",
};

/**
 * A copy of a resolved component in which every component says where it is (`$at`, a JSON path).
 * Another card's own configuration (`card`) and Home Assistant's features are left alone.
 */
export function annotate(value: unknown, path: Path = [], implied?: string): unknown {
  if (Array.isArray(value)) return value.map((item, i) => annotate(item, [...path, i], implied));
  if (!isNode(value)) return value;
  const copy: Node = {};
  for (const [key, child] of Object.entries(value)) {
    copy[key] =
      key === "card" || key === "features" ? child : annotate(child, [...path, key], IMPLIED[key]);
  }
  const type = value.type ?? implied;
  if (typeof type === "string" && Object.hasOwn(COMPONENT_LEVEL, type)) {
    copy[AT] = JSON.stringify(path);
  }
  return copy;
}

/** A part of the draft that stands for something else once resolved. */
const expands = (value: unknown): boolean =>
  paramOf(value) !== undefined ||
  slotOf(value) !== undefined ||
  eachOf(value) !== undefined ||
  ifOf(value) !== undefined ||
  (isNode(value) && value.type === "tangram");

/** An item of a list that may become any number of items. */
const spreads = (value: unknown): boolean =>
  slotOf(value) !== undefined || eachOf(value) !== undefined || ifOf(value) !== undefined;

/**
 * The part of the draft that a resolved path stands for: the same path while nothing on the way
 * expands (a nested tangram, `$each`, `$if`, a slot or a parameter), else the part that does.
 * `sources` says which item of a list each one drawn was made from.
 */
export function draftPathOf(
  render: unknown,
  resolved: Path,
  sources: ReadonlyMap<string, readonly number[]> = new Map(),
): Path {
  let node: unknown = render;
  let found: Path = [];
  const at: Path = [];
  for (const drawn of resolved) {
    if (expands(node)) break;
    let key = drawn;
    if (Array.isArray(node) && typeof drawn === "number") {
      const from = sources.get(["render", ...at].join("."));
      // Items that may stand for any number of others move every item after them.
      if (!from && node.some(spreads)) break;
      key = from?.[drawn] ?? drawn;
    }
    const next: unknown =
      Array.isArray(node) && typeof key === "number"
        ? node[key]
        : isNode(node)
          ? node[String(key)]
          : undefined;
    if (next === undefined) break;
    at.push(key);
    node = next;
    // A parameter in place of a field is not a part of its own; the part it is in stands for it.
    if (isNode(node) && (typeof key === "number" || paramOf(node) === undefined)) found = [...at];
  }
  return found;
}

export function findNode(tree: TreeNode, path: Path): TreeNode | undefined {
  if (JSON.stringify(tree.path) === JSON.stringify(path)) return tree;
  for (const group of tree.groups) {
    for (const item of group.items) {
      const found = findNode(item, path);
      if (found) return found;
    }
  }
  return undefined;
}

/** The parts from `tree` down to the one at `path`, both included; empty when it is not there. */
export function trail(tree: TreeNode, path: Path): TreeNode[] {
  if (JSON.stringify(tree.path) === JSON.stringify(path)) return [tree];
  for (const group of tree.groups)
    for (const item of group.items) {
      const below = trail(item, path);
      if (below.length) return [tree, ...below];
    }
  return [];
}

/** The list a part dropped on `over` goes into: its own first, then the one it is in, upwards. */
export function listFor(
  tree: TreeNode,
  over: Path,
  takes: (group: Group) => boolean,
): (Group & { items: TreeNode[] }) | undefined {
  for (let at = over; ;) {
    const node = findNode(tree, at);
    const own = node?.groups.find((group) => takes(group));
    if (own) return own;
    if (!at.length) return undefined;
    // The list this part is in, if it is in one.
    const list = typeof at.at(-1) === "number" ? at.slice(0, -1) : undefined;
    const parent = list && findParent(tree, list);
    const around = parent?.groups.find(
      (group) => JSON.stringify(group.key) === JSON.stringify(list),
    );
    if (around && takes(around)) return around;
    at = parentOf(tree, at);
  }
}

/** The node whose group has this key. */
function findParent(tree: TreeNode, list: Path): TreeNode | undefined {
  if (tree.groups.some((group) => JSON.stringify(group.key) === JSON.stringify(list))) return tree;
  for (const group of tree.groups) {
    for (const item of group.items) {
      const found = findParent(item, list);
      if (found) return found;
    }
  }
  return undefined;
}

/** The path of the part around this one. */
function parentOf(tree: TreeNode, path: Path): Path {
  for (let n = path.length - 1; n >= 0; n--) {
    const candidate = path.slice(0, n);
    if (findNode(tree, candidate)) return candidate;
  }
  return [];
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Where among drawn items a point goes, in reading order: after every item that is above it, or
 * on its line and before it (left of its middle, or right of it right to left).
 */
export function indexAmong(boxes: readonly Box[], x: number, y: number, rtl = false): number {
  let index = 0;
  boxes.forEach((box, i) => {
    const middle = (box.left + box.right) / 2;
    const passed = y >= box.bottom || (y >= box.top && (rtl ? x < middle : x > middle));
    if (passed) index = i + 1;
  });
  return index;
}

/** How far from an edge of the preview a drag scrolls it, and how fast at the edge itself. */
const EDGE = 48;
const FASTEST = 12;

/** The pixels to scroll by in a frame for a drag at a point: more the nearer it is to an edge. */
export function edgeStep(view: Box, x: number, y: number): number {
  if (x < view.left || x > view.right || y < view.top || y > view.bottom) return 0;
  const up = view.top + EDGE - y;
  const down = y - (view.bottom - EDGE);
  if (up > 0) return -Math.ceil((up / EDGE) * FASTEST);
  return down > 0 ? Math.ceil((down / EDGE) * FASTEST) : 0;
}

/**
 * The place in a list for a point between its drawn boxes, `passed` of them before it. An item drawn
 * as several boxes (`$each`) is not split: what falls inside it goes to its nearer end. Gives the
 * place in the list and the box it is before, for the line that shows it.
 */
export function placeAmong(
  boxes: readonly { index: number }[],
  passed: number,
  length: number,
): { index: number; before: number } {
  const at = boxes[passed];
  if (!at) return { index: length, before: boxes.length };
  const first = boxes.findIndex(({ index }) => index === at.index);
  const last = boxes.findLastIndex(({ index }) => index === at.index);
  if (passed === first || passed - first <= last + 1 - passed)
    return { index: at.index, before: first };
  return { index: at.index + 1, before: last + 1 };
}

/** Whether items run down the page rather than across it. */
export const stacked = (boxes: readonly Box[]): boolean =>
  boxes.length < 2 || boxes.every((box, i) => i === 0 || box.top >= boxes[i - 1]!.bottom - 2);

/** A card's width in the section's twelve columns, from where its far edge is dragged to. */
export function columnsAt(start: number, edge: number, sectionWidth: number, rtl = false): number {
  const column = sectionWidth / 12;
  const width = rtl ? start - edge : edge - start;
  return Math.min(12, Math.max(1, Math.round(width / column)));
}
