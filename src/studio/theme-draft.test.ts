import { expect, it } from "vitest";
import { themeVariables, type Theme } from "../tangram/themes";
import {
  asHex,
  changes,
  differing,
  joined,
  takenApart,
  valueAt,
  valueProblem,
  valueProblems,
  withAddOn,
  withValue,
  withValueOver,
} from "./theme-draft";

const theme: Theme = { theme: "a", values: { "tint-color": "red" } };

it("sets and takes away values, in each column", () => {
  const dark = withValue(theme, "dark", "tint-color", " navy ");
  expect(dark).toEqual({
    theme: "a",
    values: { "tint-color": "red" },
    modes: { dark: { "tint-color": "navy" } },
  });
  expect(valueAt(dark, "dark", "tint-color")).toBe("navy");
  expect(withValue(dark, "dark", "tint-color", "")).toEqual(theme);
  expect(withValue(theme, "values", "tint-color", "")).toEqual({ theme: "a" });
});

it("gives a colour picker only what it can show", () => {
  expect(asHex("#2A7AD5")).toBe("#2a7ad5");
  expect(asHex("var(--blue-color)")).toBeUndefined();
});

it("says which values a browser would not take, asking it by what the variable is", () => {
  const asked: string[] = [];
  const supports = (property: string, value: string) => {
    asked.push(property);
    return value !== "wrong";
  };
  expect(valueProblem("title-size", "wrong", supports)).toContain("such as 16px");
  expect(valueProblem("title-color", "wrong", supports)).toContain("a colour");
  expect(valueProblem("background", "red", supports)).toBeUndefined();
  expect(valueProblem("border-radius", "8px", supports)).toBeUndefined();
  expect(valueProblem("nav-bar-shadow", "none", supports)).toBeUndefined();
  expect(asked).toEqual(["margin-left", "color", "background", "border-radius", "box-shadow"]);
  expect(valueProblem("title-size", " ", supports)).toBeUndefined();
});

it("takes a colour or a gradient behind an icon, not both", () => {
  const gradient = "linear-gradient(red, blue)";
  const supports = (property: string, value: string) =>
    (value === "red" && property !== "background-image") ||
    (value === gradient && property !== "color");
  expect(valueProblem("icon-background", gradient, supports)).toBeUndefined();
  expect(valueProblem("icon-background", `${gradient}, red`, supports)).toContain("Not ");
  expect(valueProblem("icon-background", "red", supports)).toBeUndefined();
  expect(valueProblem("background", gradient, supports)).toBeUndefined();
});

it("wants a percentage where a bare number does nothing", () => {
  const all = () => true;
  expect(valueProblem("tint-opacity", "0.3", all)).toContain("30%");
  expect(valueProblem("light-slider-opacity", "0.3", all)).toContain("30%");
  expect(valueProblem("tint-opacity", "30%", all)).toBeUndefined();
  expect(valueProblem("icon-off-opacity", "0.6", all)).toBeUndefined();
});

it("finds a theme's wrong values in every column", () => {
  const mixed: Theme = {
    theme: "a",
    values: { "title-size": "16px" },
    modes: { dark: { "title-size": "wrong" } },
  };
  expect(valueProblems(mixed, (_, value) => value !== "wrong")).toMatchObject([
    { column: "dark", name: "title-size" },
  ]);
});

it("makes a theme an add-on, and a look again", () => {
  const addOn = withAddOn(theme, true);
  expect(addOn).toEqual({ ...theme, add_on: true });
  expect(Object.keys(addOn)).toEqual(["theme", "add_on", "values"]);
  expect(withAddOn(addOn, false)).toEqual(theme);
});

it("keeps only what differs from a look, and draws the same on top of it", () => {
  const look: Theme = {
    theme: "pill",
    values: { background: "grey", padding: "8px", "title-size": "14px" },
    modes: { dark: { "slider-color": "navy" } },
  };
  const copy: Theme = {
    theme: "my_pill",
    name: "My Pill",
    values: { background: "red", "title-size": "14px" },
    modes: { dark: { "slider-color": "blue" }, light: { "title-size": "15px" } },
  };
  const addOn = differing(copy, look);
  expect(addOn).toEqual({
    theme: "my_pill",
    name: "My Pill",
    add_on: true,
    values: { background: "red", padding: "initial" },
    modes: { light: { "title-size": "15px" }, dark: { "slider-color": "blue" } },
  });
  for (const dark of [false, true]) {
    const drawn = { ...themeVariables(look, dark), ...themeVariables(addOn, dark) };
    const set = Object.entries(drawn).filter(([, value]) => value !== "initial");
    expect(Object.fromEntries(set)).toEqual(themeVariables(copy, dark));
  }
  expect(differing(look, look)).toEqual({ theme: "pill", add_on: true });
});

