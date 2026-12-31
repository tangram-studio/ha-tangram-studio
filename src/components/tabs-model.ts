// What a tabs card decides without drawing: which tab shows, and how it is named in the address
// and in the browser's storage.

import { readHash } from "./address";

/** What a tab is called by `default`, the address and the browser: its `id`, or else its name. */
export const tabKey = (tab: { id?: string | undefined; name: string }): string =>
  tab.id ?? tab.name;

/** A tab's name as it stands in the address: `Living room` is `#living-room`. */
export const slugOf = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_]+/gu, "-")
    .replace(/^-+|-+$/g, "");

/**
 * The tab to show: the one picked, while it shows; else the `default`, while it shows; else the
 * first that shows. -1 when none shows.
 */
export function shownTab(
  names: readonly string[],
  shows: readonly boolean[],
  picked: string | undefined,
  fallback: string | undefined,
): number {
  for (const wanted of [picked, fallback]) {
    if (wanted === undefined) continue;
    const at = names.indexOf(wanted);
    if (at >= 0 && shows[at]) return at;
  }
  return shows.indexOf(true);
}

/** The tab the address names (`#living-room`), if it names one of them. */
export function tabInHash(names: readonly string[], hash: string): string | undefined {
  const slug = readHash(hash);
  if (!slug) return undefined;
  return names.find((name) => slugOf(name) === slug);
}

/** The next tab that shows, `step` (1 or -1) at a time, round from the end; `at` if none other. */
export function nextShown(shows: readonly boolean[], at: number, step: number): number {
  const count = shows.length;
  for (let i = 1; i < count; i++) {
    const next = (((at + step * i) % count) + count) % count;
    if (shows[next]) return next;
  }
  return at;
}

/** Where a browser keeps the tab last picked: one place per page and set of tabs. */
export const storageKey = (path: string, names: readonly string[]): string =>
  `tangram-tabs:${path}:${names.join("|")}`;

/** A swipe is a quick sideways move, more across than down; 1 to the next tab, -1 to the last. */
export function swipeOf(dx: number, dy: number): number {
  if (Math.abs(dx) < 50 || Math.abs(dx) < 1.5 * Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

/** What the Studio says to show: the names of the tabs a selected part is in. */
export const SHOW_TABS = "tangram-show-tabs";

/** The names of the tabs on the way to a part, outermost first: `tabs`, then the index of one. */
export function tabsOnPath(root: unknown, path: readonly (string | number)[]): string[] {
  const names: string[] = [];
  let at: unknown = root;
  path.forEach((key, index) => {
    at = at !== null && typeof at === "object" ? (at as Record<string, unknown>)[key] : undefined;
    const name =
      path[index - 1] === "tabs" && at !== null && typeof at === "object"
        ? tabKey(at as { id?: string; name: string })
        : undefined;
    if (typeof name === "string") names.push(name);
  });
  return names;
}
