import { describe, expect, it } from "vitest";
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

it("takes a heading's padding as one number, or as lengths in CSS order", () => {
  expect(styleVariables({ heading_padding: 12 })).toEqual({ "--tangram-heading-padding": "12px" });
  expect(styleVariables({ heading_padding: "24 16px 16" })).toEqual({
    "--tangram-heading-padding": "24px 16px 16px",
  });
  const group = (heading_padding: unknown) =>
    resolveComponent({ type: "group", cards: [], style: { heading_padding } }, {}).ok;
  expect(group("24px 16px")).toBe(true);
  expect(group("1em")).toBe(false);
  expect(group("1 2 3 4 5")).toBe(false);
});

it("takes padding as lengths in CSS order, giving each side for what reads one", () => {
  expect(styleVariables({ padding: "16  16 13" })).toEqual({
    "--tangram-padding": "16px 16px 13px",
    "--tgs-padding-top": "16px",
    "--tgs-padding-right": "16px",
    "--tgs-padding-bottom": "13px",
    "--tgs-padding-left": "16px",
  });
  expect(styleVariables({ padding: 12 })["--tgs-padding-left"]).toBe("12px");
  const button = (padding: unknown) =>
    resolveComponent({ type: "button", style: { padding } }, {}).ok;
  expect(button("16 16 13")).toBe(true);
  expect(button("1 2 3 4 5")).toBe(false);
});

it("takes italic titles and bullets in a style block", () => {
  expect(styleVariables({ title_style: "italic", bullet_size: 10, bullet_color: "red" })).toEqual({
    "--tangram-title-style": "italic",
    "--tangram-bullet-size": "10px",
    "--tangram-bullet-color": "var(--red-color)",
  });
  const button = (style: unknown) => resolveComponent({ type: "button", style }, {}).ok;
  expect(button({ subtitle_style: "oblique" })).toBe(false);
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

describe("a style parameter", () => {
  const inner = {
    tangram: "inner",
    level: "card",
    params: { style: { type: "style", default: { padding: 4, border_radius: 8 } } },
    render: { type: "button", style: { $param: "style" } },
  };
  const outer = {
    tangram: "outer",
    level: "card",
    params: {
      style: {
        type: "style",
        default: { border_radius: 2 },
        options: ["border_radius", "icon_size"],
      },
    },
    render: { type: "tangram", tangram: "inner", params: { style: { $param: "style" } } },
  };
  const registry = Object.fromEntries(
    [inner, outer].map((d) => [d.tangram, { file: `${d.tangram}.yaml`, definition: d }]),
  );
  const style = (tangram: string, value?: object) => {
    const instance = { tangram, ...(value && { params: { style: value } }) };
    const result = resolveInstance(instance, registry);
    return result.ok && result.config.type === "button" ? result.config.style : result;
  };

  it("is overridden option by option at every level", () => {
    expect(style("inner")).toEqual({ padding: 4, border_radius: 8 });
    expect(style("inner", { padding: 0 })).toEqual({ padding: 0, border_radius: 8 });
    expect(style("outer")).toEqual({ padding: 4, border_radius: 2 });
    expect(style("outer", { icon_size: 9 })).toEqual({
      padding: 4,
      border_radius: 2,
      icon_size: 9,
    });
  });

  it("refuses options it does not offer or that do not exist", () => {
    expect(style("outer", { padding: 1 })).toMatchObject({ ok: false });
    expect(style("inner", { nope: 1 })).toMatchObject({ ok: false });
  });
});

it("checks a slider's control against its entity", () => {
  const ok = (entity: string, slider: object) =>
    resolveComponent({ type: "button", entity, slider }, {}).ok;
  expect(ok("light.a", { control: "hue" })).toBe(true);
  expect(ok("cover.a", { control: "hue" })).toBe(false);
  expect(ok("light.a", { min: 5, max: 5 })).toBe(false);
});

it("checks sub-button sliders too, and lets swipe keep every action", () => {
  const hold_action = { action: "more-info" };
  const ok = (slider: object) =>
    resolveComponent(
      { type: "button", sub_buttons: [{ entity: "light.a", slider, hold_action }] },
      {},
    ).ok;
  expect(ok({})).toBe(false);
  expect(ok({ activation: "swipe" })).toBe(true);
});
