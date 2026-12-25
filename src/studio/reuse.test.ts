import { describe, expect, it } from "vitest";
import type { Tangrams } from "../tangram/resolve";
import { reuseAdvice } from "./reuse";

const dashboard = (cards: unknown[]) => [
  { title: "Home", url: "/home", config: { views: [{ title: "System", cards }] } },
];
const card = (n: string, more = {}) => ({
  type: "custom:tangram-button",
  entity: `switch.${n}`,
  name: n,
  tint: true,
  ...more,
});

describe("reuse advice", () => {
  it("joins cards that differ only in their entity and name", () => {
    const cards = [card("a"), card("b", { grid_options: { columns: 6 } }), card("c")];
    const [advice, ...rest] = reuseAdvice(dashboard(cards), {});
    expect(rest).toEqual([]);
    expect(advice).toEqual({
      message: "3 button cards differ only in entity and name.",
      places: ["Home › System"],
      joined: {
        definition: {
          params: {
            entity: { type: "entity", domain: "switch", required: true },
            name: { type: "string" },
          },
          render: {
            type: "button",
            entity: { $param: "entity" },
            name: { $param: "name" },
            tint: true,
          },
        },
        samples: { entity: "switch.a", name: "a" },
      },
    });
  });

  it("says nothing of cards that differ in more, are few, are bare, or use a tangram", () => {
    const quiet = (cards: unknown[]) => expect(reuseAdvice(dashboard(cards), {})).toEqual([]);
    quiet([card("a"), card("b"), card("c", { tint: false })]);
    quiet([card("a"), card("b")]);
    quiet(["a", "b", "c"].map((n) => ({ type: "custom:tangram-button", entity: `light.${n}` })));
    quiet(
      ["a", "b", "c"].map((n) => ({
        type: "custom:tangram-card",
        tangram: "light",
        params: { entity: `light.${n}`, tint: true },
      })),
    );
  });

  it("joins tangrams that differ only in an icon, not shipped or extending ones", () => {
    const tangram = (icon: string, more = {}) => ({
      definition: { tangram: "t", render: { type: "button", icon, tint: true }, ...more },
    });
    const tangrams = {
      switch: tangram("mdi:toggle-switch"),
      socket: tangram("mdi:power-socket"),
      more: tangram("mdi:c", { extends: "switch" }),
      std_a: { ...tangram("mdi:a"), origin: "shipped" },
    } as unknown as Tangrams;
    const advice = reuseAdvice([], tangrams);
    expect(advice).toHaveLength(1);
    expect(advice[0]!.message).toBe("switch and socket differ only in icon.");
    expect(advice[0]!.joined.definition.params).toEqual({ icon: { type: "icon" } });
  });
});
