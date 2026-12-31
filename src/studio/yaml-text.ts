import { Document, isAlias, isCollection, isMap, isScalar, isSeq, parseDocument } from "yaml";
import { isNode, type Node } from "../schema/check";
import { same } from "../schema/same";

export { same };

// Changes the text of a tangram file so that it says something else, keeping what it can of the
// rest. Read as Home Assistant reads it: YAML 1.1, where `on` and `yes` are true, but for a state's
// (statesAsText).

const OPTIONS = { version: "1.1", merge: true, uniqueKeys: true } as const;
const PRINT = { lineWidth: 0 } as const;

type Path = (string | number)[];

// Where `on` and `off` are what a state or a variant is called: as NAMES_A_STATE in registry.py.
const NAMES_A_STATE = new Set(["state", "state_not", "exclude_state", "variant_order"]);

/**
 * Makes `on`, `off`, `yes` and `no` text where they can only be meant as text, as the integration
 * does (`_states_as_text`): what the Studio reads is then what the file says once it is saved.
 */
function statesAsText(document: Document): void {
  const seen = new Set<unknown>();
  const real = (node: unknown) => (isAlias(node) ? node.resolve(document) : node);
  const quote = (given: unknown): void => {
    const node = real(given);
    if (isSeq(node)) node.items.forEach(quote);
    else if (
      isScalar(node) &&
      node.type === "PLAIN" &&
      !node.tag &&
      typeof node.value === "boolean" &&
      node.source &&
      !/^(true|false)$/i.test(node.source)
    )
      node.value = node.source;
  };
  const visit = (given: unknown): void => {
    const node = real(given);
    // PyYAML, which Home Assistant reads with, takes `y` and `n` for text everywhere.
    if (isScalar(node) && /^[yn]$/i.test(node.source ?? "")) quote(node);
    if (!isCollection(node) || seen.has(node)) return;
    seen.add(node);
    if (isSeq(node)) node.items.forEach(visit);
    if (!isMap(node)) return;
    const name = (key: unknown) => (isScalar(key) ? key.value : undefined);
    const beside = node.items.some(({ key }) => name(key) === "attribute");
    for (const { key, value } of node.items) {
      quote(key);
      if (!beside && NAMES_A_STATE.has(name(key) as string)) quote(value);
      visit(value);
    }
  };
  visit(document.contents);
}

function documentOf(text: string) {
  const document = parseDocument(text, OPTIONS);
  if (!document.errors.length) statesAsText(document);
  return document;
}

