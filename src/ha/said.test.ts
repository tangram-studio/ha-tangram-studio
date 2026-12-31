import { expect, test } from "vitest";
import { wordsIn } from "../tangram/words";
import { said } from "./said";
import type { Hass } from "./types";

const speaking = (language: string, known: Record<string, string> = {}) =>
  ({ locale: { language }, localize: (key: string) => known[key] ?? "" }) as unknown as Hass;

test("English stays as it is written", () => {
  expect(said(speaking("en-GB", { a: "Other" }), "Hold", "a")).toBe("Hold");
  expect(said(undefined, "Hold")).toBe("Hold");
});

test("another language has Home Assistant's word, or else the library's", async () => {
  await wordsIn("de");
  expect(said(speaking("de", { a: "Öffnen" }), "Open", "a")).toBe("Öffnen");
  expect(said(speaking("de"), "Hold", "a")).toBe("Halten");
  expect(said(speaking("tlh"), "Hold")).toBe("Hold");
});
