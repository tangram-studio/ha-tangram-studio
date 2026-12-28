import { describe, expect, it } from "vitest";
import { parseDocument } from "yaml";
import type { Node } from "../schema/check";
import { definitionSchema } from "../schema/tangram";
import type { Tangrams } from "../tangram/resolve";
import {
  bundleOf,
  canBeParam,
  exportBundle,
  findIds,
  idsInText,
  keyOf,
  parseBundle,
  prepare,
  saveOrder,
  statusOf,
  unfilled,
  userKey,
  usersIn,
} from "./share";

const lamp: Node = {
  tangram: "lamp",
  level: "card",
  params: {
    light: { type: "entity", domain: "light", default: "light.kitchen" },
    name: { type: "string", default: "Lamp" },
  },
  render: {
    type: "button",
    entity: { $param: "light" },
    name: { $param: "name" },
    subtitle: [{ template: "{{ states('sensor.outside') }} outside" }],
    tap_action: { action: "light.toggle", target: { entity_id: "light.porch" } },
    sub_buttons: [{ type: "sub_button", entity: "switch.fan" }],
  },
  variants: {
    Off: {
      params: { name: "Lamp" },
      states: { "light.kitchen": { state: "off" } },
    },
  },
};

const room: Node = {
  tangram: "room",
  level: "section",
  render: {
    type: "section",
    cards: [
      { type: "tangram", tangram: "lamp" },
      { type: "tangram", tangram: "old_lamp" },
    ],
  },
};

const entry = (definition: Node, origin: "file" | "studio" = "studio") => ({
  file: String(definition.tangram),
  origin,
  revision: "r1",
  definition,
});
const tangrams = Object.assign(
  { lamp: entry(lamp), room: entry(room) },
  { [Symbol.for("unused")]: 0 },
) as unknown as Tangrams;

const real = {
  "light.kitchen": {
    entity_id: "light.kitchen",
    state: "on",
    attributes: { friendly_name: "Kitchen", brightness: 200, entity_picture: "/x.png" },
    last_changed: "",
    last_updated: "",
  },
} as never;

describe("finding entity ids", () => {
  it("tells actions, templates and defaults apart", () => {
    const found = findIds(lamp).map(({ path, id, kind }) => [path.join("."), id, kind]);
    expect(found).toEqual([
      ["params.light.default", "light.kitchen", "default"],
      ["render.subtitle.0.template", "sensor.outside", "text"],
      ["render.tap_action.target.entity_id", "light.porch", "fixed"],
      ["render.sub_buttons.0.entity", "switch.fan", "fixed"],
    ]);
  });

  it("reads ids inside text, and not other dotted words", () => {
    expect(
      idsInText("{{ states.light.a.state }} {{ trigger.entity_id }} 1.5 is_state('sun.sun','x')"),
    ).toEqual(["light.a", "sun.sun"]);
  });
});

