import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { complete } from "../tangram/extend";
import { levelOf } from "../tangram/level";
import type { RegistryEntry, Tangrams } from "../tangram/resolve";
import { cardStub } from "../studio/draft";
import { bestFor, listed, offeredFor, suggestedFor } from "./kinds";

const folder = join(__dirname, "../../custom_components/tangram_studio/shipped/tangrams");
const shipped: Tangrams = Object.fromEntries(
  readdirSync(folder).map((file): [string, RegistryEntry] => {
    const definition = parse(readFileSync(join(folder, file), "utf8"), { merge: true }) as object;
    return [file.replace(".yaml", ""), { file, origin: "shipped", definition }];
  }),
);
const all = complete(shipped);
const cards = (entities: string[], tangrams = all) =>
  listed(offeredFor(tangrams, "card", entities), { mine: true, library: true }).map(({ id }) => id);

describe("the cards offered in a home", () => {
  it("are those it has something for", () => {
    expect(cards([])).toEqual([
      "appliance",
      "badges",
      "big_room",
      "heading",
      "needs_attention",
      "room_card",
      "rooms",
      "status_strip",
    ]);
    expect(cards(["light.a", "input_boolean.b", "scene.c"])).toEqual([
      "active",
      "appliance",
      "badges",
      "big_icon",
      "big_room",
      "color_light",
      "heading",
      "light",
      "lights",
      "needs_attention",
      "pool",
      "room_card",
      "rooms",
      "run",
      "scenes",
      "sockets",
      "status_strip",
      "switch",
    ]);
  });

  it("are every one somebody made, whatever it takes", () => {
    const lamp = { tangram: "lamp", extends: "light" };
    const mine = complete({ ...shipped, lamp: { file: "", origin: "studio", definition: lamp } });
    expect(cards([], mine)).toContain("lamp");
  });

  it("are sections there is something for", () => {
    const rooms = (entities: string[]) =>
      offeredFor(all, "section", entities)
        .filter(({ fits }) => fits)
        .map(({ id }) => id);
    expect(rooms(["sensor.a"])).toEqual(["room"]);
    expect(rooms(["light.a"])).toEqual(["devices", "room"]);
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

describe("an entry of its own in the card picker", () => {
  const made = (id: string, definition: object): Tangrams => ({
    [id]: { file: "", origin: "studio", definition: { tangram: id, ...definition } },
  });
  const entries = (tangrams: Tangrams, options?: { mine: boolean; library: boolean }) =>
    listed(offeredFor(complete({ ...shipped, ...tangrams }), "card", ["light.a"]), options).map(
      ({ id }) => id,
    );
  const lamp = made("lamp", { extends: "light" });

  it("is for those somebody made, not for the library's, changed or not", () => {
    expect(entries({ ...lamp, ...made("light", { extends: "std_light" }) })).toEqual(["lamp"]);
    expect(entries(lamp, { mine: false, library: false })).toEqual([]);
    expect(entries(lamp, { mine: false, library: true })).toContain("light");
    expect(entries(lamp, { mine: false, library: true })).not.toContain("lamp");
  });

  it("is as the tangram says, whatever the options and the home", () => {
    expect(entries(made("lamp", { extends: "light", picker: false }))).toEqual([]);
    expect(entries(made("vacuum", { extends: "std_vacuum", picker: true }))).toEqual(["vacuum"]);
    // Its own word is not that of one made from it.
    const both = {
      ...made("a", { extends: "light", picker: false }),
      ...made("b", { extends: "a" }),
    };
    expect(entries(both)).toEqual(["b"]);
  });

  it("leaves the library's best card for an entity to the Tangram entry", () => {
    const best = (tangrams: Tangrams, options?: { mine: boolean; library: boolean }) =>
      bestFor(
        offeredFor(complete({ ...shipped, ...tangrams }), "card", ["light.a"]),
        "light.a",
        options,
      )?.id;
    expect(best({})).toBe("light");
    expect(best(made("light", { extends: "std_light", picker: false }))).toBe("color_light");
    expect(best({}, { mine: true, library: true })).toBeUndefined();
  });
});

describe("a card for an entity", () => {
  const offered = offeredFor(all, "card", ["light.a", "switch.b", "media_player.c"]).filter(
    ({ fits }) => fits,
  );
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
    const stub = cardStub(all, ["light.a", "switch.b"], "switch") as { params: unknown };
    expect(stub.params).toMatchObject({ entity: "switch.b" });
  });
});
