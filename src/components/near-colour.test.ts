import { describe, expect, it } from "vitest";
import { isLight, legibleOn, rgbOf, stepped, tooClose } from "./near-colour";

describe("near colours", () => {
  it("reads computed colours", () => {
    expect(rgbOf("rgb(75, 177, 254)")).toEqual([75, 177, 254]);
    expect(rgbOf("rgba(75, 177, 254, 0.3)")).toEqual([75, 177, 254]);
    expect(rgbOf("#fafafa")).toEqual([250, 250, 250]);
    expect(rgbOf("#111")).toEqual([17, 17, 17]);
    expect(rgbOf("color(srgb 1 0 0.5 / 0.3)")).toEqual([255, 0, 128]);
    expect(rgbOf("rgba(0, 0, 0, 0)")).toBeUndefined();
    expect(rgbOf("none")).toBeUndefined();
  });

  it("steps only colours within 15 of each other", () => {
    expect(tooClose([75, 177, 254], [75, 177, 254])).toBe(true);
    expect(tooClose([75, 177, 254], [80, 182, 249])).toBe(true);
    expect(tooClose([75, 177, 254], [80, 183, 249])).toBe(false);
  });

  it("steps lighter on a light page and darker on a dark one, as Bubble Card", () => {
    expect(isLight([33, 33, 33])).toBe(false);
    expect(isLight([225, 225, 225])).toBe(true);
    expect(stepped([75, 177, 254], false)).toBe("rgb(81, 191, 255)");
    expect(stepped([5, 107, 184], true)).toBe("rgb(5, 98, 169)");
  });

  it("turns the text dark from the brightness it is given", () => {
    expect(legibleOn("red")).toContain("- 255 * 0.46)");
    expect(legibleOn("red", undefined, "0.55")).toContain("- 255 * 0.55)");
  });
});