describe("export", () => {
  it("takes the tangrams it uses along, once", () => {
    expect(bundleOf("room", tangrams).map((d) => d.tangram)).toEqual(["room", "lamp"]);
  });

  it("offers a parameter only where nothing else in the bundle uses the tangram", () => {
    const bundle = bundleOf("room", tangrams);
    const fan = findIds(lamp).find((one) => one.id === "switch.fan")!;
    expect(canBeParam(fan, bundle)).toBe(false);
    expect(canBeParam(fan, bundleOf("lamp", tangrams))).toBe(true);
  });

  it("leaves no entity id of the house in the text", () => {
    const fan = findIds(lamp).find((one) => one.id === "switch.fan")!;
    const { text, fills } = exportBundle(
      bundleOf("lamp", tangrams),
      { [keyOf(fan)]: "param" },
      real,
    );
    for (const id of ["light.kitchen", "sensor.outside", "light.porch", "switch.fan", "Kitchen"]) {
      expect(text).not.toContain(id);
    }
    expect(text).not.toContain("x.png");
    expect(fills).toEqual({
      sensor_1: { kind: "entity", domain: "sensor" },
      light_1: { kind: "entity", domain: "light" },
    });
    const value = parseDocument(text, { version: "1.1" }).toJS() as Node;
    expect(value.fill).toEqual({ sensor_1: { domain: "sensor" }, light_1: { domain: "light" } });
    const render = value.render as Node;
    expect(render.subtitle).toEqual([{ template: "{{ states('<fill:sensor_1>') }} outside" }]);
    expect(render.tap_action).toEqual({
      action: "light.toggle",
      target: { entity_id: "<fill:light_1>" },
    });
    expect(render.sub_buttons).toEqual([{ type: "sub_button", entity: { $param: "entity" } }]);
    const params = value.params as Node;
    expect(params.light).toEqual({ type: "entity", domain: "light" });
    expect(params.entity).toEqual({ type: "entity", domain: "switch", required: true });
    // The variant shows what it did, without the house.
    const off = (value.variants as Node).Off as Node;
    expect(off.params).toEqual({
      name: "Lamp",
      light: "light.example_1",
      entity: "switch.example_1",
    });
    expect(off.states).toEqual({
      "light.example_1": {
        state: "off",
        attributes: { friendly_name: "Light 1", brightness: 200 },
      },
    });
    // `Off` stays a name, not false, as Home Assistant reads YAML.
    expect(text).toMatch(/^ {2}"Off":/m);
  });

  it("writes each tangram as a document of its own", () => {
    const { text } = exportBundle(bundleOf("room", tangrams), {}, real);
    const parsed = parseBundle(text);
    if ("error" in parsed) throw new Error(parsed.error);
    expect(parsed.tangrams.map((one) => one.id)).toEqual(["room", "lamp"]);
    expect(Object.keys(parsed.fills)).toEqual(["sensor_1", "light_1", "switch_1"]);
  });
});

describe("users", () => {
  const shown: Node = {
    ...lamp,
    tangram: "shown",
    render: {
      ...(lamp.render as Node),
      visibility: [
        { condition: "user", users: ["aaa111", "bbb222"] },
        { condition: "or", conditions: [{ condition: "user", users: ["aaa111"] }] },
      ],
    },
  };

  it("finds them in any condition", () => {
    expect(usersIn([shown])).toEqual(["aaa111", "bbb222"]);
  });

  it("makes each a placeholder, or keeps it, as chosen", () => {
    const { text, fills } = exportBundle([shown], { [userKey("bbb222")]: "keep" }, real);
    expect(text).not.toContain("aaa111");
    expect(text).toContain("bbb222");
    expect(fills.user_1).toEqual({ kind: "user" });
    expect(fills.user_2).toBeUndefined();
    const parsed = parseBundle(text);
    if ("error" in parsed) throw new Error(parsed.error);
    expect(parsed.fills.user_1).toEqual({ kind: "user" });
    const done = prepare(parsed.tangrams[0]!.definition, { user_1: "mine" }, {});
    expect((done.render as Node).visibility).toEqual([
      { condition: "user", users: ["mine", "bbb222"] },
      { condition: "or", conditions: [{ condition: "user", users: ["mine"] }] },
    ]);
  });
});

