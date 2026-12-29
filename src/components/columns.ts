/** How many stand side by side in this much room, each at least so wide: at most so many. */
export const thatFit = (most: number, room: number, least: number, gap: number): number =>
  Math.max(1, Math.min(most, Math.floor((room + gap) / (least + gap))));

/** How many of the twelve columns a card takes that says nothing, among so many side by side. */
export const usualColumns = (type: unknown, sideBySide = 1): number =>
  type === "heading" ? 12 : Math.floor(12 / sideBySide);
