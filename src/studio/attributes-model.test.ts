import { expect, it } from "vitest";
import { attributeField, shownIn, takenFrom, valueOf } from "./attributes-model";

it("reads a typed value as what it says, unless the entity has a text there", () => {
  expect(valueOf("12")).toBe(12);
  expect(valueOf("2.50")).toBe("2.50");
  expect(valueOf("true")).toBe(true);
  expect(valueOf("Kitchen")).toBe("Kitchen");
  expect(valueOf("12", "11")).toBe("12");
});

it("shows every value in a field, and gives it back unchanged", () => {
  for (const value of [21.5, "Warm", true, ["Relax", "Read"], [0, 255], null, { a: 1 }, [{ b: 2 }]])
    expect(takenFrom(shownIn(value), value)).toEqual(value ?? "");
  expect(attributeField([1, 2]).selector).toEqual({ text: { multiple: true } });
  expect(attributeField(3).selector).toEqual({ text: {} });
  expect(attributeField(false).selector).toHaveProperty("select");
});