describe("import", () => {
  it("says what is wrong with a text", () => {
    expect(parseBundle("a: [")).toHaveProperty("error");
    expect(parseBundle("- 1")).toEqual({
      error: "a tangram starts with tangram: and its id, a theme with theme: and its id.",
    });
    expect(parseBundle("tangram: a\n---\ntangram: a\n")).toEqual({
      error: "Part 2: a is in it twice.",
    });
    expect(parseBundle("")).toEqual({ error: "There is nothing to import." });
  });

  it("fills placeholders and renames what the bundle refers to", () => {
    const { text } = exportBundle(bundleOf("room", tangrams), {}, real);
    const parsed = parseBundle(text);
    if ("error" in parsed) throw new Error(parsed.error);
    const values = { sensor_1: "sensor.mine", light_1: "light.mine" };
    const [outer, inner] = parsed.tangrams.map((one) =>
      prepare(one.definition, values, { lamp: "lamp_2" }),
    );
    expect(outer!.render).toEqual({
      type: "section",
      cards: [
        { type: "tangram", tangram: "lamp_2" },
        { type: "tangram", tangram: "old_lamp" },
      ],
    });
    expect(inner!.tangram).toBe("lamp_2");
    expect(unfilled(inner!)).toEqual(["switch_1"]);
    const done = prepare(inner!, { ...values, switch_1: "switch.mine" }, {});
    expect(unfilled(done)).toEqual([]);
    expect(definitionSchema.safeParse(done).success).toBe(true);
    expect(JSON.stringify(done)).toContain("{{ states('sensor.mine') }} outside");
  });

  it("knows new, same and different tangrams", () => {
    expect(statusOf({ ...lamp, tangram: "other" }, tangrams)).toBe("new");
    expect(statusOf(structuredClone(lamp), tangrams)).toBe("same");
    expect(statusOf({ ...lamp, description: "x" }, tangrams)).toBe("different");
  });

  it("takes a standard tangram with other examples as the same, but not one of the house's", () => {
    const examples = { ...lamp, variants: { Demo: {} } };
    const as = (origin: string) =>
      ({ lamp: { file: "", origin, definition: lamp } }) as unknown as Tangrams;
    expect(statusOf(examples, as("shipped"))).toBe("same");
    expect(statusOf(examples, as("studio"))).toBe("different");
    expect(statusOf({ ...examples, description: "x" }, as("shipped"))).toBe("different");
  });

  it("says that a card is not a tangram", () => {
    const card = parseBundle("type: custom:tangram-card\ntangram: lamp\n");
    expect(card).toMatchObject({ error: expect.stringContaining("a card that uses a tangram") });
    const other = parseBundle("type: custom:tangram-button\nname: a\n");
    expect(other).toMatchObject({ error: expect.stringContaining("this is a card") });
  });

  it("knows a tangram of this house shared back, as its export reads", () => {
    const plain: Node = {
      tangram: "plain",
      level: "card",
      params: { light: { type: "entity", domain: "light" } },
      render: { type: "button", entity: { $param: "light" } },
      variants: { On: { params: { light: "light.kitchen" } } },
    };
    const hall: Node = { ...room, tangram: "hall", render: { type: "tangram", tangram: "plain" } };
    const here = Object.assign({}, tangrams, {
      plain: entry(plain, "file"),
      hall: entry(hall),
    }) as unknown as Tangrams;
    for (const from of ["plain", "hall"]) {
      const shared = parseBundle(exportBundle(bundleOf(from, here), {}, real).text);
      if ("error" in shared) throw new Error(shared.error);
      const back = shared.tangrams.find((one) => one.id === "plain")!.definition;
      expect(back).not.toEqual(plain);
      expect(statusOf(back, here)).toBe("different");
      expect(statusOf(back, here, { raw: back, real })).toBe("same");
      const changed = { ...back, description: "x" };
      expect(statusOf(changed, here, { raw: changed, real })).toBe("different");
    }
  });

  it("numbers each tangram's made-up entities from 1, whatever goes with it", () => {
    const glow: Node = {
      tangram: "glow",
      level: "card",
      params: { light: { type: "entity", domain: "light" } },
      render: { type: "button", entity: { $param: "light" } },
      variants: { Off: { params: { light: "light.hall" }, states: { "light.hall": "off" } } },
    };
    const two = Object.assign({}, tangrams, { glow: entry(glow) }) as unknown as Tangrams;
    const both = exportBundle([lamp, glow], {}, real).text;
    const alone = exportBundle([glow], {}, real).text;
    expect(both.split("---\n")[1]).toContain("light.example_1");
    expect(both.split("---\n")[1]).toBe(alone);
    expect(bundleOf("glow", two)).toHaveLength(1);
  });

  it("saves what is used before what uses it", () => {
    expect(saveOrder([room, lamp]).map((d) => d.tangram)).toEqual(["lamp", "room"]);
  });
});
