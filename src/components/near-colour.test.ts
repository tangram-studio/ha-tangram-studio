import { describe, expect, it } from "vitest";
import { isLight, legibleOn, readableOn, rgbOf, stepped, tooClose, stepOf } from "./near-colour";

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
    expect([stepOf(false), stepOf(true)]).toEqual([1.08, 0.92]);
  });

  it("steps from a theme's colour, not from what that was when it was read", () => {
    expect(stepped("var(--a)", 0.92)).toBe(
      "rgb(from var(--a) min(255, r * 0.92) min(255, g * 0.92) min(255, b * 0.92))",
    );
  });

  it("turns the text dark from the brightness it is given", () => {
    expect(legibleOn("red")).toContain("- 255 * 0.46)");
    expect(legibleOn("red", undefined, "0.55")).toContain("- 255 * 0.55)");
  });

  it("keeps the text's own colour in what it is worked out from", () => {
    const text = readableOn("red", "var(--mine)");
    expect(text).toMatch(/^rgb\(from color-mix\(in srgb, .* 99%, var\(--mine\)\) r g b/);
    expect(text).toContain("rgb(from red ");
  });
});
