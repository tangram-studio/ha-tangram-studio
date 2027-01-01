import { expect, it } from "vitest";
import { resolveInstance } from "../tangram/resolve";
import { GALLERY, GALLERY_STATES, galleryTangrams } from "./theme-gallery";
import { entitiesIn } from "./mock";

it("moves only what is on: a fan that was turned off stands still", () => {
  const always = GALLERY.filter(({ part }) => "animation" in part || "icon_animation" in part);
  expect(always.map(({ title }) => title)).toEqual([]);
});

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
