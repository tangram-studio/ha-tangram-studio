import { describe, expect, it } from "vitest";
import { styleSchema } from "../schema/components";
import { fromPairs, pairRows, sidesOf, withSide } from "./small-model";

describe("a value for each of some keys", () => {
  it("comes back as it was, the first of two with the same key staying", () => {
    const map = { on: "none", off: "grayscale(1)" };
    expect(fromPairs(pairRows(map))).toEqual(map);
    expect(
      fromPairs([
        { key: "a", value: 1 },
        { key: "a", value: 2 },
      ]),
    ).toEqual({ a: 1 });
    expect(fromPairs([])).toBeUndefined();
  });
});

describe("the four sides", () => {
  it("are read as CSS reads them", () => {
    expect(sidesOf(8)).toEqual([8, 8, 8, 8]);
    expect(sidesOf("4 8")).toEqual([4, 8, 4, 8]);
    expect(sidesOf("1px 2px 3px")).toEqual([1, 2, 3, 2]);
    expect(sidesOf("1 2 3 4")).toEqual([1, 2, 3, 4]);
    expect(sidesOf(undefined)).toEqual([undefined, undefined, undefined, undefined]);
  });
  it("change one at a time, into something a style takes", () => {
    expect(withSide(8, 1, 12)).toBe("8 12 8 8");
    expect(withSide(undefined, 3, 4)).toBe("0 0 0 4");
    expect(withSide("1 2 3 4", 0, null)).toBe("0 2 3 4");
    expect(styleSchema.safeParse({ padding: withSide("4 8", 2, 2.5) }).success).toBe(true);
  });
});
