import { describe, expect, test } from "vitest";
import { conditionSchema } from "../schema/conditions";
import { COMPONENT_LEVEL } from "../schema/components";
import { checkComponent } from "../schema/check";
import { starter } from "../studio/draft";
import { optionGroups } from "./component-form";
import {
  CONDITION_KINDS,
  asKind,
  bound,
  changesText,
  editable,
  isSet,
  knowable,
  menuValues,
  moved,
  newCondition,
  oneOrMore,
  problemOf,
  restOf,
  setTarget,
  startOf,
  summary,
  targetsOf,
  unsetTarget,
  withEntry,
  withRest,
  withValues,
} from "./conditions-model";

const name = (id: string) => id;

describe.each(CONDITION_KINDS)("%s", (kind) => {
  test("is valid as soon as it is added, and after a change of kind", () => {
    expect(conditionSchema.safeParse(newCondition(kind)).success).toBe(true);
    expect(editable(newCondition(kind))).toBe(true);
    for (const other of CONDITION_KINDS) {
      const from = { ...newCondition(other), ...(other === "state" && { entity: "light.a" }) };
      expect(conditionSchema.safeParse(asKind(from, kind)).success).toBe(true);
    }
    expect(summary(newCondition(kind), name)).not.toBe("");
  });
});

test("a change of kind keeps the entity, the attribute and inner conditions", () => {
  expect(
    asKind({ condition: "state", entity: "a.b", attribute: "x", state: "on" }, "numeric_state"),
  ).toEqual({ condition: "numeric_state", entity: "a.b", attribute: "x", above: 0 });
  const inner = [{ condition: "available" }];
  expect(asKind({ condition: "and", conditions: inner }, "not").conditions).toBe(inner);
});

test("summaries", () => {
  expect(summary({ condition: "state", entity: "a.b", state: ["x", "y"] }, name)).toBe(
    "a.b is x or y",
  );
  expect(
    summary({ condition: "numeric_state", above: { $param: "low" }, attribute: "t" }, name),
  ).toBe("Its entity › t above {low}");
  expect(summary({ $param: "x" }, name)).toBe("Condition");
  const filter = { domain: "light", state: "on" };
  expect(summary({ condition: "count", filter }, name)).toBe("Any light that is on");
  expect(summary({ condition: "count", filter, below: 1 }, name)).toBe("No light that is on");
  expect(summary({ condition: "count", filter, above: 2 }, name)).toBe(
    "More than 2: light that is on",
  );
});

test("problems and what can be told", () => {
  expect(problemOf({ condition: "state" })).toContain("needs state");
  expect(problemOf({ condition: "state", entity: { $param: "e" }, state: "on" })).toBeUndefined();
  expect(knowable({ condition: "state", entity: "a.b", state: "on" })).toBe(true);
  expect(knowable({ condition: "not", conditions: [newCondition("template")] })).toBe(false);
});

test.each([
  ["1", 1],
  ["-2.5", -2.5],
  ["1.", "1."],
  ["1.50", "1.50"],
  ["sensor.a", "sensor.a"],
  ["", undefined],
])("bound %j", (text, value) => expect(bound(text)).toBe(value));

test("one or more", () => {
  expect(oneOrMore(["a"])).toBe("a");
  expect(oneOrMore(["a", "b"])).toEqual(["a", "b"]);
  expect(oneOrMore([])).toBeUndefined();
});

test("moving stays inside the list", () => {
  expect(moved([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
  expect(moved([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
});

describe.each(Object.keys(COMPONENT_LEVEL))("options of a %s", (type) => {
  const node = starter(type, "light.a");
  const targets = targetsOf(optionGroups(type, "light.a"));

  test("each can be chosen, shows up, and can be taken out again", () => {
    for (const target of targets) {
      const start = startOf(node, target);
      if (start === undefined) continue;
      const set = setTarget({}, target, start);
      expect([target.key, isSet(set, target)]).toEqual([target.key, true]);
      expect(restOf(set, targets)).toEqual({});
      expect(unsetTarget(set, target)).toEqual({});
    }
  });

  test("toggles start as a change that is valid", () => {
    // A tab's cards are its tabs card's: it has no `when` of its own.
    if (type === "tab") return;
    for (const target of targets) {
      if (!("boolean" in (target.field.selector ?? {}))) continue;
      const set = setTarget({}, target, startOf(node, target));
      const config = { ...node, when: [{ if: { condition: "available" }, set }] };
      const before = checkComponent(node);
      // A block that is turned on may need more, such as a menu without a list.
      if (target.block) continue;
      expect([target.key, checkComponent(config)]).toEqual([target.key, before]);
    }
  });
});

test("what comes by itself is said in a condition", () => {
  const [target] = targetsOf(optionGroups("button", "light.a")).filter(
    (t) => t.key === "show_icon",
  );
  expect(setTarget({}, target!, true)).toEqual({ show_icon: true });
});

test("other options are kept apart and put back", () => {
  const targets = targetsOf(optionGroups("button", "light.a"));
  const set = { color: "red", sub_buttons: [], slider: { odd: 1, min: 2 }, subtitle: false };
  const rest = restOf(set, targets);
  expect(rest).toEqual({ sub_buttons: [], slider: { odd: 1 } });
  expect(withRest(set, targets, rest)).toEqual(set);
  expect(withRest(set, targets, {})).toEqual({
    color: "red",
    slider: { min: 2 },
    subtitle: false,
  });
});

describe("menus", () => {
  const offered = ["a", "b", "c"];
  test("all of it, in its order, needs no options", () => {
    const values = menuValues({}, offered);
    expect(values.every((item) => item.shown)).toBe(true);
    expect(withValues({ options: ["a"] }, values, offered)).toEqual({});
  });
  test("some of it, in an order", () => {
    const values = menuValues({ options: ["c", "x", "a"] }, offered);
    expect(values.map(({ value, shown, extra }) => [value, shown, extra])).toEqual([
      ["c", true, false],
      ["x", true, true],
      ["a", true, false],
      ["b", false, false],
    ]);
    expect(withValues({}, values, offered)).toEqual({ options: ["c", "x", "a"] });
  });
  test("labels come and go", () => {
    const menu = withEntry({}, "labels", "a", "A");
    expect(menu).toEqual({ labels: { a: "A" } });
    expect(withEntry(menu, "labels", "a", "")).toEqual({});
  });
  test("an unknown entity offers nothing to show", () => {
    expect(menuValues({ labels: { a: "A" } }, [])).toEqual([
      { value: "a", shown: false, extra: true },
    ]);
  });
});

describe("what a rule changes, in words", () => {
  const targets = targetsOf(optionGroups("button", undefined, []));
  test("names each option with its value, and a block's with the block", () => {
    const text = changesText(
      { layout: "vertical", slider: { direction: "up" }, tint: false },
      targets,
    );
    expect(text).toContain("Layout: Vertical");
    expect(text).toMatch(/› Direction: Up/);
    expect(text).toMatch(/Tint[^,]*: off/);
    expect(changesText({}, targets)).toBe("Changes nothing yet");
  });
});
