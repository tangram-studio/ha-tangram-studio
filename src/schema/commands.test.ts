import { describe, expect, it } from "vitest";
import { COMMAND_LOOKS, commandButtons } from "../components/command-buttons";
import { buttonSchema } from "./components";
import { mostCommands, shownCommands } from "./commands";

const entity = (entity_id: string, state: string, attributes: Record<string, unknown> = {}) => ({
  entity_id,
  state,
  attributes,
  last_changed: "",
  last_updated: "",
});
const names = (shown: { name: string }[]) => shown.map((c) => c.name);
const idle = (shown: { name: string; idle: boolean }[]) =>
  shown.filter((c) => c.idle).map((c) => c.name);

describe("shownCommands", () => {
  it("offers what a cover supports, and knows which would do nothing", () => {
    // Open, close and stop (1 + 2 + 8), no tilt.
    const open = entity("cover.c", "open", { supported_features: 11, current_position: 100 });
    expect(names(shownCommands(open))).toEqual(["open", "stop", "close"]);
    expect(idle(shownCommands(open))).toEqual(["open"]);
    const closed = entity("cover.c", "closed", { supported_features: 11 });
    expect(idle(shownCommands(closed))).toEqual(["close"]);
    const halfway = entity("cover.c", "open", { supported_features: 11, current_position: 40 });
    expect(idle(shownCommands(halfway))).toEqual([]);
  });
  it("keeps the order asked for and leaves out what is not supported", () => {
    const cover = entity("cover.c", "open", { supported_features: 3 });
    expect(names(shownCommands(cover, ["close", "stop", "open"]))).toEqual(["close", "open"]);
  });
  it("makes every command idle while the entity has no value", () => {
    const lock = entity("lock.l", "unavailable", { supported_features: 1 });
    expect(idle(shownCommands(lock))).toEqual(["lock", "unlock", "open"]);
  });
  it("shows a switched command as pressed", () => {
    const fan = entity("fan.f", "on", { supported_features: 6, oscillating: true });
    const shown = shownCommands(fan);
    expect(shown.map((c) => [c.name, c.pressed])).toEqual([
      ["oscillate", true],
      ["direction", false],
    ]);
  });
  it("covers media players", () => {
    const playing = entity("media_player.m", "playing", {
      supported_features: 1 | 16 | 32 | 8 | 128 | 256,
      is_volume_muted: true,
    });
    const shown = shownCommands(playing);
    expect(shown.map((c) => c.name)).toEqual(["previous", "play_pause", "next", "mute", "power"]);
    expect(shown.find((c) => c.name === "play_pause")!.command.iconFor!(playing)).toBe("mdi:pause");
    const mute = shown.find((c) => c.name === "mute")!;
    expect(mute.pressed).toBe(true);
    expect(mute.command.data!(playing)).toEqual({ is_volume_muted: false });
    const off = shownCommands(
      entity("media_player.m", "off", { supported_features: 1 | 16 | 256 }),
    );
    // Off, all of them, so that the card keeps its height; only power can be pressed.
    expect(off.map((c) => [c.name, c.idle, c.pressed])).toEqual([
      ["previous", true, false],
      ["play_pause", true, false],
      ["power", false, false],
    ]);
    expect(shown.find((c) => c.name === "power")!.pressed).toBe(false);
    expect(shown.filter((c) => c.command.main).map((c) => c.name)).toEqual(["play_pause"]);
    const gone = entity("media_player.m", "unavailable", { supported_features: 1 | 16 | 256 });
    expect(shownCommands(gone).map((c) => c.idle)).toEqual([true, true, true]);
  });
  it("covers vacuum states", () => {
    const docked = entity("vacuum.v", "docked", { supported_features: 8192 | 4 | 16 });
    expect(names(shownCommands(docked))).toEqual(["start", "pause", "return_to_base"]);
    expect(idle(shownCommands(docked))).toEqual(["pause", "return_to_base"]);
  });
});

