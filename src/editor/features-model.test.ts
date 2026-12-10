import { describe, expect, it } from "vitest";
import { featureTag, notForHaFeatures } from "./features-model";

describe("card features in Home Assistant's editor", () => {
  it("names the element a feature is drawn by as Home Assistant does", () => {
    expect(featureTag("light-brightness")).toBe("hui-light-brightness-card-feature");
    expect(featureTag("custom:my-feature")).toBe("my-feature");
  });

  it("takes a list of features, or none, for an entity", () => {
    expect(notForHaFeatures(undefined, "light.lamp")).toBeUndefined();
    expect(notForHaFeatures([{ type: "toggle" }], "light.lamp")).toBeUndefined();
  });

  it("says why it cannot", () => {
    expect(notForHaFeatures({ type: "toggle" }, "light.lamp")).toBe("not a list");
    expect(notForHaFeatures({ $param: "features" }, "light.lamp")).toBe("not a list");
    expect(notForHaFeatures([{ $param: "one" }], "light.lamp")).toBe("a parameter gives a value");
    expect(notForHaFeatures([{ mode: "x" }], "light.lamp")).toBe("a feature has no type");
    expect(notForHaFeatures([], undefined)).toBe("it needs the part's entity or area");
  });
});
