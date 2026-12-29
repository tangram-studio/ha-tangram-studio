import { expect, test } from "vitest";
import { thatFit } from "./columns";

test("fewer cards stand side by side where each would be too narrow", () => {
  expect(thatFit(2, 370, 150, 8)).toBe(2);
  expect(thatFit(2, 300, 150, 8)).toBe(1);
  expect(thatFit(4, 308, 150, 8)).toBe(2);
  expect(thatFit(4, 2000, 150, 8)).toBe(4);
  expect(thatFit(3, 40, 150, 8)).toBe(1);
});
