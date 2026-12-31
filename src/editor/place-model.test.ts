import { describe, expect, it } from "vitest";
import { boxAt, isPlain, placeAt, sizeFrom, sizeName, withPlace } from "./place-model";

const canvas = { left: 100, top: 50, width: 300, height: 120 };
const box = (left: number, top: number, width = 40, height = 40) => ({
  left: 100 + left,
  top: 50 + top,
  width,
  height,
});

describe("where a part stands", () => {
  it("is pinned to the side it is dragged near, by steps of 4 px", () => {
    expect(placeAt(canvas, box(13, 9))).toEqual({ at: "top_left", x: 12, y: 8 });
    expect(placeAt(canvas, box(250, 78))).toEqual({ at: "bottom_right", x: 12 });
    expect(placeAt(canvas, box(3, 41))).toEqual({ at: "left" });
  });
  it("goes right to the middle when near it, and else stands off it", () => {
    expect(placeAt(canvas, box(134, 37))).toEqual({ at: "center" });
    expect(placeAt(canvas, box(150, 5))).toEqual({ at: "top", x: 20 });
  });
  it("counts from the other side right to left, and leaves one as wide as the canvas", () => {
    expect(placeAt(canvas, box(10, 0), { rtl: true })).toEqual({ at: "top_right", x: 12 });
    expect(placeAt(canvas, box(-20, 68, 300))).toEqual({ at: "bottom", y: 12 });
  });
  it("is in percent where the part's offsets are", () => {
    const place = placeAt(canvas, box(30, 5), { percent: { x: true, y: false } });
    expect(place).toEqual({ at: "top_left", x: "10%" });
  });
  it("draws the part where it will stand", () => {
    for (const rtl of [false, true])
      for (const at of [box(12, 8), box(248, 72), box(150, 0), box(130, 40)])
        expect(boxAt(canvas, at, placeAt(canvas, at, { rtl }), rtl)).toEqual(at);
    expect(boxAt(canvas, box(0, 0), { at: "right", x: "10%" }).left).toBe(330);
  });
  it("is a word where that says it all, and left out in the middle", () => {
    expect(withPlace({ type: "icon" }, { at: "top" })).toEqual({ type: "icon", place: "top" });
    expect(withPlace({ type: "icon", place: "top" }, { x: 8 }).place).toEqual({ at: "top", x: 8 });
    expect(withPlace({ type: "icon", place: { at: "top", x: 8 } }, { at: "center", x: 0 })).toEqual(
      {
        type: "icon",
      },
    );
    expect(withPlace({ place: { at: "top" } }, { at: "center", width: "50%" }).place).toEqual({
      width: "50%",
    });
  });
  it("reads px and percent, and waits for the rest of a number", () => {
    expect(sizeFrom("x", "-8 px")).toEqual({ value: -8 });
    expect(sizeFrom("width", "50 %")).toEqual({ value: "50%" });
    expect(sizeFrom("x", "")).toEqual({});
    expect(sizeFrom("x", "-")).toBeUndefined();
    expect(sizeFrom("width", "-4")).toBeUndefined();
  });
  it("says what an offset is from, and which places have no form", () => {
    expect(sizeName("x", "bottom_right")).toBe("From the right");
    expect(sizeName("y", "left")).toBe("Down");
    expect([undefined, "top", { x: 1 }].every(isPlain)).toBe(true);
    expect([{ template: "T" }, { $param: "spot" }].some(isPlain)).toBe(false);
  });
});
