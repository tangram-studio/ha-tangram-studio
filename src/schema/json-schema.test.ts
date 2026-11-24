import { expect, it } from "vitest";
import { z } from "zod";
import { componentSchema } from "./components";
import { definitionSchema } from "./tangram";

// Editors will complete and check YAML from these; fail early if a schema can't be exported.
it.each([
  ["component", componentSchema],
  ["tangram", definitionSchema],
])("exports the %s schema as JSON Schema", (_name, schema) => {
  const json = z.toJSONSchema(schema, { io: "input" });
  expect(json).toHaveProperty("$schema");
  expect(JSON.stringify(json).length).toBeGreaterThan(500);
});
