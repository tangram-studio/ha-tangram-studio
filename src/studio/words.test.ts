import { expect, it } from "vitest";
import { finds, KIND_WORDS, OPTION_WORDS } from "./words";

it("finds an option by what it does", () => {
  expect(finds("dim", "Slider", OPTION_WORDS)).toBe(true);
  expect(finds("hide when", "Hidden", OPTION_WORDS)).toBe(true);
  expect(finds("press", "Tap action", OPTION_WORDS)).toBe(true);
  // From the start of a word, so not in "background".
  expect(finds("round", "Artwork background", OPTION_WORDS)).toBe(false);
  expect(finds("round", "Border radius", OPTION_WORDS)).toBe(true);
  expect(finds("bor ra", "Border radius", OPTION_WORDS)).toBe(true);
});

it("finds a tangram by its kind of entity", () => {
  expect(finds("temperature", "my_card climate", KIND_WORDS)).toBe(true);
  expect(finds("turn off everything", "Switches them all off", KIND_WORDS)).toBe(true);
  expect(finds("kitchen", "light Bed Light", KIND_WORDS)).toBe(false);
  expect(finds("", "anything", KIND_WORDS)).toBe(true);
  expect(finds("on", "On the card", KIND_WORDS)).toBe(true);
});
