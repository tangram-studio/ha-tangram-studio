import { describe, expect, it } from "vitest";
import { componentSchema, popupSchema } from "../schema/components";
import { isShown, nameOf, popupOf, requestOf, swipeCloses, withoutHash } from "./popup-model";

const hass = {
  states: { "light.a": { attributes: { friendly_name: "Lamp" } } },
} as never;

describe("pop-ups", () => {
  it("takes cards, but not another pop-up", () => {
    const button = { type: "button", name: "A" };
    expect(popupSchema.safeParse({ type: "popup", hash: "a", cards: [button] }).success).toBe(true);
    expect(
      popupSchema.safeParse({ type: "popup", cards: [{ type: "popup", cards: [] }] }).success,
    ).toBe(false);
    expect(popupSchema.safeParse({ type: "popup", hash: "#a", cards: [] }).success).toBe(false);
    const section = { type: "section", cards: [button, { type: "popup", hash: "b", cards: [] }] };
    expect(componentSchema.safeParse(section).success).toBe(true);
  });

  it("reads what an action asks for", () => {
    expect(requestOf({ action: "popup", popup: "#kitchen" })).toEqual({ popup: "kitchen" });
    expect(requestOf({ tangram: "room", params: { a: 1 }, slots: "x" })).toEqual({
      tangram: "room",
      params: { a: 1 },
    });
    expect(requestOf({ action: "popup" })).toBeUndefined();
    expect(requestOf("kitchen")).toBeUndefined();
  });

  it("shows a tangram's pop-up, section or card", () => {
    const button = { type: "button" as const, name: "A" };
    const popup = { type: "popup" as const, hash: "a", cards: [button] };
    expect(popupOf({ ok: true, config: popup })).toEqual({ ok: true, config: popup });
    expect(
      popupOf({ ok: true, config: { type: "section", cards: [button, popup] } as never }),
    ).toEqual({ ok: true, config: { type: "popup", cards: [button] } });
    expect(popupOf({ ok: true, config: button })).toEqual({
      ok: true,
      config: { type: "popup", cards: [button] },
    });
    expect(popupOf({ ok: true, config: { type: "icon", icon: "mdi:a" } })).toHaveProperty("error");
    expect(popupOf({ ok: false, errors: ["x", "y"] })).toEqual({ error: "x; y" });
  });

  it("knows its hash in the address", () => {
    expect(isShown("kitchen", "#kitchen")).toBe(true);
    expect(isShown("kitchen", "#kitchen2")).toBe(false);
    expect(isShown(undefined, "")).toBe(false);
    expect(isShown("", "#")).toBe(false);
    expect(withoutHash("http://h/a/b?x=1#kitchen")).toBe("http://h/a/b?x=1");
  });

  it("is named by its title, else its entity", () => {
    expect(nameOf({ type: "popup", title: { text: "Kitchen" }, cards: [] }, hass)).toBe("Kitchen");
    expect(nameOf({ type: "popup", entity: "light.a", cards: [] }, hass)).toBe("Lamp");
    expect(nameOf({ type: "popup", hash: "x", cards: [] }, hass)).toBe("Pop-up x");
  });

  it("closes on a long pull or a quick flick", () => {
    expect(swipeCloses(100, 1000)).toBe(true);
    expect(swipeCloses(40, 1000)).toBe(false);
    expect(swipeCloses(40, 50)).toBe(true);
    expect(swipeCloses(10, 5)).toBe(false);
  });
});
