import { expect, test } from "vitest";
import { alike, fullestOf, inGroups } from "./found";

const row = (below: number) => ({
  type: "stack",
  direction: "horizontal",
  parts: [{ type: "button", when: [{ if: { condition: "width", below }, set: {} }] }],
});
const belowOf = (made: ReturnType<typeof row>) => made.parts[0]!.when[0]!.if.below;

test("a shorter row changes at the width of the card at which the fullest does", () => {
  const groups = inGroups([1, 2, 3, 4, 5], 3);
  expect(fullestOf(groups)).toBe(3);
  const own = (card: number, size: number) => (card - 8 * (size - 1)) / size;
  const short = belowOf(alike(row(160), 2, 3));
  for (const card of [300, 495, 497, 700]) expect(own(card, 2) < short).toBe(own(card, 3) < 160);
});

test("the fullest row, and what is no row, stay as they are", () => {
  const full = row(160);
  expect(alike(full, 3, 3)).toBe(full);
  const button = { type: "button", when: full.parts[0]!.when };
  expect(alike(button, 2, 3)).toBe(button);
});
