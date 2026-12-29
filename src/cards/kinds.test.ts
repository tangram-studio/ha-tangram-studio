import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { complete } from "../tangram/extend";
import { levelOf } from "../tangram/level";
import type { RegistryEntry, Tangrams } from "../tangram/resolve";
import { offeredFor, startedWith, suggestedFor } from "./kinds";

const folder = join(__dirname, "../../custom_components/tangram_studio/shipped/tangrams");
const shipped: Tangrams = Object.fromEntries(
  readdirSync(folder).map((file): [string, RegistryEntry] => {
    const definition = parse(readFileSync(join(folder, file), "utf8"), { merge: true }) as object;
    return [file.replace(".yaml", ""), { file, origin: "shipped", definition }];
  }),
);
const all = complete(shipped);
const cards = (entities: string[], tangrams = all) =>
  offeredFor(tangrams, "card", entities).map(({ id }) => id);

describe("the cards offered in a home", () => {
  it("are those it has something for", () => {
    expect(cards([])).toEqual([
      "appliance",
      "area_devices",
      "badges",
      "heading",
      "needs_attention",
      "room_summary",
      "rooms",
      "status_strip",
    ]);
    expect(cards(["light.a", "input_boolean.b", "scene.c"])).toEqual([
      "active",
      "appliance",
      "area_devices",
      "badges",
      "color_light",
      "heading",
      "light",
      "light_row",
      "light_rows",
      "needs_attention",
      "room_summary",
      "rooms",
      "run",
      "scenes",
      "status_strip",
      "switch",
    ]);
  });

  it("are every one somebody made, whatever it takes", () => {
    const lamp = { tangram: "lamp", extends: "light" };
    const mine = complete({ ...shipped, lamp: { file: "", origin: "studio", definition: lamp } });
    expect(cards([], mine)).toContain("lamp");
  });

  it("are rooms where there is a light", () => {
    const rooms = (entities: string[]) => offeredFor(all, "section", entities).map(({ id }) => id);
    expect(rooms(["sensor.a"])).not.toContain("room");
    expect(rooms(["light.a"])).toContain("room");
  });

  it("cover every kind of the standard ones by a home that has it all", () => {
    const domains = [
      "alarm_control_panel camera climate cover fan humidifier lawn_mower light lock media_player number person",
      "scene select sensor switch timer update vacuum valve water_heater weather",
    ].flatMap((line) => line.split(" "));
    const every = offeredFor(
      all,
      "card",
      domains.map((domain) => `${domain}.a`),
    );
    const levels = Object.values(shipped).filter(
      ({ definition }) => levelOf(definition, shipped) === "card",
    );
    expect(every).toHaveLength(levels.length);
  });
});

describe("a card for an entity", () => {
  const offered = offeredFor(all, "card", ["light.a", "switch.b", "media_player.c"]);
  const suggested = (entity: string) =>
    offered
      .flatMap((one) => suggestedFor(one, entity) ?? [])
      .map((card) => (card as { tangram: string }).tangram);

  it("is one for its kind", () => {
    expect(suggested("light.a")).toEqual(["color_light", "light"]);
    expect(suggested("switch.b")).toEqual(["switch"]);
    expect(suggested("camera.d")).toEqual([]);
    expect(
      suggestedFor(
        offered.find(({ id }) => id === "light")!,
        "light.a",
      ),
    ).toEqual({
      type: "custom:tangram-card",
      tangram: "light",
      params: { entity: "light.a" },
    });
  });

  it("starts with one of the kind it is for", () => {
    const one = offered.find(({ id }) => id === "switch")!;
    expect(startedWith({ tangram: "switch" }, one, ["light.a", "switch.b"])).toEqual({
      tangram: "switch",
      params: { entity: "switch.b" },
    });
    const given = { tangram: "switch", params: { entity: "switch.z" } };
    expect(startedWith(given, one, ["switch.b"])).toBe(given);
  });
});
