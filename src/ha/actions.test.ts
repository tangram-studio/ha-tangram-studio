import { describe, expect, it } from "vitest";
import { aimed, asking, runs } from "./actions";
import type { Hass } from "./types";

describe("run", () => {
  const run = (entity: string) => runs({ action: "run" }, entity);
  it("runs what can be run, and never stops a script", () => {
    expect(run("script.a")).toEqual({
      action: "perform-action",
      perform_action: "script.turn_on",
      target: { entity_id: "script.a" },
    });
    expect(run("scene.a")).toMatchObject({ perform_action: "scene.turn_on" });
    expect(run("automation.a")).toMatchObject({ perform_action: "automation.trigger" });
    expect(run("input_button.a")).toMatchObject({ perform_action: "input_button.press" });
  });
  it("does nothing to anything else, and goes by its own entity first", () => {
    expect(run("lock.a")).toBeUndefined();
    expect(runs({ action: "run" }, undefined)).toBeUndefined();
    expect(runs({ action: "run", entity: "button.b", confirmation: true }, "lock.a")).toEqual({
      action: "perform-action",
      perform_action: "button.press",
      target: { entity_id: "button.b" },
      confirmation: true,
    });
  });
});

describe("an action on what fits a filter", () => {
  const state = (entity_id: string, state: string) => ({ entity_id, state, attributes: {} });
  const all = [
    state("light.a", "on"),
    state("light.b", "off"),
    state("light.c", "on"),
    state("light.d", "unavailable"),
    state("cover.e", "open"),
    state("media_player.f", "playing"),
  ];
  const hass = {
    states: Object.fromEntries(all.map((one) => [one.entity_id, one])),
    services: { light: { turn_off: {} }, media_player: { turn_off: {} }, cover: { toggle: {} } },
  } as unknown as Hass;
  const on = (perform_action: string, filter: object) =>
    aimed(hass, { action: "perform-action", perform_action, target: { filter } })?.target;

  it("is one on those that fit now, less those left out, away or off already", () => {
    expect(on("light.turn_off", { domain: "light" })).toEqual({
      entity_id: ["light.a", "light.c"],
    });
    expect(on("light.turn_off", { domain: "light", exclude: "light.a" })).toEqual({
      entity_id: ["light.c"],
    });
    expect(on("light.turn_on", { domain: "light" })).toEqual({
      entity_id: ["light.a", "light.b", "light.c"],
    });
  });
  it("leaves out what the service is not there for, such as a cover to turn off", () => {
    expect(on("homeassistant.turn_off", { state: ["on", "open", "playing"] })).toEqual({
      entity_id: ["light.a", "light.c", "media_player.f"],
    });
  });
  it("is none when nothing fits, and any other action is as it was", () => {
    expect(on("light.turn_off", { domain: "light", state: "blue" })).toBeUndefined();
    const plain = { action: "toggle" };
    expect(aimed(hass, plain)).toBe(plain);
  });
});

describe("the question of an action", () => {
  const names = ["Lamp", "Fan", "Radio", "Plug", "Hall", "Porch", "Shed", "Attic"];
  const hass = {
    states: Object.fromEntries(
      names.map((friendly_name, i) => [`light.n${i}`, { attributes: { friendly_name } }]),
    ),
  } as unknown as Hass;
  const ask = (entity_id: unknown, text = "Turn off {names}?") =>
    asking(
      hass,
      { action: "perform-action", target: { entity_id }, confirmation: { text, title: "Sure" } },
      "light.n1",
    ).confirmation;
  const ids = (count: number) => names.slice(0, count).map((_, i) => `light.n${i}`);

  it("names what it acts on, and counts what is too many to name", () => {
    expect(ask(ids(2))).toEqual({ text: "Turn off Lamp, Fan?", title: "Sure" });
    expect(ask(ids(7))).toMatchObject({
      text: "Turn off Lamp, Fan, Radio, Plug, Hall, Porch, Shed?",
    });
    expect(ask(ids(8))).toMatchObject({
      text: "Turn off Lamp, Fan, Radio, Plug, Hall, Porch and 2 more?",
    });
    expect(ask(ids(3), "All {count}?")).toMatchObject({ text: "All 3?" });
    expect(ask("light.gone")).toMatchObject({ text: "Turn off light.gone?" });
  });
  it("goes by the part's own entity where it names none, and is else as written", () => {
    expect(ask(undefined)).toMatchObject({ text: "Turn off Fan?" });
    const plain = { action: "toggle", confirmation: true };
    expect(asking(hass, plain, "light.n0")).toBe(plain);
  });
});
