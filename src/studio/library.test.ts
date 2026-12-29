import { expect, test } from "vitest";
import type { Tangrams } from "../tangram/resolve";
import {
  addToYours,
  heldIn,
  nameToUse,
  pictured,
  shelved,
  usesOf,
  yoursIn,
  yoursOf,
} from "./library";
import type { Hass } from "../ha/types";
import { complete } from "../tangram/extend";
import { rootsOf } from "./usage";

const shipped = (tangram: string, render: object) => ({
  file: "",
  origin: "shipped" as const,
  definition: { tangram, render },
});
const own = (origin: "file" | "studio", definition: { tangram: string }) => ({
  file: "x.yaml",
  origin,
  definition,
});
const button = { type: "button" };
const sent: Tangrams = {
  std_light: shipped("std_light", button),
  std_climate: shipped("std_climate", button),
  std_weather: shipped("std_weather", button),
  std_new_one: shipped("std_new_one", button),
  std_room: shipped("std_room", {
    type: "section",
    cards: [{ type: "tangram", tangram: "std_light" }],
  }),
};
const on = (...names: string[]) =>
  rootsOf([
    {
      title: "Home",
      url: "/home",
      config: {
        views: [{ cards: names.map((tangram) => ({ type: "custom:tangram-card", tangram })) }],
      },
    },
  ]);

test("nothing is yours at first, and what is only inside the library's is not", () => {
  const tangrams = complete(sent);
  expect([...yoursIn(tangrams, [])]).toEqual([]);
  expect([...yoursIn(tangrams, on("room"))]).toEqual(["room"]);
  expect([...yoursIn(tangrams, undefined)]).toEqual([]);
});

test("yours are those made, added, changed, on a dashboard or in one of yours", () => {
  const tangrams = complete({
    ...sent,
    light: own("studio", { tangram: "light", extends: "std_light" } as never),
    // Under a name of the library's, but its own.
    climate: own("file", { tangram: "climate", render: button } as never),
    mine: own("studio", { tangram: "mine", extends: "new_one" } as never),
  });
  const mine = yoursIn(tangrams, on("weather", "std_room", "gone"));
  expect([...mine].sort()).toEqual(["climate", "light", "mine", "new_one", "weather"]);
  expect(yoursOf("std_light", tangrams, mine)).toBe("light");
  expect(yoursOf("std_climate", tangrams, mine)).toBeUndefined();
  expect(yoursOf("std_room", tangrams, mine)).toBeUndefined();
});

test("a dashboard names the library's by plain name, but where that is something else", () => {
  const tangrams = complete({
    ...sent,
    climate: own("file", { tangram: "climate", render: button } as never),
    light: own("studio", { tangram: "light", extends: "std_light" } as never),
  });
  expect(["std_weather", "std_climate", "std_light"].map((id) => nameToUse(id, tangrams))).toEqual([
    "weather",
    "std_climate",
    "std_light",
  ]);
});

test("one is added under its plain name, or the next that is free", async () => {
  const saved: unknown[] = [];
  const sendMessagePromise = ({ definition }: { definition: unknown }) => {
    saved.push(definition);
    return Promise.resolve({ revision: "1" });
  };
  const hass = { connection: { sendMessagePromise } } as unknown as Hass;
  const tangrams = complete({
    ...sent,
    light: own("studio", { tangram: "light", extends: "std_light" } as never),
  });
  expect(await addToYours(hass, "std_weather", tangrams)).toBe("weather");
  expect(await addToYours(hass, "std_light", tangrams)).toBe("light_2");
  expect(saved).toEqual([
    { tangram: "weather", extends: "std_weather" },
    { tangram: "light_2", extends: "std_light" },
  ]);
});

test("a use inside the library's own is none, until that is yours", () => {
  const tangrams = complete(sent);
  expect(usesOf("light", on("light"), tangrams).map(({ where }) => where)).toEqual([
    "Home › view 1",
  ]);
  expect(usesOf("light", on("room"), tangrams).map(({ where }) => where)).toEqual(["Tangram room"]);
  expect(heldIn("light", tangrams)).toEqual(["room"]);
});

test("yours stand apart, and the library is by what each is for", () => {
  const all = ["climate", "std_climate", "std_light", "std_new_one", "weather"].map((id) => ({
    id,
  }));
  expect(shelved(all, new Set(["climate"]))).toEqual({
    yours: [{ id: "climate" }],
    library: [
      { title: "Lights and switches", of: [{ id: "std_light" }] },
      { title: "Climate and water", of: [{ id: "std_climate" }] },
      { title: "Weather and readings", of: [{ id: "weather" }] },
      { title: "Other", of: [{ id: "std_new_one" }] },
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
