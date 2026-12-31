import { joined, summary } from "../editor/conditions-model";
import { BLOCK_KEYS, isNode, overlay, type Node } from "../schema/check";
import { askOf, isGiven, type Ask, type Path } from "./draft";

/**
 * A part's rules: the entries of its `when`, each a few options that change while its conditions
 * hold. The Studio shows a part as one rule has it, and what is changed then is that rule's.
 */
export interface Rule {
  /** In `when`. */
  index: number;
  /** Where the rule itself is, from the part: inside the `$if`s that leave it out or in. */
  at: Path;
  /** What those ask, such as a choice of the tangram's. */
  asks: Ask[];
  if: unknown;
  set: Node;
}

const whenOf = (node: Node): unknown[] => (Array.isArray(node.when) ? node.when : []);

/** The rules that can be shown so; the rest, such as one a parameter gives, are left out. */
export const rulesOf = (node: Node): Rule[] =>
  whenOf(node).flatMap((entry, index) => {
    const at: Path = ["when", index];
    const asks: Ask[] = [];
    let rule = entry;
    while (isNode(rule) && "$if" in rule) {
      asks.push(askOf(rule));
      at.push("render");
      rule = rule.render;
    }
    return isNode(rule) && isNode(rule.set) && !isGiven(rule.set)
      ? [{ index, at, asks, if: rule.if, set: rule.set }]
      : [];
  });

const listOf = (value: unknown): unknown[] => (value === undefined ? [] : [value].flat());

/** When a rule applies, in a few words: "Narrower than 160 px". */
export function ruleText(conditions: unknown, name: (entity: string) => string): string {
  const said = listOf(conditions).map((one) =>
    summary(one, name).replace(/^Card (?=wider|narrower)/, ""),
  );
  const text = joined(said) || "No condition";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const isWidth = (value: unknown): value is { above?: number; below?: number } =>
  isNode(value) &&
  value.condition === "width" &&
  [value.above, value.below].every((one) => one === undefined || typeof one === "number");

/** Whether one condition holds wherever another does: narrower than 160 wherever narrower than 60. */
function follows(one: unknown, from: unknown): boolean {
  if (same(one, from)) return true;
  if (!isWidth(one) || !isWidth(from)) return false;
  return (
    (one.below === undefined || (from.below !== undefined && from.below <= one.below)) &&
    (one.above === undefined || (from.above !== undefined && from.above >= one.above))
  );
}

/** Whether a rule holds wherever another does. */
const holdsWith = (one: unknown, from: unknown): boolean =>
  !isGiven(one) && listOf(one).every((each) => listOf(from).some((other) => follows(each, other)));

/** Whether what one rule asks can be so while another is there: no other choice of the same input. */
const besides = (one: Rule, other: Rule): boolean =>
  one.asks.every((ask) =>
    other.asks.every(
      ({ $if, is }) =>
        !same($if, ask.$if) ||
        is === undefined ||
        ask.is === undefined ||
        [is].flat().some((choice) => [ask.is].flat().includes(choice)),
    ),
  );

/** The rules before this one that hold wherever it does: it changes what they leave. */
const under = (node: Node, index: number): Rule[] => {
  const rules = rulesOf(node);
  const own = rules.find((rule) => rule.index === index);
  return own
    ? rules.filter((rule) => rule.index < index && besides(rule, own) && holdsWith(rule.if, own.if))
    : [];
};

/** What a parameter or an item gives, as the value it has now, so that a rule can change it. */
function plain(node: Node, resolve: (value: unknown) => unknown): Node {
  const next: Node = {};
  for (const [key, value] of Object.entries(node)) {
    // What it is about stays: with a repeat, one for each.
    const about = key === "entity" || key === "area";
    const now = isGiven(value) && !about ? resolve(value) : value;
    if (now === undefined) continue;
    next[key] = BLOCK_KEYS.has(key) && isNode(now) && !isGiven(now) ? plain(now, resolve) : now;
  }
  return next;
}

/** The part as it is under a rule, before what the rule itself changes. */
const before = (node: Node, index: number, resolve: (value: unknown) => unknown): Node =>
  under(node, index).reduce((now, { set }) => overlay(now, set), plain(node, resolve));

const setOf = (node: Node, index: number): Node =>
  rulesOf(node).find((rule) => rule.index === index)?.set ?? {};

/** The part as a rule has it. */
export const viewOf = (node: Node, index: number, resolve: (value: unknown) => unknown): Node =>
  overlay(before(node, index, resolve), setOf(node, index));

/** The part with something else in a rule: other conditions, or other options. */
export function withRule(node: Node, index: number, change: { if?: unknown; set?: Node }): Node {
  const inside = (entry: Node): Node =>
    "$if" in entry ? { ...entry, render: inside(entry.render as Node) } : { ...entry, ...change };
  const when = whenOf(node).slice();
  when[index] = inside(when[index] as Node);
  return { ...node, when };
}

/**
 * Writes one option (a top-level key, or a whole block such as `style`) for a rule only. Set to what
 * the part has without the rule, or to nothing, the rule no longer changes it.
 */
export function setIn(
  node: Node,
  index: number,
  key: string,
  value: unknown,
  resolve: (value: unknown) => unknown,
): Node {
  const set = { ...setOf(node, index) };
  const base = before(node, index, resolve)[key];
  const block = BLOCK_KEYS.has(key) && isNode(value) && isNode(base);
  // In a block (`style`, `slider`...), only what differs, so the YAML says what the rule changes.
  const changed = block
    ? Object.fromEntries(Object.entries(value).filter(([k, v]) => !same(v, base[k])))
    : value;
  if (
    changed === undefined ||
    same(changed, base) ||
    (block && !Object.keys(changed as Node).length)
  )
    delete set[key];
  else set[key] = changed;
  return withRule(node, index, { set });
}

/**
 * A new rule, and where it went: last, as the last that holds wins, but before any that holds only
 * where it does, such as one for narrower cards still.
 */
export function addRule(node: Node, conditions: unknown): { node: Node; index: number } {
  const when = whenOf(node).slice();
  const narrower = rulesOf(node).find((rule) => holdsWith(conditions, rule.if));
  const index = narrower ? narrower.index : when.length;
  when.splice(index, 0, { if: conditions, set: {} });
  return { node: { ...node, when }, index };
}

export function dropRule(node: Node, index: number): Node {
  const when = whenOf(node).filter((_, at) => at !== index);
  const next: Node = { ...node, when };
  if (!when.length) delete next.when;
  return next;
}

/** The part to draw to see a rule: it holds, with those that hold wherever it does, and no other. */
export function drawnBy(node: Node, index: number): Node {
  const held = [...under(node, index), ...rulesOf(node).filter((rule) => rule.index === index)];
  return { ...node, when: held.map(({ set }) => ({ if: [], set })) };
}
