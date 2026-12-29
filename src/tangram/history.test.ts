import { describe, expect, it, vi } from "vitest";
import { complete, offeredIn } from "./extend";
import { oldNames, ownByNewNames, retiredIn, type History } from "./history";
import { idOf, resolveInstance, type Tangrams } from "./resolve";
import { wholeSnapshot } from "./registry-client";

vi.spyOn(console, "warn").mockImplementation(() => {});

const room = {
  tangram: "std_room",
  params: { title: { type: "string", default: "Room" }, icon: { type: "icon" } },
  slots: { more: { accepts: "sub_button" } },
  render: {
    type: "button",
    name: { $param: "title" },
    sub_buttons: [{ $slot: "more" }],
  },
  variants: { Evening: { params: { title: "Hall" } } },
};
const history: History = {
  tangrams: { area: "room" },
  params: { room: { name: "title" } },
  slots: { room: { extra: "more" } },
  variants: { room: { Night: "Evening" } },
};
const made = (own: Record<string, unknown> = {}, past = history, aliases = {}): Tangrams =>
  complete(
    {
      std_room: { file: "std_room", origin: "shipped", definition: room },
      ...Object.fromEntries(
        Object.entries(own).map(([id, definition]) => [
          id,
          { file: id, origin: "studio", definition },
        ]),
      ),
    } as Tangrams,
    aliases,
    [],
    past,
  );
const drawn = (tangrams: Tangrams, use: Record<string, unknown>) => {
  const result = resolveInstance({ type: "custom:tangram-card", ...use }, tangrams);
  return result.ok ? (result.config as unknown as Record<string, unknown>) : result.errors;
};

describe("what the library's were called before", () => {
  it("finds a tangram by its old name, plain and original", () => {
    expect(idOf("area", made())).toBe("room");
    expect(idOf("std_area", made())).toBe("std_room");
  });

  it("draws a card with the old names of a tangram, an input and a slot", () => {
    const now = { params: { title: "Den" }, slots: { more: [{ icon: "mdi:sofa" }] } };
    const before = { params: { name: "Den" }, slots: { extra: [{ icon: "mdi:sofa" }] } };
    expect(drawn(made(), { tangram: "area", ...before })).toEqual(
      drawn(made(), { tangram: "room", ...now }),
    );
    expect(drawn(made(), { tangram: "room", ...now })).toMatchObject({ name: "Den" });
    // Without the history it says what is wrong.
    expect(drawn(made({}, {}), { tangram: "room", ...before })).toEqual([
      expect.stringContaining('unknown input "name"'),
    ]);
  });

  it("takes the new name where both are given", () => {
    const both = { tangram: "room", params: { title: "New", name: "Old" } };
    expect(drawn(made(), both)).toMatchObject({ name: "New" });
  });

  it("keeps someone's own changes of what has a new name", () => {
    const own = {
      tangram: "den",
      extends: "std_area",
      params: { name: { type: "string", default: "Den" } },
      variants: { Night: { params: { name: "Late" } } },
      variant_order: ["Night"],
      render: { type: "button", subtitle: { text: "${name}" }, icon: { $param: "icon" } },
    };
    const tangrams = made({ den: own });
    expect(tangrams.den!.problem).toBeUndefined();
    expect(tangrams.den!.definition).toMatchObject({
      params: { title: { default: "Den" } },
      variants: { Evening: { params: { title: "Late" } } },
      render: { name: { $param: "title" }, subtitle: { text: "${title}" } },
    });
    expect(Object.keys((tangrams.den!.definition as typeof room).params)).toEqual([
      "title",
      "icon",
    ]);
    // And a card of it, by the old name of the input.
    expect(drawn(tangrams, { tangram: "den", params: { name: "Study" } })).toMatchObject({
      name: "Study",
    });
  });

  it("renames what is only read, without declaring it", () => {
    const own = { tangram: "den", render: { type: "button", subtitle: { $param: "name" } } };
    const old = oldNames("std_room", made());
    expect(ownByNewNames(own, old)).toEqual({
      tangram: "den",
      render: { type: "button", subtitle: { $param: "title" } },
    });
  });

  it("leaves a tangram that someone made under that name", () => {
    const own = { tangram: "area", render: { type: "button", name: "Mine" } };
    expect(idOf("area", made({ area: own }))).toBe("area");
    expect(drawn(made({ area: own }), { tangram: "area" })).toMatchObject({ name: "Mine" });
  });

  it("follows the library's name to what someone renamed it to", () => {
    const own = { tangram: "den", extends: "std_room" };
    expect(idOf("area", made({ den: own }, history, { room: "den" }))).toBe("den");
  });
});

describe("what the library offers no more", () => {
  const retired: History = { retired: { room: "light" } };

  it("works, but is not offered", () => {
    const tangrams = made({}, retired);
    expect(offeredIn(tangrams)).toEqual([]);
    expect(drawn(tangrams, { tangram: "room" })).toMatchObject({ name: "Room" });
    expect(retiredIn("room", tangrams)).toEqual({ name: "room", instead: "light" });
  });

  it("is told of someone's own that is made from it, which stays offered", () => {
    const tangrams = made({ den: { tangram: "den", extends: "std_room" } }, retired);
    expect(retiredIn("den", tangrams)?.name).toBe("room");
    expect(offeredIn(tangrams)).toEqual(["den"]);
  });

  it("is not told of a full copy", () => {
    const { tangrams } = wholeSnapshot({
      tangrams: made({ den: { ...room, tangram: "den" } }, retired),
      errors: [],
      history: retired,
    });
    expect(retiredIn("den", tangrams)).toBeUndefined();
  });
});
