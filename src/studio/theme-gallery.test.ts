import { expect, it } from "vitest";
import { resolveInstance } from "../tangram/resolve";
import { GALLERY, GALLERY_STATES, galleryTangrams } from "./theme-gallery";
import { entitiesIn } from "./mock";

it("draws every sample, each on made-up states only", () => {
  const { tangrams, instances } = galleryTangrams({});
  instances.forEach((instance, index) => {
    const result = resolveInstance(instance, tangrams);
    if (!result.ok) console.log(GALLERY[index]!.title, result.errors);
    expect(result.ok ? [] : result.errors, GALLERY[index]!.title).toEqual([]);
    for (const entity of entitiesIn(GALLERY[index]!.part)) {
      expect(Object.keys(GALLERY_STATES), entity).toContain(entity);
    }
  });
});
