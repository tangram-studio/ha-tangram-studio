import { describe, expect, it } from "vitest";
import { splitFeatures } from "./features-model";
import { buttonSchema } from "../schema/components";

const f = (type: string) => ({ type });

describe("splitFeatures", () => {
  it("puts every feature below by default", () => {
    expect(splitFeatures([f("a"), f("b")], undefined)).toEqual({
      inline: [],
      below: [f("a"), f("b")],
      columns: 1,
    });
  });
  it("inline, puts the first beside the text and the rest below in up to two columns", () => {
    expect(splitFeatures([f("a")], "inline")).toEqual({ inline: [f("a")], below: [], columns: 0 });
    expect(splitFeatures([f("a"), f("b")], "inline").columns).toBe(1);
    expect(splitFeatures([f("a"), f("b"), f("c"), f("d")], "inline")).toEqual({
      inline: [f("a")],
      below: [f("b"), f("c"), f("d")],
      columns: 2,
    });
  });
});

describe("button features", () => {
  const button = { type: "button", entity: "light.a" };
  it("passes Home Assistant's own feature options through", () => {
    const features = [{ type: "light-brightness" }, { type: "fan-preset-modes", style: "icons" }];
    const parsed = buttonSchema.parse({ ...button, features, features_position: "inline" });
    expect(parsed.features).toEqual(features);
  });
  it("needs an entity and a type", () => {
    expect(buttonSchema.safeParse({ type: "button", features: [f("toggle")] }).success).toBe(false);
    expect(buttonSchema.safeParse({ ...button, features: [{ style: "x" }] }).success).toBe(false);
    expect(buttonSchema.safeParse({ ...button, features: [] }).success).toBe(false);
  });
});
