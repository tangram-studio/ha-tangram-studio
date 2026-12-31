import { describe, expect, it } from "vitest";
import { shapeSchema } from "../schema/components";
import { blob, dashes, drawable, isWide, kindOf, lineBox } from "./shape-model";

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
