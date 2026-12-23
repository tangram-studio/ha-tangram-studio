import { describe, expect, it } from "vitest";
import { removeParam, renameParam, usesOfParam } from "../studio/draft";
import { idsInText } from "../studio/share";
import { resolveInstance, type Tangrams } from "./resolve";

const one = (render: Record<string, unknown>, params: Record<string, unknown> = {}): Tangrams => ({
  one: { file: "one.yaml", definition: { tangram: "one", level: "card", params, render } },
});
const room = { room: { type: "string" }, level: { type: "number" }, entity: { type: "entity" } };
const made = (render: Record<string, unknown>, params: Record<string, unknown>) =>
  resolveInstance({ tangram: "one", params }, one({ type: "button", ...render }, room));

describe("a parameter inside a text", () => {
  it("is filled in, wherever the text is", () => {
    expect(
      made(
        {
          name: "Lights in ${room}, ${level}%",
          tap_action: { action: "navigate", navigation_path: "#${room}" },
        },
        { room: "kitchen", level: 0 },
      ),
    ).toMatchObject({
      ok: true,
      config: {
        name: "Lights in kitchen, 0%",
        tap_action: { navigation_path: "#kitchen" },
      },
    });
  });
  it("leaves nothing when it was not given", () => {
    expect(made({ name: "Lights ${room}" }, {})).toMatchObject({ config: { name: "Lights " } });
  });
  it("is filled in in a template, and leaves a dollar sign before a value alone", () => {
    expect(
      made({ subtitle: { template: "${{ states('${entity}') }}" } }, { entity: "sensor.price" }),
    ).toMatchObject({ config: { subtitle: { template: "${{ states('sensor.price') }}" } } });
  });
  it("is read once: what is filled in is not", () => {
    expect(made({ name: "${room}" }, { room: "${level}", level: 3 })).toMatchObject({
      config: { name: "${level}" },
    });
  });
  it("must be declared, and be a text or a number", () => {
    expect(made({ name: "In ${rom}" }, {})).toMatchObject({
      ok: false,
      errors: [expect.stringContaining('"${rom}" names no parameter')],
    });
    const list = one(
      { type: "button", name: "${all}" },
      { all: { type: "list", of: { type: "string" } } },
    );
    expect(resolveInstance({ tangram: "one", params: { all: ["a"] } }, list)).toMatchObject({
      ok: false,
      errors: [expect.stringContaining("cannot stand in a text")],
    });
  });
  it("leaves another card's own code as it is", () => {
    const card = { type: "custom:other", name: "${room}", styles: "${state.x} ${hass}" };
    const all = one({ type: "ha_card", card }, room);
    expect(resolveInstance({ tangram: "one", params: { room: "Hall" } }, all)).toMatchObject({
      config: { card: { name: "Hall", styles: "${state.x} ${hass}" } },
    });
  });
  it("reads a loop's item, also over a parameter of the same name", () => {
    const all = one(
      {
        type: "stack",
        parts: [
          { $each: "rooms", as: "room", render: { type: "text", name: "${room.name} (${kind})" } },
        ],
      },
      {
        rooms: { type: "list", of: { name: { type: "string" } } },
        room: { type: "string" },
        kind: { type: "string" },
      },
    );
    const params = { rooms: [{ name: "Hall" }, {}], room: "no", kind: "up" };
    expect(resolveInstance({ tangram: "one", params }, all)).toMatchObject({
      config: { parts: [{ name: "Hall (up)" }, { name: " (up)" }] },
    });
  });
});

describe("in the Studio", () => {
  const draft = {
    tangram: "one",
    params: { room: { type: "string", default: "Hall" } },
    render: { type: "button", name: "In ${room}", subtitle: { text: "${room} ${rooms}" } },
  };
  it("counts as a use, follows a rename, and leaves the default behind", () => {
    expect(usesOfParam(draft, "room")).toEqual([["name"], ["subtitle", "text"]]);
    expect(renameParam(draft, "room", "place").render).toMatchObject({
      name: "In ${place}",
      subtitle: { text: "${place} ${rooms}" },
    });
    expect(removeParam(draft, "room").render).toMatchObject({
      name: "In Hall",
      subtitle: { text: "Hall ${rooms}" },
    });
  });
  it("is not taken for an entity in an export", () => {
    expect(idsInText("${switch.name} at switch.lamp")).toEqual(["switch.lamp"]);
  });
});
