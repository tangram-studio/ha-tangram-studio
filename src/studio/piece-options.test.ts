import { expect, it } from "vitest";
import { optionGroups } from "../editor/component-form";
import { optionsOf, pieceName } from "./piece-options";

const names = (type: string, piece: string): string[] =>
  optionsOf(piece, optionGroups(type, "light.demo")).flatMap(({ block, fields }) =>
    block ? [block] : fields.map(({ name }) => name),
  );

it("has the options of a part that shape one piece of it", () => {
  expect(names("button", "Icon")).toEqual(
    expect.arrayContaining(["icon", "color", "tint", "use_light_color"]),
  );
  expect(names("button", "Icon")).not.toContain("subtitle");
  expect(names("button", "Subtitle")).toContain("subtitle");
  expect(names("button", "Slider")).toContain("slider");
  expect(names("row", "Value")).toContain("value");
});

it("has none for a piece that only a theme shapes", () => {
  expect(names("button", "Nothing")).toEqual([]);
});

it("numbers a piece where there are several", () => {
  expect(pieceName({ name: "Icon", nth: 0 })).toBe("Icon");
  expect(pieceName({ name: "Icon", nth: 1 })).toBe("Icon 2");
});
