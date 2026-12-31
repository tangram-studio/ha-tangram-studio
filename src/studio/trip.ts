import type { Path } from "./draft";

// The way from a card on the Themes page to its tangram, and back to the page as it was left.

/** What the Themes page had open. */
export interface Left {
  dark: boolean | undefined;
  over: string | undefined;
  onTop: string[];
  chosen: string | undefined;
  /** The piece that was picked: in which card, and which of the pieces of its name. */
  piece: { at: number; names: string[]; nth: number };
}
interface Trip {
  /** What it was left for: the theme's name. */
  from: string;
  left: Left;
  /** The part that the editor of this tangram begins with; once. */
  begin: { tangram: string; part: Path } | undefined;
}

let trip: Trip | undefined;

export function setOut(from: string, left: Left, tangram: string, part: Path): void {
  trip = { from, left, begin: { tangram, part } };
}
/** The part to begin with in the editor of a tangram, once. */
export function beginning(tangram: string): Path | undefined {
  if (trip?.begin?.tangram !== tangram) return undefined;
  const { part } = trip.begin;
  trip.begin = undefined;
  return part;
}
/** The theme that the way back leads to, while there is one. */
export const cameFrom = (): string | undefined => trip?.from;
/** Ends it: what the page had open, for the page itself. */
export function comeBack(): Left | undefined {
  const left = trip?.left;
  trip = undefined;
  return left;
}
