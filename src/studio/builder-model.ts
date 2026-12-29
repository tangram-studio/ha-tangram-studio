// The visual builder (S11): which part of the draft a component drawn in the preview stands for,
// which list a dragged part would go into, and where in it. Kept apart from the elements so it can
// be tested on its own.
import { isNode, type Node } from "../schema/check";
import { COMPONENT_LEVEL } from "../schema/components";
import { isLive, kindOfLive } from "../schema/found";
import {
  childrenOf,
  getAt,
  isAround,
  isLoop,
  paramOf,
  placeIn,
  slotOf,
  type Group,
  type Path,
  type TreeNode,
} from "./draft";
import { inList } from "./grow";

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
  // What repeats a part while it is drawn is none itself; the part in it is what the list takes.
  if (isLive(value)) {
    for (const [key, child] of Object.entries(value))
      copy[key] = key === "$each" ? child : annotate(child, [...path, key], implied);
    return copy;
  }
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
  (isNode(value) && value.type === "tangram");

/** An item of a list that may become any number of items; a live repeat stays one. */
const spreads = (value: unknown): boolean =>
  slotOf(value) !== undefined || (isAround(value) && !isLive(value));

/**
 * The part of the draft that a resolved path stands for: the same path while nothing on the way
 * expands (a nested tangram, a slot or a parameter), else the part that does. What a `$each` or
 * `$if` draws is the part in it; one over a filter is still there, resolved. `sources` says which item of a list each one drawn was made from.
 * `whole` when the path is that part's own, not one of something inside it.
 */