/** What the text says, or why it says nothing. */
export function parseText(text: string): { value: Node } | { error: string } {
  try {
    const document = documentOf(text);
    const [error] = document.errors;
    if (error) return { error: error.message };
    const value: unknown = document.toJS();
    return isNode(value) ? { value } : { error: "The file must hold a mapping." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

interface Edit {
  path: Path;
  kind: "set" | "remove" | "insert";
  value?: unknown;
}

function edits(from: unknown, to: unknown, path: Path, out: Edit[]): void {
  if (same(from, to)) return;
  if (isNode(from) && isNode(to)) {
    for (const key of Object.keys(from)) {
      if (!Object.hasOwn(to, key)) out.push({ path: [...path, key], kind: "remove" });
    }
    for (const [key, value] of Object.entries(to)) {
      if (Object.hasOwn(from, key)) edits(from[key], value, [...path, key], out);
      else out.push({ path: [...path, key], kind: "set", value });
    }
    return;
  }
  if (Array.isArray(from) && Array.isArray(to)) {
    let start = 0;
    while (start < from.length && start < to.length && same(from[start], to[start])) start++;
    let end = 0;
    const most = Math.min(from.length, to.length) - start;
    while (end < most && same(from.at(-1 - end), to.at(-1 - end))) end++;
    const left = from.length - start - end;
    const right = to.length - start - end;
    const both = Math.min(left, right);
    for (let i = 0; i < both; i++) edits(from[start + i], to[start + i], [...path, start + i], out);
    for (let i = left - 1; i >= both; i--) out.push({ path: [...path, start + i], kind: "remove" });
    for (let i = both; i < right; i++) {
      out.push({ path: [...path, start + i], kind: "insert", value: to[start + i] });
    }
    return;
  }
  out.push({ path, kind: "set", value: to });
}

/** The names of the variants in their order, which is that of the pictures of them. */
const variantsOf = (value: Node): string[] =>
  isNode(value.variants) ? Object.keys(value.variants) : [];

/** Whether two files say the same, their variants in the same order too. */
const alike = (a: Node, b: Node): boolean => same(a, b) && same(variantsOf(a), variantsOf(b));

/** One line of YAML for a value that fits in one. */
function inline(value: unknown): string | undefined {
  if (typeof value === "string" && value.includes("\n")) return undefined;
  if (typeof value === "object" && value !== null) return undefined;
  return new Document(value, OPTIONS).toString({ ...PRINT, directives: false }).trim();
}

/**
 * The text changed to say `to`, or undefined if that can't be done without rewriting it all.
 * A changed value is replaced in place, with every other character left alone; added and removed
 * parts need the file to be laid out again, where each line that says the same stays as it was.
 */
export function patchText(text: string, to: Node): string | undefined {
  const parsed = parseText(text);
  if ("error" in parsed) return undefined;
  if (alike(parsed.value, to)) return text;
  const changes: Edit[] = [];
  edits(parsed.value, to, [], changes);
  for (const attempt of [inPlace, linesKept, laidOut]) {
    const result = attempt(text, changes, variantsOf(to));
    if (result === undefined) continue;
    const check = parseText(result);
    if ("value" in check && alike(check.value, to)) return result;
  }
  return undefined;
}

function inPlace(text: string, changes: Edit[]): string | undefined {
  const document = documentOf(text);
  const spans: [number, number, string][] = [];
  for (const { path, kind, value } of changes) {
    const node = document.getIn(path, true);
    const line = inline(value);
    if (kind !== "set" || line === undefined || !isScalar(node) || !node.range) return undefined;
    if (node.anchor || node.type === "BLOCK_LITERAL" || node.type === "BLOCK_FOLDED") {
      return undefined;
    }
    const [start, end] = node.range;
    if (text.slice(start, end).includes("\n") || start === end) return undefined;
    // Plain text may hold what ends a value inside { }.
    const plain = typeof value === "string" && line === value;
    spans.push([start, end, plain && /[,[\]{}]/.test(line) ? JSON.stringify(line) : line]);
  }
  return spans
    .sort((a, b) => b[0] - a[0])
    .reduce(
      (result, [start, end, line]) => result.slice(0, start) + line + result.slice(end),
      text,
    );
}

function laidOut(text: string, changes: Edit[], variants: string[]): string | undefined {
  const document = documentOf(text);
  for (const { path, kind, value } of changes) {
    if (kind === "remove") {
      document.deleteIn(path);
      continue;
    }
    const parent = path.length === 1 ? document.contents : document.getIn(path.slice(0, -1), true);
    // Anything else, such as what an anchor stands for, belongs to other places too.
    if (!isCollection(parent)) return undefined;
    const node = document.createNode(value);
    if (kind === "insert") {
      if (!isSeq(parent)) return undefined;
      parent.items.splice(Number(path.at(-1)), 0, node);
    } else {
      const old = parent.get(path.at(-1), true);
      if (isScalar(old) && isScalar(node) && old.comment) node.comment = old.comment;
      if (isMap(parent) && !parent.has(path.at(-1)))
        parent.add(document.createPair(path.at(-1), value));
      else parent.set(path.at(-1), node);
    }
  }
  const named = document.get("variants", true);
  if (isMap(named)) {
    const place = ({ key }: { key: unknown }) =>
      variants.indexOf(String(isScalar(key) ? key.value : key));
    named.items.sort((a, b) => place(a) - place(b));
  }
  // `- a` under its key, or one step further in: as the file does it already.
  const indentSeq = !/^( *)[^\s#-][^\n]*:[^\S\n]*\n\1- /m.test(text);
  const printed = document.toString({ ...PRINT, indentSeq, directives: false });
  return text.includes("\r\n") ? printed.replaceAll("\n", "\r\n") : printed;
}

const spaceless = (line: string): string => /^\s*/.exec(line)![0] + line.replace(/\s+/g, "");

/** Laid out again, with the lines that only have other spaces as they were: `[a]` is not `[ a ]`. */
function linesKept(text: string, changes: Edit[], variants: string[]): string | undefined {
  const before = new Map(text.split("\n").map((line) => [spaceless(line), line]));
  return laidOut(text, changes, variants)
    ?.split("\n")
    .map((line) => before.get(spaceless(line)) ?? line)
    .join("\n");
}

export interface Line {
  kind: "same" | "added" | "removed";
  text: string;
}

/** The lines of both texts, with what is common to them once; only the changes and their surroundings. */
export function diffLines(from: string, to: string, around = 2): (Line | "gap")[] {
  const a = from.split("\n");
  const b = to.split("\n");
  // Longest common subsequence; a tangram file is short.
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i]![j] =
        a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  const lines: Line[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      lines.push({ kind: "same", text: a[i]! });
      i++;
      j++;
    } else if (i < a.length && (j >= b.length || table[i + 1]![j]! >= table[i]![j + 1]!)) {
      lines.push({ kind: "removed", text: a[i++]! });
    } else lines.push({ kind: "added", text: b[j++]! });
  }
  const near = (index: number) =>
    lines.slice(Math.max(0, index - around), index + around + 1).some((l) => l.kind !== "same");
  const shown: (Line | "gap")[] = [];
  lines.forEach((line, index) => {
    if (near(index)) shown.push(line);
    else if (shown.length && shown.at(-1) !== "gap") shown.push("gap");
  });
  if (shown.at(-1) === "gap") shown.pop();
  return shown;
}