describe("commandButtons", () => {
  it("are sub-buttons that call the service", () => {
    const fan = entity("fan.f", "on", { supported_features: 2, oscillating: true });
    const [button] = commandButtons({ entity: "fan.f", commands: {} }, fan);
    expect(button).toMatchObject({
      entity: "fan.f",
      icon: "mdi:arrow-oscillating",
      tint: true,
      tap_action: {
        action: "perform-action",
        perform_action: "fan.oscillate",
        target: { entity_id: "fan.f" },
        data: { oscillating: false },
      },
    });
    expect(commandButtons({ entity: "fan.f", commands: { enabled: false } }, fan)).toEqual([]);
    expect(
      commandButtons({ entity: "fan.f", commands: { icons: { oscillate: "mdi:fan" } } }, fan)[0]
        ?.icon,
    ).toBe("mdi:fan");
    expect(COMMAND_LOOKS.get(button!)).toBeUndefined();
  });
  it("draw a media player's buttons as Bubble Card's", () => {
    const playing = entity("media_player.m", "playing", { supported_features: 1 | 16 | 32 | 256 });
    const buttons = commandButtons(
      { entity: "media_player.m", commands: { buttons: ["power", "previous", "play_pause"] } },
      playing,
    );
    expect(buttons.map((b) => COMMAND_LOOKS.get(b))).toEqual(["plain", "plain", "main"]);
    const [power, previous, main] = buttons;
    expect(power!.background).toContain("transparent");
    // Painted in the text colour, as on Bubble Card (HA-2).
    expect(power!.color).toContain("--primary-text-color");
    expect(previous).toMatchObject({ state_color: false, color: "currentColor" });
    expect(main).toMatchObject({ width: 42, style: { sub_height: 42 }, state_color: false });
    const off = entity("media_player.m", "off", { supported_features: 256 });
    const [powerOff] = commandButtons({ entity: "media_player.m", commands: {} }, off);
    expect(powerOff!.color).toBe("currentColor");
  });
});

describe("the commands option", () => {
  const parse = (entity: string | undefined, commands: object) =>
    buttonSchema.safeParse({ type: "button", ...(entity && { entity }), commands }).success;
  it("accepts commands of the entity's domain only", () => {
    expect(parse("cover.c", { buttons: ["open", "close"], position: "bottom" })).toBe(true);
    expect(parse("light.l", { buttons: ["open"] })).toBe(false);
    expect(parse("cover.c", { icons: { lock: "mdi:lock" } })).toBe(false);
    expect(parse(undefined, {})).toBe(false);
    expect(parse(undefined, { enabled: false })).toBe(true);
  });
});

describe("mostCommands", () => {
  const player = (state: string) => ({
    entity_id: "media_player.tv",
    state,
    attributes: { supported_features: 21437 },
    last_changed: "",
    last_updated: "",
  });
  it("counts what a state could show, whatever the state now", () => {
    const asked = ["power", "previous", "next", "volume", "play_pause"];
    expect(mostCommands(player("off"), asked)).toBe(shownCommands(player("off"), asked).length);
    expect(mostCommands(player("off"), asked)).toBe(shownCommands(player("playing"), asked).length);
  });
});

describe("a lock's buttons", () => {
  const lock = entity("lock.a", "locked", { supported_features: 1, friendly_name: "Front door" });
  const asked = (config: object) =>
    Object.fromEntries(
      commandButtons({ entity: "lock.a", commands: {}, ...config }, lock).map((one) => [
        one.name,
        one.tap_action?.confirmation,
      ]),
    );
  it("ask before they let somebody in, by the name on the card", () => {
    expect(asked({})).toEqual({
      Lock: undefined,
      Unlock: { text: "Unlock Front door?" },
      Open: { text: "Open Front door?" },
    });
    expect(asked({ name: "Shed" }).Unlock).toEqual({ text: "Unlock Shed?" });
  });
  it("do not with `confirm_unlock: false`, and ask in their own words", () => {
    expect(asked({ confirm_unlock: false }).Unlock).toBeUndefined();
    expect(asked({ confirm_unlock: { text: "Sure?" } }).Unlock).toEqual({ text: "Sure?" });
  });
});
