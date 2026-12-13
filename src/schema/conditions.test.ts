import { describe, expect, it } from "vitest";
import { oursOnly } from "./conditions";

describe("oursOnly", () => {
  it("finds the kinds Home Assistant's card visibility does not know, nested too", () => {
    expect(
      oursOnly([
        { condition: "state", entity: "light.a", state: "on" },
        {
          condition: "or",
          conditions: [{ condition: "available" }, { condition: "width", below: 300 }],
        },
        { condition: "not", conditions: [{ condition: "template", template: "{{ true }}" }] },
      ]),
    ).toEqual(["available", "width", "template"]);
  });

  it("finds none in Home Assistant's own, or none at all", () => {
    expect(oursOnly([{ condition: "screen", media_query: "(min-width: 768px)" }])).toEqual([]);
    expect(oursOnly(undefined)).toEqual([]);
  });
});
