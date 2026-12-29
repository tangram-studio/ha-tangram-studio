import { expect, test } from "vitest";
import type { Tangrams } from "../tangram/resolve";
import { pictured, shelved } from "./library";

const entry = (definition: object) => ({ file: "x.yaml", definition });
const tangrams: Tangrams = {
  light: entry({ extends: "std_light" }),
  weather: entry({ extends: "std_weather" }),
  new_one: entry({ extends: "std_new_one" }),
  // One's own under a standard one's name is one's own.
  climate: entry({ render: { type: "button" } }),
  mine: entry({ extends: "light" }),
};

test("one's own stand apart, and the library is by what each is for", () => {
  const all = Object.keys(tangrams).map((id) => ({ id }));
  expect(shelved(all, tangrams)).toEqual({
    yours: [{ id: "climate" }, { id: "mine" }],
    library: [
      { title: "Lights and switches", of: [{ id: "light" }] },
      { title: "Weather and readings", of: [{ id: "weather" }] },
      { title: "Other", of: [{ id: "new_one" }] },
    ],
  });
});

const variants = { One: { params: { of: 1 } }, Four: { params: { of: 4 } } };

test("a tile shows the variant named as the thumbnail, or else the first", () => {
  expect(pictured({ variants, thumbnail: "Four" })).toEqual({
    variant: variants.Four,
    named: true,
  });
  expect(pictured({ variants })).toEqual({ variant: variants.One, named: false });
  expect(pictured({ variants, thumbnail: "Gone" })).toEqual({
    variant: variants.One,
    named: false,
  });
  expect(pictured({ thumbnail: "Four" })).toEqual({ variant: undefined, named: false });
});
