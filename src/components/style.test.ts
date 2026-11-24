import { expect, it } from "vitest";
import { resolveComponent, resolveInstance } from "../tangram/resolve";
import { cssColor, styleVariables } from "./style";

it("turns a style block into variables, keeping zero", () => {
  expect(styleVariables({ border_radius: 0, background: "deep-purple" })).toEqual({
    "--tangram-border-radius": "0px",
    "--tangram-background": "var(--deep-purple-color)",
  });
  expect(styleVariables(undefined)).toEqual({});
  expect(cssColor("#ff0000")).toBe("#ff0000");
});

it("rejects unknown and out of range style options", () => {
  const button = (style: unknown) => resolveComponent({ type: "button", style }, {}).ok;
  expect(button({ border_radius: 4 })).toBe(true);
  expect(button({ border_radius: -1 })).toBe(false);
  expect(button({ border_radius: "4px" })).toBe(false);
  expect(button({ radius: 4 })).toBe(false);
});

it("lets a tangram expose a style option as a parameter", () => {
  const definition = {
    tangram: "a",
    level: "card",
    params: { radius: { type: "number" } },
    render: { type: "button", style: { border_radius: { $param: "radius" } } },
  };
  const registry = { a: { file: "a.yaml", definition } };
  expect(resolveInstance({ tangram: "a", params: { radius: 3 } }, registry)).toMatchObject({
    ok: true,
    config: { style: { border_radius: 3 } },
  });
  expect(resolveInstance({ tangram: "a" }, registry)).toMatchObject({ config: { style: {} } });
});
