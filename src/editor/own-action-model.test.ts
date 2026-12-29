import { expect, test } from "vitest";
import { isOwnAction, ownActionWords } from "./own-action-model";

test("this library's own actions are known, and said in words", () => {
  expect(isOwnAction({ action: "popup", tangram: "std_room" })).toBe(true);
  expect(isOwnAction({ action: "run" })).toBe(true);
  expect(isOwnAction({ action: "perform-action", target: { filter: { domain: "light" } } })).toBe(
    true,
  );
  expect(isOwnAction({ action: "toggle" })).toBe(false);
  expect(isOwnAction({ action: "perform-action", target: { entity_id: "light.a" } })).toBe(false);
  expect(ownActionWords({ action: "popup", tangram: "std_room" })).toBe("Opens a pop-up: room");
  expect(ownActionWords({ action: "popup", popup: "#kitchen" })).toBe("Opens a pop-up: kitchen");
});
