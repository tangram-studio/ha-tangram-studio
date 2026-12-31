import { isNode, type Node } from "../schema/check";
import { navigate } from "./backend";
import type { Path } from "./draft";
import type { Mocks } from "./mock";
import { draftKey } from "./editor-helpers";

// Tangrams that are not saved yet. One has a page and an id like any other, but only here: in this
// browser's tab, until it is saved and given its name.

export interface Fresh {
  definition: Node;
  /** What the preview shows it with. */
  samples: Node;
  /** The states made up for its preview. */
  mocks?: Mocks;
  /** Whether there is anything of the user's in it to lose. */
  touched: boolean;
  /** What is selected when it opens. */
  at?: Path;
  /** The saved one it was made around: undoing that goes back to it. */
  from?: string;
  /** Said when it opens. */
  message?: string;
}

const here = new Map<string, Fresh>();
const PREFIX = draftKey("");

/** One that is not saved yet, also after the page was loaded again. */
export function freshOf(id: string): Fresh | undefined {
  const known = here.get(id);
  if (known) return known;
  try {
    const kept = JSON.parse(sessionStorage.getItem(draftKey(id)) ?? "null") as Node | null;
    if (!kept?.fresh || !isNode(kept.draft)) return undefined;
    const samples = isNode(kept.samples) ? kept.samples : {};
    const mocks = isNode(kept.mocks) ? (kept.mocks as Mocks) : {};
    const from = typeof kept.from === "string" ? { from: kept.from } : {};
    return { definition: kept.draft, samples, mocks, touched: true, ...from };
  } catch {
    return undefined;
  }
}

export function keepFresh(id: string, fresh: Fresh): void {
  here.set(id, fresh);
  if (!fresh.touched) return;
  try {
    const { definition: draft, samples, mocks, from } = fresh;
    const kept = { fresh: true, draft, samples, mocks, from };
    sessionStorage.setItem(draftKey(id), JSON.stringify(kept));
  } catch {
    // Kept for as long as the page is open, then.
  }
}

export function dropFresh(id: string): void {
  here.delete(id);
  sessionStorage.removeItem(draftKey(id));
}

/** Those with something in them to lose. */
export function freshIds(): string[] {
  const kept = Object.keys(sessionStorage)
    .filter((key) => key.startsWith(PREFIX))
    .map((key) => key.slice(PREFIX.length));
  return [...new Set([...here.keys(), ...kept])].filter((id) => freshOf(id)?.touched).sort();
}

/** The saved ones with changes that are not saved, in this browser's tab. */
export const changedIds = (saved: Readonly<Record<string, unknown>>): string[] =>
  Object.keys(sessionStorage)
    .filter((key) => key.startsWith(PREFIX))
    .map((key) => key.slice(PREFIX.length))
    .filter((id) => Object.hasOwn(saved, id));

/** An id no tangram has, saved or not. */
export function freshId(taken: readonly string[]): string {
  const used = new Set([...taken, ...here.keys(), ...freshIds()]);
  let id = "untitled";
  for (let i = 2; used.has(id); i++) id = `untitled_${i}`;
  return id;
}

/** Opens the editor on a tangram that is not saved yet. */
export function openFresh(taken: readonly string[], fresh: Fresh): string {
  // Starts nobody touched are not kept.
  for (const [id, { touched }] of here) if (!touched) here.delete(id);
  const id = freshId(taken);
  keepFresh(id, { ...fresh, definition: { ...fresh.definition, tangram: id } });
  navigate(`/tangram-studio/${id}`);
  return id;
}
