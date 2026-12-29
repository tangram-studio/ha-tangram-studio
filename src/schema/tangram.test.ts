import { expect, test } from "vitest";
import { inGroups, type Param } from "./tangram";

test("a form has the inputs of no group first, then each group's", () => {
  const params: Record<string, Param> = {
    one: { type: "string", group: "Words" },
    entity: { type: "entity" },
    many: { type: "string", group: "Words" },
    low: { type: "number", group: "Limits" },
  };
  expect(inGroups(params)).toEqual([
    { title: undefined, names: ["entity"] },
    { title: "Words", names: ["one", "many"] },
    { title: "Limits", names: ["low"] },
  ]);
});
