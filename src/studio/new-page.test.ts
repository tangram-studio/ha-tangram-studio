import { expect, test } from "vitest";
import { COMPONENT_LEVEL } from "../schema/components";
import { BUILDS } from "./starts";

/** Parts that say nothing alone: they are added inside another. */
const INSIDE = ["tab", "icon", "text", "shape", "divider", "spacer"];

test("every kind of component can be begun with, at its level, after a blank one", () => {
  const starts = Object.entries(BUILDS).flatMap(([level, all]) => {
    expect(all[0]!.render, level).toBeDefined();
    return all.map(({ type, render }) => ({ type, level, blank: !!render }));
  });
  for (const { type, level } of starts) expect(COMPONENT_LEVEL[type as "button"], type).toBe(level);
  expect(
    starts
      .filter(({ blank }) => !blank)
      .map(({ type }) => type)
      .sort(),
  ).toEqual(
    Object.keys(COMPONENT_LEVEL)
      .filter((type) => !INSIDE.includes(type))
      .sort(),
  );
});
