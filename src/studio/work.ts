import type { Node } from "../schema/check";
import { withChanged, written } from "../tangram/extend";
import type { RegistryEntry, Tangrams } from "../tangram/resolve";
import type { Draft } from "./draft";
import type { Selection } from "./editor-helpers";
import { leadsTo } from "./grow";
import type { Mocks } from "./mock";
import { parseText, patchText } from "./yaml-text";

// The tangrams open in the editor at once. Moving from one to another keeps what was done to each,
// its undo included, and they are saved together.

/** One open tangram, as it was left. */
export interface Work {
  /** The saved one it started from; without a definition for one that is not saved yet. */
  base: RegistryEntry | undefined;
  draft: Draft;
  past: Draft[];
  future: Draft[];
  selection: Selection;
  samples: Node;
  mocks: Mocks;
  variant: string | undefined;
  /** Of one in a file: as it is on disk, as it is now, and as it last said something. */
  baseText: string | undefined;
  text: string | undefined;
  goodText: string | undefined;
  textError: string | undefined;
}

export const isFresh = (work: Pick<Work, "base">): boolean =>
  work.base !== undefined && work.base.definition === undefined;

export const inFile = (work: Pick<Work, "base">): boolean =>
  work.base !== undefined && !["studio", "standard"].includes(work.base.origin ?? "");

/** Whether the Studio can save it; a standard one nobody has changed is stored from then on. */
export const canSave = ({ base }: Pick<Work, "base">): boolean =>
  base?.origin === "studio" || base?.origin === "standard" || base?.writable === true;

/** The text of the file saying what the draft says, if it can be made to. */
export function textOf(work: Pick<Work, "text" | "draft">, tangrams: Tangrams): string | undefined {
  const { text, draft } = work;
  if (text === undefined) return undefined;
  const said = parseText(text);
  return patchText(text, written(draft, tangrams, "value" in said ? said.value : undefined));
}

/** Whether there is anything to save. */
export const isChanged = (work: Work): boolean =>
  JSON.stringify(work.draft) !== JSON.stringify(work.base?.definition) ||
  work.textError !== undefined ||
  (work.baseText !== undefined && work.text !== work.baseText);

/** The registry with the changes to other open tangrams in it. */
export function withWork(
  tangrams: Tangrams,
  open: ReadonlyMap<string, Work>,
  except: string,
): Tangrams {
  let out = tangrams;
  for (const [id, work] of open)
    if (id !== except && !isFresh(work) && isChanged(work) && Object.hasOwn(tangrams, id))
      out = withChanged(out, id, { ...work.base!, definition: work.draft });
  return out;
}

/** In the order to save them: what is used, or extended, before what uses it. */
export function inOrder(ids: readonly string[], tangrams: Tangrams): string[] {
  const needs = (id: string, other: string): boolean =>
    id !== other &&
    (leadsTo(id, other, tangrams) ||
      (tangrams[id]?.definition as Node | undefined)?.extends === other);
  const out: string[] = [];
  const add = (id: string): void => {
    if (out.includes(id)) return;
    for (const other of ids) if (needs(id, other)) add(other);
    if (!out.includes(id)) out.push(id);
  };
  ids.forEach(add);
  return out;
}
