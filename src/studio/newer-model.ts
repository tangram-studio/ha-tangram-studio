import type { Snapshot } from "../tangram/registry-client";
import { plainName, withChanged } from "../tangram/extend";
import { globalThemes, isAddOn, themeLabel } from "../tangram/themes";
import { yoursIn, yoursOf } from "./library";
import type { Root } from "./usage";

// After an update, what somebody uses of the library stays as it was until they take the new one
// (custom_components/tangram_studio/kept.py). These are those, each as it is and as it would be.

export interface Newer {
  kind: "tangrams" | "themes";
  /** The library's own name for it, which is what is taken. */
  id: string;
  label: string;
  /** What changed, a sentence each, the oldest first. */
  changed: string[];
  /** Everything with only this one new. */
  after: Snapshot;
  /** What to draw to see it: a tangram, or themes over each other. */
  shown: { tangram: string } | { themes: string[] };
}

export function newerOf(snapshot: Snapshot, roots: readonly Root[] | undefined): Newer[] {
  const { newer, tangrams, themes = {} } = snapshot;
  const cards = Object.entries(newer?.tangrams ?? {}).flatMap(([id, one]): Newer[] => {
    const entry = tangrams[id];
    if (!entry) return [];
    return [
      {
        kind: "tangrams",
        id,
        label: plainName(id),
        changed: one.changed,
        after: {
          ...snapshot,
          tangrams: withChanged(tangrams, id, { ...entry, definition: one.definition }),
        },
        // With what somebody changed in theirs, as their cards have it.
        shown: { tangram: yoursOf(id, tangrams, yoursIn(tangrams, roots)) ?? plainName(id) },
      },
    ];
  });
  const looks = Object.entries(newer?.themes ?? {}).flatMap(([id, one]): Newer[] => {
    const entry = themes[id];
    if (!entry) return [];
    return [
      {
        kind: "themes",
        id,
        label: themeLabel(themes, id),
        changed: one.changed,
        after: {
          ...snapshot,
          themes: { ...themes, [id]: { ...entry, definition: one.definition } },
        },
        shown: { themes: isAddOn(entry) ? [globalThemes(snapshot).look, id] : [id] },
      },
    ];
  });
  const byLabel = (a: Newer, b: Newer): number => a.label.localeCompare(b.label);
  return [...cards.sort(byLabel), ...looks.sort(byLabel)];
}
