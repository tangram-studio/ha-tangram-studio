/** How many stand side by side in this much room, each at least so wide: at most so many. */
export const thatFit = (most: number, room: number, least: number, gap: number): number =>
  Math.max(1, Math.min(most, Math.floor((room + gap) / (least + gap))));

/** How many of the twelve columns a card takes that says nothing, among so many side by side. */
export const usualColumns = (type: unknown, sideBySide = 1): number =>
  type === "heading" ? 12 : Math.floor(12 / sideBySide);

type Placed = { type: unknown; grid_options?: { columns?: unknown } | undefined };

/**
 * How many of the twelve columns a card takes: what it says, or else its share where so many stand
 * side by side. All of them by default, as Home Assistant's cards, and for a heading.
 */
export function columnsOf(card: Placed, sideBySide = 1): number {
  const columns = card.grid_options?.columns;
  return typeof columns === "number" ? Math.min(12, columns) : usualColumns(card.type, sideBySide);
}

/** The cards that are the only one under a heading: they take the row, or half of it stays empty. */
export function aloneIn(cards: readonly Placed[], sideBySide = 1): Set<number> {
  const across = (card: Placed | undefined) => !card || columnsOf(card, sideBySide) === 12;
  return new Set(
    cards.flatMap((card, at) =>
      cards[at - 1]?.type === "heading" && !across(card) && across(cards[at + 1]) ? [at] : [],
    ),
  );
}
