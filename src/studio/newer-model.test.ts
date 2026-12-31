import { expect, it } from "vitest";
import { wholeSnapshot, type Snapshot } from "../tangram/registry-client";
import { newerOf } from "./newer-model";

const button = (tangram: string, icon: string) => ({
  tangram,
  level: "card",
  render: { type: "button", icon },
});
const entry = (definition: object, origin = "shipped") => ({
  file: "x",
  origin,
  definition,
});
const sent = {
  errors: [],
  tangrams: {
    std_light: entry(button("std_light", "old")),
    std_fan: entry(button("std_fan", "old")),
    fan: entry({ tangram: "fan", extends: "std_fan", render: { name: "Mine" } }, "studio"),
  },
  themes: {
    soft: entry({ theme: "soft", name: "Soft", values: { "tint-color": "red" } }),
    glow: entry({ theme: "glow", name: "Glow", add_on: true, values: { "tint-color": "red" } }),
  },
  theme: "soft",
  newer: {
    tangrams: {
      std_light: { definition: button("std_light", "new"), changed: ["A new icon"] },
      std_fan: { definition: button("std_fan", "new"), changed: ["One", "Two"] },
    },
    themes: {
      glow: { definition: { theme: "glow", add_on: true, values: {} }, changed: ["Less"] },
    },
  },
} as unknown as Snapshot;

const drawn = (snapshot: Snapshot, id: string) =>
  (snapshot.tangrams[id]!.definition as { render: object }).render;

it("shows each with only that one new, as somebody's cards have it", () => {
  const snapshot = wholeSnapshot(sent);
  const [fan, light, glow, ...rest] = newerOf(snapshot, []);
  expect(rest).toEqual([]);
  expect(fan).toMatchObject({ label: "fan", changed: ["One", "Two"], shown: { tangram: "fan" } });
  // Their own changes stay over the new one.
  expect(drawn(snapshot, "fan")).toMatchObject({ icon: "old", name: "Mine" });
  expect(drawn(fan!.after, "fan")).toMatchObject({ icon: "new", name: "Mine" });
  expect(drawn(fan!.after, "light")).toMatchObject({ icon: "old" });
  expect(light!.shown).toEqual({ tangram: "light" });
  expect(drawn(light!.after, "light")).toMatchObject({ icon: "new" });
  expect(glow).toMatchObject({
    kind: "themes",
    label: "Glow",
    shown: { themes: ["soft", "glow"] },
  });
  expect(glow!.after.themes!.glow!.definition).toMatchObject({ values: {} });
});

it("has none where nothing was kept", () => {
  expect(newerOf(wholeSnapshot({ ...sent, newer: {} }), undefined)).toEqual([]);
});
