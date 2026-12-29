import { describe, expect, it } from "vitest";
import { actionChoices, actionWords, describeActions } from "./action-words";

describe("a part's actions in words", () => {
  it("says what each action does", () => {
    expect(actionWords({ action: "toggle" })).toBe("Toggle");
    expect(actionWords({ action: "more-info" })).toBe("Details");
    expect(actionWords({ action: "navigate", navigation_path: "/lovelace/1" })).toBe(
      "Go to /lovelace/1",
    );
    expect(actionWords({ action: "perform-action", perform_action: "script.all_off" })).toBe(
      "Run all off",
    );
    const lamp = { action: "perform-action", perform_action: "light.turn_off" };
    expect(actionWords({ ...lamp, target: { entity_id: "light.a" } })).toBe("Turn off");
    expect(actionWords({ ...lamp, target: { area_id: "kitchen" } })).toBe("Turn off lights");
    expect(actionWords({ action: "perform-action", perform_action: "cover.open_cover" })).toBe(
      "Open cover",
    );
    expect(actionWords({ action: "run" })).toBe("Run");
    expect(actionWords({ action: "fire-dom-event" })).toBe("Custom action");
  });

  it("lists each gesture that does something, defaults included", () => {
    expect(actionChoices({ entity: "light.a", tap_action: { action: "toggle" } })).toEqual([
      { gesture: "tap", label: "Tap: Toggle" },
      { gesture: "hold", label: "Hold: Details" },
    ]);
    expect(actionChoices({ tap_action: { action: "none" } })).toEqual([]);
  });

  it("tells a screen reader about hold and double tap only", () => {
    expect(describeActions({ tap_action: { action: "toggle" } })).toBe("");
    expect(
      describeActions({
        entity: "light.a",
        tap_action: { action: "toggle" },
        double_tap_action: { action: "toggle" },
      }),
    ).toBe("Hold: Details. Double tap: Toggle. Shift+F10 lists the actions.");
  });
});
