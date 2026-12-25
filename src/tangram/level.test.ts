import { describe, expect, it } from "vitest";
import { levelOf, ofLevel, wrongLevel } from "./level";
import type { Tangrams } from "./resolve";

const definitions: Record<string, object> = {
  one: { tangram: "one", render: { type: "button" } },
  room: { tangram: "room", render: { type: "section", cards: [] } },
  dot: { tangram: "dot", render: { type: "icon", icon: "mdi:star" } },
  within: { tangram: "within", render: { type: "tangram", tangram: "one" } },
  picked: {
    tangram: "picked",
    params: { which: { type: "enum", options: ["room"] } },
    render: { type: "tangram", tangram: { $param: "which" } },
  },
  loop: { tangram: "loop", render: { type: "tangram", tangram: "loop" } },
};
const tangrams: Tangrams = Object.fromEntries(
  Object.entries(definitions).map(([id, definition]) => [id, { file: `${id}.yaml`, definition }]),
);

describe("the level of a tangram", () => {
  it.each([
    ["one", "card"],
    ["room", "section"],
    ["dot", "part"],
    ["within", "card"],
    ["picked", "section"],
    ["loop", "card"],
  ])("%s is a %s, by what it draws", (id, level) => {
    expect(levelOf(definitions[id], tangrams)).toBe(level);
  });

  it("is the one it says only where what it draws leaves it open", () => {
    const open = { level: "section", render: { type: "tangram", tangram: "gone" } };
    expect(levelOf(open, tangrams)).toBe("section");
    expect(wrongLevel(open, tangrams)).toBe(false);
    expect(levelOf({ level: "section", render: { type: "button" } }, tangrams)).toBe("card");
    expect(wrongLevel({ level: "section", render: { type: "button" } }, tangrams)).toBe(true);
    expect(wrongLevel({ level: "card", render: { type: "button" } }, tangrams)).toBe(false);
  });

  it("lists those of one level", () => {
    expect(ofLevel(tangrams, "section").map(({ id }) => id)).toEqual(["room", "picked"]);
  });
});
