import { describe, expect, it } from "vitest";
import { notForHa, toHa } from "./ha-conditions";

describe("Home Assistant's conditions editor", () => {
  it.each([
    [[]],
    [[{ condition: "state", entity: "light.a", state: "on" }]],
    [[{ condition: "state", entity_id: "light.a", state: "on", for: "00:05:00" }]],
    [[{ condition: "sun", after: "sunset" }]],
    [[{ condition: "screen", media_query: "(min-width: 768px)" }]],
    [[{ condition: "template", template: "{{ is_state('light.a', 'on') }}" }]],
    // Home Assistant's editor keeps what it does not know as YAML.
    [[{ condition: "width", above: 300 }]],
  ])("edits %j", (conditions) => expect(notForHa(conditions)).toBeUndefined());

  it.each([
    [{ condition: "state", entity: "light.a" }, "not a list"],
    [
      [{ condition: "state", entity: { $param: "light" }, state: "on" }],
      "a parameter gives a value",
    ],
    [[{ condition: "state", state: "on" }], "a condition is about the part's own entity"],
    [
      [{ condition: "or", conditions: [{ condition: "numeric_state", above: 3 }] }],
      "a condition is about the part's own entity",
    ],
    [
      [{ condition: "template", template: "{{ is_state(entity, 'on') }}" }],
      "a template reads the part's entity",
    ],
  ])("leaves %j to this library's editor", (conditions, why) =>
    expect(notForHa(conditions)).toBe(why),
  );

  it("gives this library's templates in Home Assistant's format, and nothing else changed", () => {
    const state = { condition: "state", entity: "light.a", state: "on" };
    expect(
      toHa([
        state,
        { condition: "not", conditions: [{ condition: "template", template: "{{ x }}" }] },
      ]),
    ).toEqual([
      state,
      { condition: "not", conditions: [{ condition: "template", value_template: "{{ x }}" }] },
    ]);
  });
});
