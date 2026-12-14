import { expect, test } from "vitest";
import { outdated } from "./registry-client";

test("a page on an older frontend offers a reload once for the integration's version", () => {
  expect(outdated("0.2.3", "0.2.2", null)).toBe(true);
  // Reloaded for it and still older (a cached file): it takes the snapshot rather than loop.
  expect(outdated("0.2.3", "0.2.2", "0.2.3")).toBe(false);
  // Reloaded for an earlier update: this one is another.
  expect(outdated("0.2.4", "0.2.2", "0.2.3")).toBe(true);
  expect(outdated("0.2.2", "0.2.2", null)).toBe(false);
  // An integration that sends no version.
  expect(outdated(undefined, "0.2.2", null)).toBe(false);
});
