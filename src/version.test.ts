import { expect, it } from "vitest";
import { definitionSchema } from "./schema/tangram";
import { readShared } from "./studio/share-themes";
import { docsFolder, tooNew } from "./version";

it.each([
  ["1.3", "1.2.9", true],
  ["1.10", "1.9.0", true],
  ["2.0", "1.9", true],
  ["1.3.1", "1.3.0", true],
  ["1.3", "1.3.0", false],
  ["1.3", "2.0.0", false],
  // An internal build of it has it.
  ["1.3", "1.3.0-beta.1", false],
  // A development build has everything.
  ["9.0", "0.0.0", false],
])("min_version %s in %s", (min_version, version, newer) => {
  expect(tooNew({ min_version }, version) !== undefined).toBe(newer);
});

it("asks nothing of what says no version", () => {
  expect([undefined, null, "a", {}].map((one) => tooNew(one, "1.0.0"))).toEqual(
    [1, 2, 3, 4].map(() => undefined),
  );
});

it("takes a version in quotes only, as 1.10 is a number like 1.1", () => {
  const read = (min_version: unknown) =>
    definitionSchema.safeParse({ tangram: "a", min_version, render: { type: "button" } });
  expect(read("1.10").success).toBe(true);
  expect(read(1.1).error?.issues[0]?.message).toContain("in quotes");
  expect("theme" in readShared({ theme: "a", min_version: "1.1" })).toBe(true);
});

it("knows the folder of the documentation", () => {
  expect(["0.0.0", "0.7.2", "1.4.0"].map(docsFolder)).toEqual(["", "0.7/", "1/"]);
});
