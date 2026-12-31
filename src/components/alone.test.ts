import { expect, test } from "vitest";
import { aloneIn } from "./columns";

const cards = (...types: string[]) => types.map((type) => ({ type })) as never;

test("the only card under a heading takes the row", () => {
  const group = cards("heading", "button", "heading", "button", "button", "heading", "slider");
  expect([...aloneIn(group, 2)]).toEqual([1, 6]);
  expect([...aloneIn(cards("button"), 2)]).toEqual([]);
  expect([...aloneIn(group, 1)]).toEqual([]);
});
