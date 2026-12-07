import { describe, expect, it } from "vitest";
import { inputOf, inputProblem, pressCall, setValueCall } from "./input-model";

const entity = (entity_id: string, attributes: Record<string, unknown> = {}, state = "x") => ({
  entity_id,
  state,
  attributes,
  last_changed: "",
  last_updated: "",
});

describe("a row's box", () => {
  it("is there for text, and for numbers in box mode only", () => {
    expect(inputOf(entity("input_text.a", { min: 0, max: 10, mode: "password" }))).toEqual({
      kind: "text",
      min: 0,
      max: 10,
      password: true,
    });
    expect(inputOf(entity("text.a", { pattern: "[0-9]+" }))?.pattern).toBe("[0-9]+");
    expect(inputOf(entity("input_number.a", { mode: "slider" }))).toBeUndefined();
    expect(inputOf(entity("number.a", { mode: "box", min: 1, max: 5, step: 0.5 }))).toMatchObject({
      kind: "number",
      step: 0.5,
    });
    expect(inputOf(entity("sensor.a"))).toBeUndefined();
  });
  it("checks what was typed as Home Assistant would", () => {
    const text = inputOf(entity("input_text.a", { min: 2, max: 4, pattern: "[0-9]+" }))!;
    expect(inputProblem(text, "1")).toBe("must be at least 2 characters");
    expect(inputProblem(text, "12345")).toBe("must be at most 4 characters");
    expect(inputProblem(text, "ab")).toBe("does not match the pattern it must follow");
    expect(inputProblem(text, "12a")).toBeUndefined();
    const number = inputOf(entity("input_number.a", { mode: "box", min: 0, max: 10 }))!;
    expect(inputProblem(number, "")).toBe("must be a number");
    expect(inputProblem(number, "11")).toBe("must be at most 10");
    expect(setValueCall("input_number.a", number, " 4 ")).toEqual({
      domain: "input_number",
      service: "set_value",
      data: { entity_id: "input_number.a", value: 4 },
    });
  });
});

describe("a Press button", () => {
  it("presses a button or an input_button, and nothing else", () => {
    expect(pressCall("button.restart")).toEqual({
      domain: "button",
      service: "press",
      data: { entity_id: "button.restart" },
    });
    expect(pressCall("input_button.bell")?.domain).toBe("input_button");
    expect(pressCall("switch.x")).toBeUndefined();
    expect(pressCall(undefined)).toBeUndefined();
  });
});
