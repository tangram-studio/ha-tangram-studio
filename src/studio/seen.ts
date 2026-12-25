import { isNode, type Node } from "../schema/check";
import type { Mocks } from "./mock";

// What the preview of a saved tangram was last shown with, in this browser: the values of its inputs
// and the states made up for it. They are no part of the tangram, so they are not saved with it.

export interface Seen {
  samples: Node;
  mocks: Mocks;
}
const KEY = "tangram-studio-seen";
const MOST = 200;

function all(): Record<string, Seen> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as unknown;
    return isNode(kept) ? (kept as Record<string, Seen>) : {};
  } catch {
    return {};
  }
}

export function seenOf(id: string): Seen | undefined {
  const kept = all();
  const seen: unknown = Object.hasOwn(kept, id) ? kept[id] : undefined;
  return isNode(seen) && isNode(seen.samples) && isNode(seen.mocks)
    ? (seen as unknown as Seen)
    : undefined;
}

export function keepSeen(id: string, { samples, mocks }: Seen): void {
  const rest = { ...all() };
  delete rest[id];
  const given = Object.fromEntries(
    Object.entries(samples).filter(([, value]) => value !== undefined),
  );
  const empty = !Object.keys(given).length && !Object.keys(mocks).length;
  // The latest last, so that the oldest go first.
  const entries = [
    ...Object.entries(rest),
    ...(empty ? [] : [[id, { samples: given, mocks }] as const]),
  ];
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries.slice(-MOST))));
  } catch {
    // Then it opens as one that was never shown.
  }
}
