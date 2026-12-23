import { describe, expect, it } from "vitest";
import { componentSchema, navBarSchema } from "../schema/components";
import { currentOf, ordered, orderedRow } from "./nav-bar-model";

const at = (pathname: string, hash = "") => ({ pathname, hash });

describe("nav_bar", () => {
  it("holds badges, and stands in a section", () => {
    const bar = { type: "nav_bar", badges: [{ icon: "mdi:home" }], sort: "last_changed" };
    expect(navBarSchema.safeParse(bar).success).toBe(true);
    expect(navBarSchema.safeParse({ ...bar, sort: "random" }).success).toBe(false);
    expect(componentSchema.safeParse({ type: "section", cards: [bar] }).success).toBe(true);
    // Not inside a pop-up.
    expect(componentSchema.safeParse({ type: "popup", cards: [bar] }).success).toBe(false);
  });

  it("marks the badge that goes where the page is", () => {
    const go = (navigation_path: string) => ({ action: "navigate", navigation_path });
    expect(currentOf(go("/home/living"), at("/home/living"))).toBe("page");
    expect(currentOf(go("/home/living/"), at("/home/living"))).toBe("page");
    expect(currentOf(go("/home/living?edit=1"), at("/home/living"))).toBe("page");
    expect(currentOf(go("/home/kitchen"), at("/home/living"))).toBeUndefined();
    expect(currentOf(go("#kitchen"), at("/home/living", "#kitchen"))).toBe("true");
    expect(currentOf(go("#kitchen"), at("/home/living"))).toBeUndefined();
    expect(currentOf(go("/home/living#tv"), at("/home/living", "#tv"))).toBe("true");
    expect(currentOf(go("/home/living#tv"), at("/home/living"))).toBeUndefined();
    expect(currentOf({ action: "popup", popup: "kitchen" }, at("/a", "#kitchen"))).toBe("true");
    expect(currentOf({ action: "toggle" }, at("/a"))).toBeUndefined();
    expect(currentOf(undefined, at("/a"))).toBeUndefined();
  });

  it("orders a row of badges, its spacers in their places", () => {
    const hass = {
      states: {
        "sensor.a": { last_changed: "2026-11-29T10:00:00Z" },
        "sensor.b": { last_changed: "2026-11-29T11:00:00Z" },
      },
    } as never;
    const a = { type: "badge", entity: "sensor.a" } as const;
    const b = { type: "badge", entity: "sensor.b" } as const;
    const spacer = { type: "spacer" } as const;
    expect(orderedRow([a, spacer, b], "last_changed", hass)).toEqual([b, spacer, a]);
    expect(orderedRow([a, spacer, b], undefined, hass)).toEqual([a, spacer, b]);
  });

  it("puts the badges whose entity changed last first", () => {
    const hass = {
      states: {
        "binary_sensor.a": { last_changed: "2026-11-29T10:00:00Z" },
        "binary_sensor.b": { last_changed: "2026-11-29T11:00:00Z" },
      },
    } as never;
    const badges = [
      { name: "none" },
      { entity: "binary_sensor.a" },
      { entity: "binary_sensor.b" },
      { name: "none 2" },
    ];
    const names = (list: { entity?: string; name?: string }[]) =>
      list.map((b) => b.entity ?? b.name);
    expect(names(ordered(badges, "last_changed", hass))).toEqual([
      "binary_sensor.b",
      "binary_sensor.a",
      "none",
      "none 2",
    ]);
    expect(ordered(badges, undefined, hass)).toBe(badges);
  });
});
