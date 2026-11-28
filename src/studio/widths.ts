import { BLOCK_KEYS, isNode, overlay, type Node } from "../schema/check";

/**
 * The widths the Studio previews at, and the range of card widths each stands for: between two
 * widths, the line is half way. A change made "only at this width" is a `when` entry with a width
 * condition for that range.
 */
export const WIDTHS = [
  { label: "Half", width: 180, title: "Half a section: 6 of its 12 columns" },
  { label: "Section", width: 370, title: "A whole section, which is also about a phone's width" },
  { label: "Wide", width: 760, title: "A section two columns wide" },
] as const;

export interface Range {
  condition: "width";
  above?: number;
  below?: number;
}

/** The range of card widths that a preview width stands for. */
export function rangeOf(width: number): Range {
  const index = WIDTHS.findIndex((one) => one.width === width);
  const before = WIDTHS[index - 1];
  const after = WIDTHS[index + 1];
  const range: Range = { condition: "width" };
  if (before) range.above = Math.round((before.width + width) / 2);
  if (after) range.below = Math.round((width + after.width) / 2);
  return range;
}

/** The range in words, such as "narrower than 275 px". */
export function rangeText({ above, below }: Range): string {
  const parts = [];
  if (above !== undefined) parts.push(`wider than ${above} px`);
  if (below !== undefined) parts.push(`narrower than ${below} px`);
  return parts.join(" and ");
}

const isRange = (value: unknown, range: Range): boolean =>
  isNode(value) &&
  value.condition === "width" &&
  value.above === range.above &&
  value.below === range.below &&
  Object.keys(value).length === Object.keys(range).length;

const whenOf = (node: Node): unknown[] => (Array.isArray(node.when) ? node.when : []);

/** The index in `when` of the entry for this range, if there is one. */
export function branchIndex(node: Node, range: Range): number {
  return whenOf(node).findIndex((branch) => isNode(branch) && isRange(branch.if, range));
}

/** What the entry for this range changes, or nothing. */
export function changesAt(node: Node, range: Range): Node {
  const branch = whenOf(node)[branchIndex(node, range)];
  return isNode(branch) && isNode(branch.set) ? branch.set : {};
}

/** The component as a card in that range shows it, before any other condition. */
export function viewAt(node: Node, range: Range): Node {
  return overlay(node, changesAt(node, range));
}

/**
 * Writes one option (a top-level key, or a whole block such as `style`) for this range only. Set to
 * what the component has at every width, or to nothing, the change is dropped; an entry left with
 * no changes is removed.
 */
export function setAt(node: Node, range: Range, key: string, value: unknown): Node {
  const set = { ...changesAt(node, range) };
  const base = node[key];
  // In a block (`style`, `slider`...), only what differs, so the YAML says what this width changes.
  const changed =
    BLOCK_KEYS.has(key) && isNode(value) && isNode(base)
      ? Object.fromEntries(
          Object.entries(value).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(base[k])),
        )
      : value;
  const same =
    changed === undefined ||
    JSON.stringify(changed) === JSON.stringify(base) ||
    (BLOCK_KEYS.has(key) && isNode(changed) && Object.keys(changed).length === 0);
  if (same) delete set[key];
  else set[key] = changed;
  const when = whenOf(node).slice();
  const index = branchIndex(node, range);
  const branch = { if: { ...range }, set };
  if (Object.keys(set).length === 0) {
    if (index >= 0) when.splice(index, 1);
  } else if (index >= 0) when[index] = branch;
  // Last, so it wins over the conditions already there, as the Studio showed it.
  else when.push(branch);
  const next: Node = { ...node, when };
  if (when.length === 0) delete next.when;
  return next;
}