it("keeps what the look has for one mode when both are set over it", () => {
  const look = {
    theme: "a",
    values: { "tint-opacity": "65%", gap: "8px" },
    modes: { dark: { "tint-opacity": "33%" } },
  };
  const none = { theme: "b", add_on: true };
  const set = withValueOver(none, look, "values", "tint-opacity", "70%");
  expect(set.values).toEqual({ "tint-opacity": "70%" });
  expect(set.modes).toEqual({ dark: { "tint-opacity": "33%" } });
  // A dark value cleared stays so while the other changes.
  const same = withValueOver(set, look, "dark", "tint-opacity", "");
  expect(withValueOver(same, look, "values", "tint-opacity", "80%").modes).toBeUndefined();
  // Taken away again, nothing is left; a dark value of one's own is.
  expect(withValueOver(set, look, "values", "tint-opacity", "")).toEqual(none);
  const mine = withValueOver(set, look, "dark", "tint-opacity", "10%");
  expect(withValueOver(mine, look, "values", "tint-opacity", "").modes).toEqual({
    dark: { "tint-opacity": "10%" },
  });
  expect(withValueOver(none, look, "values", "gap", "4px").modes).toBeUndefined();
});

const PILL: Theme = {
  theme: "pill",
  name: "Pill",
  description: "Grey pill cards.",
  values: { background: "grey", "tint-opacity": "65%", padding: "4px" },
  modes: { dark: { "tint-opacity": "33%" } },
};
const TILE: Theme = { theme: "tile", name: "Tile" };
const drawn = (theme: Theme, under?: Theme) =>
  [false, true].map((dark) => ({
    ...(under && themeVariables(under, dark)),
    ...themeVariables(theme, dark),
  }));

it("makes an add-on a look that draws the same, and back again with what it had set", () => {
  const addOn: Theme = {
    theme: "mine",
    name: "Mine",
    add_on: true,
    // The first as the look has it, brought in to be changed.
    values: { "tint-opacity": "65%", "title-size": "20px" },
    modes: { dark: { "tint-opacity": "33%" } },
  };
  const look = joined(addOn, PILL);
  expect(look.add_on).toBeUndefined();
  expect([look.theme, look.name, look.description]).toEqual(["mine", "Mine", undefined]);
  expect(drawn(look)).toEqual(drawn(addOn, PILL));
  const apart = takenApart(look, { tile: TILE, pill: PILL });
  expect(apart?.look).toBe("pill");
  expect(drawn(apart!.theme, PILL)).toEqual(drawn(look));
  // A description of its own goes with it, both ways.
  const described = joined({ ...addOn, description: "For the hall" }, PILL);
  expect(described.description).toBe("For the hall");
  expect(takenApart(described, { pill: PILL })?.theme.description).toBe("For the hall");
  // One value for both modes is in place of the look's for dark.
  const whole = joined({ ...addOn, modes: undefined } as Theme, PILL);
  expect(whole.modes).toBeUndefined();
});

it("counts the variables that were changed", () => {
  expect(changes(PILL, PILL)).toBe(0);
  const more = withValue(withValue(PILL, "dark", "padding", "9px"), "values", "padding", "8px");
  expect(changes(more, PILL)).toBe(1);
  expect(changes(withValue(more, "values", "title-size", "9px"), PILL)).toBe(2);
});

it("goes on the look it differs least from", () => {
  const looks = { tile: TILE, pill: PILL };
  const copy = withValue({ ...PILL, theme: "my_pill" }, "values", "padding", "9px");
  expect(takenApart(copy, looks)).toMatchObject({
    look: "pill",
    theme: { values: { padding: "9px" } },
  });
  expect(takenApart({ theme: "new", values: { padding: "9px" } }, looks)?.look).toBe("tile");
});
