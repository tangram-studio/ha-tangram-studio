import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  COMPONENT_SCHEMA,
  commandsOptionsSchema,
  menuOptionsSchema,
  sliderOptionsSchema,
  stepperOptionsSchema,
} from "./components";
import { BLOCK_HELP, COMMON_HELP, COMPONENT_HELP, helpFor, helpText } from "./help";

/** The names of an object schema's options. */
const optionsOf = (schema: z.ZodType): string[] =>
  Object.keys((schema as unknown as { shape: Record<string, unknown> }).shape).filter(
    (name) => name !== "type",
  );

const every = [
  ...Object.entries(COMPONENT_SCHEMA).map(
    ([type, schema]) => [type, undefined, optionsOf(schema)] as const,
  ),
  ["button", "slider", optionsOf(sliderOptionsSchema)] as const,
  ["button", "menu", optionsOf(menuOptionsSchema)] as const,
  ["button", "stepper", optionsOf(stepperOptionsSchema)] as const,
  ["button", "commands", optionsOf(commandsOptionsSchema)] as const,
];

describe("what options do", () => {
  it.each(every)("is said for every option of %s %s", (type, block, options) => {
    expect(options.filter((name) => !helpFor(type, name, block))).toEqual([]);
  });

  it("is said for no option that is not there", () => {
    const extra = Object.entries(COMPONENT_HELP).flatMap(([type, help]) => {
      const known = optionsOf(COMPONENT_SCHEMA[type as keyof typeof COMPONENT_SCHEMA]);
      return Object.keys(help).filter((name) => !known.includes(name));
    });
    expect(extra).toEqual([]);
    for (const [, block, known] of every)
      if (block)
        expect(Object.keys(BLOCK_HELP[block]).filter((name) => !known.includes(name))).toEqual([]);
  });

  it("is short, a sentence, and plain enough for a form", () => {
    const all = [COMMON_HELP, ...Object.values(COMPONENT_HELP), ...Object.values(BLOCK_HELP)];
    for (const { text } of all.flatMap((options) => Object.values(options))) {
      expect(text.length, text).toBeLessThanOrEqual(105);
      expect(text, text).toMatch(/^[A-Z].*\.$/);
      expect(text, text).not.toMatch(/\]\(|\*\*/);
    }
    expect(helpText("slider", "hold_time")).not.toContain("`");
  });
});
