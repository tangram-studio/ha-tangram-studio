import { describe, expect, test } from "vitest";
import { useSteps, useYaml } from "./use-model";

describe("use on a dashboard", () => {
  const instance = {
    type: "custom:tangram-card",
    tangram: "lamp",
    params: { light: "light.a" },
    slots: {},
  };

  test("a card-level tangram is a Tangram card, without empty slots", () => {
    expect(useYaml("card", instance)).toBe(
      "type: custom:tangram-card\ntangram: lamp\nparams:\n  light: light.a\n",
    );
  });

  test("a section-level one is a section's strategy", () => {
    expect(useYaml("section", { ...instance, tangram: "room", params: {} })).toBe(
      "strategy:\n  type: custom:tangram\n  tangram: room\n",
    );
  });

  test("a primitive is a part", () => {
    expect(useYaml("primitive", instance)).toBe(
      "type: tangram\ntangram: lamp\nparams:\n  light: light.a\n",
    );
  });

  test("the steps name the tangram's entry in the card picker", () => {
    expect(useSteps("card", "lamp")[0]).toContain("Tangram: lamp");
    expect(useSteps("section", "hall")[0]).toContain("Tangram: hall");
    expect(useSteps("card", "std_light")[0]).toContain("Tangram, then choose std_light");
  });
});
