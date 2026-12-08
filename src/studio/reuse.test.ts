import { describe, expect, it } from "vitest";
import type { Tangrams } from "../tangram/resolve";
import { reuseAdvice } from "./reuse";

const dashboard = (cards: unknown[]) => [
  { title: "Home", url: "/home", config: { views: [{ title: "System", cards }] } },
];
const LIST_STYLE = { padding: 16, border_radius: 12 };

describe("reuse advice", () => {
  it("finds one style pasted into several cards", () => {
    const lists = [1, 2, 3].map((n) => ({
      type: "custom:tangram-list",
      title: { text: `List ${n}` },
      rows: [{ entity: `sensor.s${n}` }],
      style: LIST_STYLE,
    }));
    const advice = reuseAdvice(dashboard(lists), {});
    expect(advice.find((a) => a.kind === "look")?.message).toMatch(/same style .* on 3 /);
    expect(advice[0]!.places).toEqual(["Home › System"]);
  });

  it("finds a colour repeated on sub-buttons", () => {
    const card = (n: number) => ({
      type: "custom:tangram-button",
      entity: `switch.s${n}`,
      sub_buttons: [{ entity: `sensor.s${n}`, color: "var(--primary-text-color)" }],
    });
    const advice = reuseAdvice(dashboard([card(1), card(2), card(3)]), {});
    expect(advice.some((a) => a.kind === "look" && /same color/.test(a.message))).toBe(true);
  });

  it("finds cards that differ only in their entity and name", () => {
    const cards = ["a", "b", "c"].map((n) => ({
      type: "custom:tangram-button",
      entity: `switch.${n}`,
      name: n,
      tint: true,
      tap_action: { action: "toggle" },
    }));
    const advice = reuseAdvice(dashboard(cards), {});
    expect(advice.find((a) => a.kind === "cards")?.message).toMatch(
      /3 tangram-button cards differ only in their entity, name/,
    );
  });

  it("leaves tangram uses alone: their parameters are meant to differ", () => {
    const uses = [1, 2, 3].map((n) => ({
      type: "custom:tangram-card",
      tangram: "light",
      params: { light: `light.l${n}`, style: LIST_STYLE },
    }));
    expect(reuseAdvice(dashboard(uses), {})).toEqual([]);
  });

  it("says nothing of what is used twice only", () => {
    const cards = ["a", "b"].map((n) => ({ type: "custom:tangram-button", entity: `switch.${n}` }));
    expect(reuseAdvice(dashboard(cards), {})).toEqual([]);
  });

  it("finds tangrams that differ in one value, not shipped ones", () => {
    const tangram = (icon: string) => ({
      definition: { tangram: "t", level: "card", render: { type: "button", icon, tint: true } },
    });
    const tangrams = {
      switch: tangram("mdi:toggle-switch"),
      socket: tangram("mdi:power-socket"),
      std_a: { ...tangram("mdi:a"), origin: "shipped" },
      std_b: { ...tangram("mdi:b"), origin: "shipped" },
    } as unknown as Tangrams;
    const advice = reuseAdvice([], tangrams);
    expect(advice).toHaveLength(1);
    expect(advice[0]!.message).toBe(
      "switch and socket differ only in icon: make them one tangram, with that as a parameter.",
    );
  });
});
