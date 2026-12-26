import { describe, expect, it } from "vitest";
import { sizeLine, sizeOf, widthWords } from "./size";

describe("a card's size in its section", () => {
  it("says a width as a part of the section", () => {
    expect([3, 4, 6, 8, 9, 12, 5].map(widthWords)).toEqual([
      "Quarter",
      "Third",
      "Half",
      "Two thirds",
      "Three quarters",
      "Full",
      "5 of 12",
    ]);
  });
  const offered = (name: string, raw: unknown) =>
    sizeLine(name, raw).options.map(({ value }) => value);

  it("offers a width that is none of the known ones once it is set", () => {
    expect(offered("columns", undefined)).toEqual(["3", "4", "6", "8", "9", "full"]);
    expect(offered("columns", 5)).toEqual(["3", "4", "5", "6", "8", "9", "full"]);
  });

  it("is left out when it is what a card takes anyway", () => {
    expect(sizeLine("columns", 12).value).toBeUndefined();
    expect(sizeLine("rows", "auto").value).toBeUndefined();
    expect(offered("columns", 12)).not.toContain("12");
  });

  it("has numbers in the card and text in the line", () => {
    expect(sizeLine("columns", 6).value).toBe("6");
    expect(sizeLine("columns", "full").value).toBe("full");
    expect(["6", "full", undefined].map(sizeOf)).toEqual([6, "full", undefined]);
  });
});
