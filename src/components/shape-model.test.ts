import { describe, expect, it } from "vitest";
import { shapeSchema } from "../schema/components";
import { blob, dashes, drawable, isWide, kindOf, lineBox, strokeOf } from "./shape-model";

describe("a shape", () => {
  it("is a circle unless it says so, and has a path when it is one", () => {
    expect(kindOf({})).toBe("circle");
    const wrong = (more: object) =>
      shapeSchema.safeParse({ type: "shape", ...more }).error?.issues.map(({ path }) => path[0]);
    const path = "M0 0H1";
    expect(wrong({ shape: "path", path })).toBeUndefined();
    expect(wrong({ shape: "ring", path })).toBeUndefined();
    expect(wrong({ path })).toEqual(["shape"]);
    expect(wrong({ shape: "path" })).toEqual(["path"]);
    for (const not of ['<path d="M0 0"/>', "0 0 L1 1", "M", "url(a)"])
      expect(wrong({ shape: "path", path: not }), not).toEqual(["path"]);
  });

  it("is as wide as there is room for as a line alone, unless it says a size or is turned", () => {
    expect(isWide({ shape: "line" })).toBe(true);
    expect(isWide({ shape: "line", size: 40 })).toBe(false);
    expect(isWide({ shape: "line", rotate: 90 })).toBe(false);
    expect(isWide({ shape: "ring" })).toBe(false);
  });

  it("draws the same blob for the same number, another for each, all in their box", () => {
    expect(blob(3)).toBe(blob(3));
    const drawn = Array.from({ length: 30 }, (_, at) => blob(at + 1));
    expect(new Set(drawn).size).toBe(30);
    for (const path of drawn)
      for (const at of path.match(/-?\d+(\.\d+)?/g)!.map(Number)) {
        expect(at).toBeGreaterThan(-5);
        expect(at).toBeLessThan(105);
      }
  });

  // Somebody's drawing stands on it: from 1.0 another outline gets another number.
  it("draws the blobs that it always drew", () => {
    expect([1, 2, 7].map(blob)).toMatchInlineSnapshot(`
      [
        "M95.88 50C96.12 62.01 88.43 81.06 79.44 86.92C70.46 92.78 53.7 88.04 41.97 85.17C30.25 82.3 14.91 79.01 9.09 69.7C3.28 60.39 1.62 38.5 7.09 29.34C12.57 20.18 30.13 17.14 41.95 14.73C53.77 12.33 69.02 9.01 78 14.88C86.99 20.76 95.64 37.99 95.88 50Z",
        "M98.24 50C97.98 61.27 85.68 76.44 76.18 82.83C66.68 89.21 53.07 90.2 41.25 88.32C29.43 86.44 9.28 80.57 5.26 71.55C1.23 62.52 11.35 45.26 17.09 34.15C22.84 23.05 29.6 8.09 39.71 4.92C49.82 1.76 68.01 7.67 77.77 15.18C87.52 22.69 98.51 38.73 98.24 50Z",
        "M94.24 50C95.14 61.58 89.16 82.12 80.41 88.14C71.67 94.15 53.15 89.41 41.76 86.1C30.37 82.79 18.14 77.89 12.05 68.28C5.96 58.67 0.33 37.72 5.23 28.44C10.13 19.15 29.83 14.2 41.46 12.57C53.08 10.94 66.2 12.42 74.99 18.66C83.79 24.9 93.33 38.42 94.24 50Z",
      ]
    `);
  });

  it("draws a dash as short as the line is thick as a round dot", () => {
    expect(strokeOf(undefined, 4)).toEqual({ strokeLinecap: "round" });
    expect(strokeOf(6, 4)).toEqual({ strokeLinecap: "butt", strokeDasharray: "6" });
    expect(strokeOf(5, 5)).toEqual({ strokeLinecap: "round", strokeDasharray: "0 10" });
  });

  it("goes round in whole dashes", () => {
    expect(dashes(undefined, 100)).toBeUndefined();
    expect(dashes(6)).toBe(6);
    expect(dashes(6, 100)).toBe(6.25);
    expect(dashes(500, 100)).toBe(50);
  });

  it("takes the room of a line as it is turned, which goes the way it is turned", () => {
    const ends = (rotate?: number) => Object.values(lineBox(48, 4, rotate).line).join(" ");
    expect(lineBox(48, 4)).toMatchObject({ width: 48, height: 4 });
    expect(lineBox(48, 4, 90)).toMatchObject({ width: 4, height: 48 });
    expect(lineBox(48, 4, 45)).toMatchObject({ width: 35.11, height: 35.11 });
    expect(lineBox(2, 4)).toMatchObject({ width: 4, height: 4 });
    expect(ends()).toBe("0% 50% 100% 50%");
    expect(ends(180)).toBe("100% 50% 0% 50%");
    expect(ends(90)).toBe("50% 0% 50% 100%");
    expect(ends(-90)).toBe("50% 100% 50% 0%");
    expect(ends(-45)).toBe("0% 100% 100% 0%");
  });

  it("gives a stroke with one side a box to stand in", () => {
    expect(drawable({ x: 1, y: 2, width: 3, height: 4 })).toEqual({
      x: 1,
      y: 2,
      width: 3,
      height: 4,
    });
    expect(drawable({ x: 12, y: 2, width: 0, height: 20 })).toEqual({
      x: 2,
      y: 2,
      width: 20,
      height: 20,
    });
    expect(drawable({ x: 5, y: 5, width: 0, height: 0 })).toMatchObject({ width: 1, height: 1 });
  });
});
