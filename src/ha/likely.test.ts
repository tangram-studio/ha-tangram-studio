import { expect, it } from "vitest";
import { likely } from "./likely";
import type { HassEntity } from "./types";

const entity = (state: string, attributes = {}) => ({ state, attributes }) as HassEntity;

it("puts a light that shows most first, and moves nothing else", () => {
  expect(
    likely({
      "sun.sun": entity("up"),
      "light.off": entity("off"),
      "switch.a": entity("on"),
      "light.full": entity("on", { brightness: 255 }),
      "light.part": entity("on", { brightness: 180 }),
    }),
  ).toEqual(["sun.sun", "light.part", "switch.a", "light.full", "light.off"]);
});
