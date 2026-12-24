import { expect, it } from "vitest";
import { reachOf } from "./reach";

it("says what a tangram does besides showing entities", () => {
  const reach = reachOf({
    tangram: "a",
    params: { picture: { type: "string", default: "https://pictures.example/a.png" } },
    render: {
      type: "button",
      title: { template: "{{ states('sensor.a') }}" },
      tap_action: { action: "perform-action", perform_action: "lock.unlock" },
      hold_action: { action: "url", url_path: "//other.example/x" },
      sub_buttons: [
        { type: "ha_card", card: { type: "custom:x", cards: [{ type: "markdown" }] } },
        { tap_action: { action: "perform-action", perform_action: { $param: "which" } } },
        { tap_action: { action: "navigate", navigation_path: "/lovelace/0" } },
      ],
    },
    variants: { A: { slots: { x: [{ image: "data:image/svg+xml,<svg xmlns='http://w3'/>" }] } } },
  });
  expect(reach).toEqual({
    actions: ["lock.unlock", "one it is given"],
    addresses: ["//other.example/x", "https://pictures.example/a.png"],
    templates: ["{{ states('sensor.a') }}"],
    cards: ["custom:x", "markdown"],
  });
  const plain = reachOf({
    tangram: "b",
    render: { type: "button", tap_action: { action: "toggle" } },
  });
  expect(Object.values(plain).flat()).toEqual([]);
});
