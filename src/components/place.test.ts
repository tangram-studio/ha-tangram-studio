import { describe, expect, it } from "vitest";
import { placeOf, placeStyle, standing, written } from "./place";

describe("the place of a part", () => {
  it("is the middle, or a word, or that with its offset and size", () => {
    expect(placeOf(undefined)).toEqual({ at: "center" });
    expect(placeOf("top_right")).toEqual({ at: "top_right" });
    expect(placeOf({ x: 4 })).toEqual({ at: "center", x: 4 });
    expect(placeOf("band")).toEqual({ at: "center" });
  });
  it("goes inwards from the edge it is pinned to, as part of the height it asks for", () => {
    expect(placeStyle({ at: "top_right", x: 8, y: 4 })).toEqual({
      justifySelf: "end",
      alignSelf: "start",
      marginInlineEnd: "8px",
      marginTop: "4px",
      maxWidth: "calc(100% - 8px)",
    });
  });
  it("goes right and down from the middle, and takes no room for it", () => {
    expect(placeStyle({ x: 10, y: -6 })).toEqual({
      justifySelf: "center",
      alignSelf: "center",
      insetInlineStart: "10px",
      top: "-6px",
    });
  });
  it("gives a part with no width of its own all there is", () => {
    expect(standing({ type: "button" }).width).toBe("100%");
    expect(standing({ type: "button", place: { width: 80 } }).width).toBe("80px");
    expect(standing({ type: "stack", parts: [{ type: "icon" }] }).width).toBeUndefined();
    expect(standing({ type: "stack", parts: [{ type: "slider" }] }).width).toBe("100%");
  });
  it("has a shape fill the size it gives, and keep its proportions with one side", () => {
    const shape = (place: unknown) => standing({ type: "shape", place });
    expect(shape("top")).not.toHaveProperty("--tgs-shape-width");
    expect(shape({ width: "100%" })).toMatchObject({ width: "100%", "--tgs-shape-width": "100%" });
    expect(shape({ width: "100%" })).not.toHaveProperty("--tgs-shape-height");
    expect(shape({ height: 40 })).toMatchObject({
      "--tgs-shape-free": "auto",
      "--tgs-shape-height": "100%",
    });
    // A line's ends change over with the sides, but not over a picture.
    expect(shape("top")).toHaveProperty("--tgs-shape-turns");
    expect(standing({ type: "shape" }, false)).not.toHaveProperty("--tgs-shape-turns");
  });
  it("takes a share of the canvas", () => {
    expect(placeStyle({ at: "bottom_left", x: "10%", y: "5%", width: "50%", height: 40 })).toEqual({
      justifySelf: "start",
      alignSelf: "end",
      insetInlineStart: "10%",
      bottom: "5%",
      width: "50%",
      height: "40px",
      maxWidth: "calc(100% - 10%)",
    });
  });
  it("asks for no room of its own by a height that is a share of the canvas", () => {
    expect(placeStyle({ height: "100%" })).toMatchObject({ height: "0", minHeight: "100%" });
  });
  it("is written by the names CSS has", () => {
    expect(written({ insetInlineStart: "4px", "--tgs-shape-turns": "-1" })).toEqual({
      "inset-inline-start": "4px",
      "--tgs-shape-turns": "-1",
    });
  });
  it("stays on the side of a picture it names, right to left too", () => {
    expect(placeStyle({ at: "left", x: 8 }, false)).toMatchObject({
      justifySelf: "left",
      marginLeft: "8px",
    });
  });
});