export function partOf(
  render: unknown,
  resolved: Path,
  sources: ReadonlyMap<string, readonly number[]> = new Map(),
): { path: Path; whole: boolean } {
  let node: unknown = render;
  let found: Path = [];
  const at: Path = [];
  // The same without `render`, as the sources name a list; none are kept inside a `$each`.
  let named: Path | undefined = ["render"];
  let taken = 0;
  let several = false;
  if (isLoop(node) && isNode(node.render)) {
    named = undefined;
    at.push("render");
    node = node.render;
    found = [...at];
  }
  for (const drawn of resolved) {
    if (several || expands(node)) break;
    let key = drawn;
    if (Array.isArray(node) && typeof drawn === "number") {
      const from = named && sources.get(named.join("."));
      // Items that may stand for any number of others move every item after them.
      if (!from && node.slice(0, drawn + 1).some(spreads)) break;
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
    named?.push(key);
    taken++;
    node = next;
    // A parameter in place of a field is not a part of its own; the part it is in stands for it.
    if (isNode(node) && (typeof key === "number" || paramOf(node) === undefined)) found = [...at];
    if (isLive(node) && kindOfLive(node) !== "attribute") named = undefined;
    while (isAround(node) && !isLive(node)) {
      if (isLoop(node)) named = undefined;
      // Which of several parts was drawn is not known: the repeat stands for them.
      several = !isNode(node.render);
      if (several) break;
      at.push("render");
      node = node.render;
      found = [...at];
    }
  }
  return {
    path: found,
    whole: taken === resolved.length && found.length === at.length,
  };
}

export const draftPathOf = (...of: Parameters<typeof partOf>): Path => partOf(...of).path;

export function findNode(tree: TreeNode, path: Path): TreeNode | undefined {
  if (same(tree.path, path)) return tree;
  for (const item of childrenOf(tree)) {
    const found = findNode(item, path);
    if (found) return found;
  }
  return undefined;
}

/** The parts from `tree` down to the one at `path`, both included; empty when it is not there. */
export function trail(tree: TreeNode, path: Path): TreeNode[] {
  if (same(tree.path, path)) return [tree];
  for (const item of childrenOf(tree)) {
    const below = trail(item, path);
    if (below.length) return [tree, ...below];
  }
  return [];
}

const same = (a: Path, b: Path): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * The part a press on `hit` is for. A card is one thing: a press anywhere on it is for the card, not
 * for what is inside it, until a double press (`deeper`) goes one part further in. From a part
 * inside a card, a press on another part of the same card is for that one.
 */
export function pressed(
  tree: TreeNode,
  hit: Path,
  selected: Path | undefined,
  deeper = false,
): Path {
  let at = hit;
  while (at.length && !findNode(tree, at)) at = parentOf(tree, at);
  // The outermost part is around everything: a press is for it only where nothing else is.
  // A repeat or a condition is drawn as what is in it: a press is for that, where it is known.
  const chain = trail(tree, at)
    .slice(1)
    .filter(({ path, kind }) => same(path, at) || (kind !== "each" && kind !== "if"))
    .map((node) => node.path);
  if (!chain.length) return [];
  const now = selected ? chain.findIndex((path) => same(path, selected)) : -1;
  if (now >= 0) return chain[Math.min(now + (deeper ? 1 : 0), chain.length - 1)]!;
  const around = chain.filter((path) => path.every((key, i) => selected?.[i] === key)).length;
  return chain[Math.min(around, chain.length - 1)]!;
}

/** The outermost repeat right around a part of a list, or the part itself. */
export function standing(render: unknown, path: Path): Path {
  const own = inList(render, path);
  const { list } = placeIn(own);
  const holder = list.slice(0, -1);
  const repeat = getAt(render, holder);
  return own.length &&
    list.at(-1) === "render" &&
    isNode(repeat) &&
    "$each" in repeat &&
    inList(render, holder).length
    ? standing(render, holder)
    : own;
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
export function findParent(tree: TreeNode, list: Path): TreeNode | undefined {
  if (tree.groups.some((group) => JSON.stringify(group.key) === JSON.stringify(list))) return tree;
  for (const item of childrenOf(tree)) {
    const found = findParent(item, list);
    if (found) return found;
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

/** Whether nothing else is on a box's line. */
export const alone = (boxes: readonly Box[], box: Box): boolean =>
  boxes.every(
    (other) => other === box || other.top >= box.bottom - 2 || other.bottom <= box.top + 2,
  );

/**
 * Where among drawn items a point goes, in reading order: after every item that is above it, or
 * on its line and before it (left of its middle, or right of it right to left). An item alone on
 * its line is passed at half its height instead, or beside its far edge; one that is alone in the
 * list, which may go either way, across its diagonal.
 */
export function indexAmong(boxes: readonly Box[], x: number, y: number, rtl = false): number {
  let index = 0;
  boxes.forEach((box, i) => {
    // From 0 at its near edge to 1 at its far one.
    const across = (rtl ? box.right - x : x - box.left) / (box.right - box.left);
    const down = (y - box.top) / (box.bottom - box.top);
    const past =
      boxes.length === 1
        ? across + down > 1
        : alone(boxes, box)
          ? down > 0.5 || across > 1
          : across > 0.5;
    if (down >= 1 || (down >= 0 && past)) index = i + 1;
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

/**
 * Where the line for a place before box `before` goes: which box it is at, whether at that box's end
 * rather than its start, and whether it lies across the page (between lines) or stands beside it.
 */
export function lineAt(
  boxes: readonly Box[],
  before: number,
  x: number,
  y: number,
): { box: number; end: boolean; across: boolean } {
  const last = boxes[before - 1];
  // At the end of the line the pointer is on, not at the start of the next.
  const beside = last && y >= last.top && y < last.bottom;
  if (beside && (!alone(boxes, last) || x < last.left || x > last.right))
    return { box: before - 1, end: true, across: false };
  const box = Math.min(before, boxes.length - 1);
  return {
    box,
    end: before >= boxes.length,
    across: alone(boxes, boxes[box]!),
  };
}

/** A card's width in the section's twelve columns, from where its far edge is dragged to. */
export function columnsAt(start: number, edge: number, sectionWidth: number, rtl = false): number {
  const column = sectionWidth / 12;
  const width = rtl ? start - edge : edge - start;
  return Math.min(12, Math.max(1, Math.round(width / column)));
}
