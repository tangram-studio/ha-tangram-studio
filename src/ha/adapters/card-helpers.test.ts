import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createCard, type Made } from "./card-helpers";

const page: { loadCardHelpers?: () => Promise<unknown> } = {};
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", page);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  delete page.loadCardHelpers;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("waits for Home Assistant's card helpers, which a page may bring after the cards", async () => {
  const card = {} as Made;
  const made = createCard({ type: "tile" });
  await vi.advanceTimersByTimeAsync(800);
  page.loadCardHelpers = () => Promise.resolve({ createCardElement: () => card });
  await vi.advanceTimersByTimeAsync(100);
  expect(await made).toBe(card);
});

it("gives up in the end, where there are none", async () => {
  const made = createCard({ type: "tile" });
  await vi.advanceTimersByTimeAsync(6000);
  expect(await made).toBeUndefined();
});
