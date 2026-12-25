import { expect, it } from "vitest";
import { pasteSteps } from "./card-clipboard";

it("says where each Home Assistant offers the copied card", () => {
  const at = (version: string) => pasteSteps({ config: { version } });
  expect(at("2026.10.4")).toEqual({ tab: "By card", paste: "Paste from clipboard" });
  expect(at("2026.11.0")).toEqual({ paste: "Paste card" });
  expect(at("2027.1.0")).toEqual({ paste: "Paste card" });
  expect(pasteSteps(undefined)).toEqual({ paste: "Paste card" });
});
