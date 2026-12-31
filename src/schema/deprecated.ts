import type { ComponentType } from "./components";

// From 1.0, an option on its way out keeps working until the next major version (docs/prd.md, section 13): its
// value moves to the option that replaced it, and the card editor and the browser's console say what
// to write instead. Each entry names the component, the old option and the new one; an option inside
// a block is written with a dot, such as `stepper.show_value`.

export interface Rename {
  type: ComponentType;
  from: string;
  to: string;
}

type Node = Record<string, unknown>;
const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isTemplate = (value: unknown): boolean =>
  isNode(value) && typeof value.template === "string" && Object.keys(value).length === 1;

/** Options renamed since the last major version. Before 1.0 nothing is kept, so it is empty. */
export const RENAMED: readonly Rename[] = [];

let table: readonly Rename[] = RENAMED;
let heard: string[] | undefined;
const told = new Set<string>();

/** Tests try the path with a table of their own; `undefined` puts the real one back. */
export function useTable(renames?: readonly Rename[]): void {
  table = renames ?? RENAMED;
  told.clear();
}

export function warn(message: string): void {
  if (heard) heard.push(message);
  if (told.has(message)) return;
  told.add(message);
  console.warn(`Tangram Studio: ${message}`);
}

/** `stepper.show_value` is `["stepper", "show_value"]`; `icon` is `[undefined, "icon"]`. */
function split(name: string): [string | undefined, string] {
  const dot = name.indexOf(".");
  return dot < 0 ? [undefined, name] : [name.slice(0, dot), name.slice(dot + 1)];
}

/** One rename in one set of options, which may be a `when` entry's `set`. */
function move(options: Node, type: string, { from, to }: Rename, where: string): Node {
  const [fromBlock, fromKey] = split(from);
  const [toBlock, toKey] = split(to);
  const source = fromBlock === undefined ? options : options[fromBlock];
  if (!isNode(source) || isTemplate(source) || !(fromKey in source)) return options;
  const result: Node = { ...options };
  const old = fromBlock === undefined ? result : (result[fromBlock] = { ...source });
  const value = old[fromKey];
  delete old[fromKey];
  const at = where ? `${where}.` : "";
  let into = result;
  if (toBlock !== undefined) {
    const block = result[toBlock];
    if (isTemplate(block) || (block !== undefined && !isNode(block))) {
      warn(
        `${type}: ${at}${from} was replaced by ${to}, and ${toBlock} is set; ${from} is ignored`,
      );
      return result;
    }
    into = block === old ? old : (result[toBlock] = { ...(block as Node | undefined) });
  }
  if (toKey in into) {
    warn(`${type}: ${at}${from} was replaced by ${to}, which is also set; ${from} is ignored`);
  } else {
    into[toKey] = value;
    warn(`${type}: ${at}${from} was replaced by ${to}; write ${to} instead`);
  }
  return result;
}

/**
 * The options of one component with every old name moved to its new one. Its children are each
 * upgraded on their own, as they are checked; a `when` entry's `set` is upgraded with its component.
 */
export function upgrade(config: Node): Node {
  const type = String(config.type);
  const renames = table.filter((rename) => rename.type === type);
  if (!renames.length) return config;
  let result = config;
  for (const rename of renames) result = move(result, type, rename, "");
  if (Array.isArray(result.when)) {
    const when = result.when.map((entry: unknown, index) => {
      if (!isNode(entry) || !isNode(entry.set)) return entry;
      let set = entry.set;
      for (const rename of renames) set = move(set, type, rename, `when.${index}.set`);
      return set === entry.set ? entry : { ...entry, set };
    });
    result = { ...result, when };
  }
  return result;
}

/** What `run` upgraded, as the card editor shows it. */
export function deprecations(run: () => void): string[] {
  const outer = heard;
  heard = [];
  try {
    run();
    return [...new Set(heard)];
  } finally {
    heard = outer;
  }
}
