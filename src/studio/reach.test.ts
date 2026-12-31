import { expect, it } from "vitest";
import { reachOf } from "./reach";

it.each([
  "https:/a.example/x.png",
  "https:a.example/x.png",
  "/\\a.example/x.png",
  "\\\\a.example/x.png",
  "ht\ttps://a.example/x.png",
  "/\n/a.example/x.png",
  "java\tscript:alert(1)",
  "#title { background: url(\\68 ttps://a.example/x.png) }",
  "#title { background: url('\\2f\\2f a.example/x.png') }",
])("lists an address written another way: %j", (image) => {
  expect(reachOf({ render: { image } }).addresses).not.toEqual([]);
});

it.each(["/local/a.png", "Lights: on\n/ off", "{{ x | regex_replace('\\\\d', '') }}", "\\d"])(
  "lists no address for %j",
  (text) => expect(reachOf({ render: { text } }).addresses).toEqual([]),
);

it("lists an action in capitals, and one that is not a name", () => {
  const tap = (perform_action: string) => ({ action: "perform-action", perform_action });
  expect(reachOf([tap("Lock.Unlock"), tap("lock. unlock")]).actions).toEqual([
    "Lock.Unlock",
    "lock. unlock",
  ]);
});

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
