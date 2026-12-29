/** How many of the twelve columns a card takes that says nothing, among so many side by side. */
export const usualColumns = (type: unknown, sideBySide = 1): number =>
  type === "heading" ? 12 : Math.floor(12 / sideBySide);
