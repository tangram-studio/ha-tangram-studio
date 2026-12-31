import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Hass } from "../ha/types";
import {
  ANIMATIONS,
  APPEAR_ANIMATIONS,
  CHANGE_ANIMATIONS,
  COMPONENT_SCHEMA,
  ICON_ANIMATIONS,
  STILL,
} from "../schema/components";
import { always, changed, Motion, onAppear, onChange, rolling } from "./motion";

const hassOf = (states: Record<string, string>) =>
  ({
    states: Object.fromEntries(
      Object.entries(states).map(([entity_id, state]) => [
        entity_id,
        { entity_id, state, attributes: {} },
      ]),
    ),
  }) as unknown as Hass;

describe("the movements", () => {
  it("draw every value but none, and leave a roll to the texts", () => {
    for (const kind of ANIMATIONS) expect(!!always(kind)).toBe(kind !== "none");
    for (const kind of APPEAR_ANIMATIONS) expect(!!onAppear(kind)).toBe(kind !== "none");
    for (const kind of CHANGE_ANIMATIONS)
      expect(!!onChange(kind)).toBe(kind !== "none" && kind !== "roll");
  });

  it("shine around a card, and in the shape of a text", () => {
    expect(always("glow")!.frames[0]).toHaveProperty("boxShadow");
    expect(always("glow", true)!.frames[0]).toHaveProperty("filter");
  });

  it("end where they began, so that nothing jumps when they start again", () => {
    for (const kind of ["pulse", "shake", "glow", "float"] as const) {
      const { frames } = always(kind)!;
      expect({ ...frames.at(-1), offset: 0 }).toEqual({ ...frames[0], offset: 0 });
    }
  });

  it("roll up for more and down for less, in either way of writing a number", () => {
    const from = (before: string, after: string) => rolling(before, after).frames[0]!.transform;
    expect(from("21.5 °C", "22 °C")).toBe("translateY(80%)");
    expect(from("21,5 °C", "21,4 °C")).toBe("translateY(-80%)");
    expect(from("-3 °C", "-5 °C")).toBe("translateY(-80%)");
    expect(from("open", "closed")).toBe("translateY(80%)");
  });

  it("read a number as the user writes it: a thousand is more than 999", () => {
    const up = (before: string, after: string, locale?: object) =>
      rolling(before, after, locale as Hass["locale"]).frames[0]!.transform === "translateY(80%)";
    const en = { language: "en" };
    const de = { language: "de" };
    for (const [locale, thousand, decimals] of [
      [en, "1,234 W", "1.234 W"],
      [de, "1.234 W", "1,234 W"],
      [{ language: "en", number_format: "decimal_comma" }, "1.234 W", "1,234 W"],
      [{ language: "de", number_format: "comma_decimal" }, "1,234 W", "1.234 W"],
      [{ language: "en", number_format: "space_comma" }, "1\u202f234 W", "1,234 W"],
      [{ language: "en", number_format: "quote_decimal" }, "1\u2019234 W", "1.234 W"],
    ] as const) {
      expect(up("999 W", thousand, locale), thousand).toBe(true);
      expect(up(thousand, "999 W", locale), thousand).toBe(false);
      expect(up("999 W", decimals, locale), decimals).toBe(false);
    }
    // One in a name is no reading, and a minus may be the typographic one.
    expect(up("Room 2: 21 °C", "Room 2: 20 °C", en)).toBe(false);
    expect(up("\u22125 °C", "\u22123 °C", en)).toBe(true);
  });

  it("are options of every type but those that have nothing of their own to move", () => {
    for (const [type, schema] of Object.entries(COMPONENT_SCHEMA)) {
      const shape = (schema as unknown as { shape: object }).shape;
      for (const option of ["animation", "change_animation", "appear_animation"])
        expect(option in shape, `${type}: ${option}`).toBe(!STILL.has(type));
    }
  });

  it("of an icon are drawn by its own style", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const css = readFileSync(join(__dirname, "icon.ts"), "utf8");
    for (const kind of ICON_ANIMATIONS)
      if (kind !== "none") expect(css).toContain(`animation: tgs-${kind} `);
  });
});

describe("a change", () => {
  it("is one of the state, not a first state, nor going away and coming back", () => {
    const ids = ["light.a"];
    expect(changed(hassOf({ "light.a": "off" }), hassOf({ "light.a": "on" }), ids)).toBe(true);
    expect(changed(hassOf({ "light.a": "on" }), hassOf({ "light.a": "on" }), ids)).toBe(false);
    expect(changed(hassOf({ "light.b": "off" }), hassOf({ "light.b": "on" }), ids)).toBe(false);
    expect(changed(undefined, hassOf({ "light.a": "on" }), ids)).toBe(false);
    for (const state of ["unavailable", "unknown"]) {
      expect(changed(hassOf({ "light.a": state }), hassOf({ "light.a": "on" }), ids)).toBe(false);
      expect(changed(hassOf({ "light.a": "on" }), hassOf({ "light.a": state }), ids)).toBe(false);
    }
  });
});

describe("a part that comes and goes", () => {
  let now = 0;
  let made: {
    onfinish?: () => void;
    cancel: () => void;
    playbackRate: number;
    options: { direction?: string };
  }[] = [];
  const host = () =>
    ({
      isConnected: true,
      style: { setProperty: () => undefined, removeProperty: () => undefined },
      animate: (_: unknown, options: object) => {
        const motion = { cancel: vi.fn(), options, playbackRate: 1 };
        made.push(motion);
        return motion;
      },
    }) as unknown as HTMLElement;
  const motionOf = () => {
    const element = host();
    const motion = new Motion(element, () => element);
    motion.connected();
    return motion;
  };

  beforeEach(() => {
    now = 0;
    made = [];
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "2" }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("does so at once as the page opens", () => {
    const motion = motionOf();
    motion.come("fade");
    expect(motion.go("fade", () => undefined)).toBe(false);
    expect(made).toHaveLength(0);
  });

  it("is gone once it has faded, as fast as the theme says", () => {
    const motion = motionOf();
    now = 5000;
    const gone = vi.fn();
    expect(motion.go("fade", gone)).toBe(true);
    expect(gone).not.toHaveBeenCalled();
    expect(made[0]!.options).toMatchObject({ direction: "reverse", duration: 250 });
    expect(made[0]!.playbackRate).toBe(2);
    made[0]!.onfinish!();
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it("stays when it is wanted again on its way out", () => {
    const motion = motionOf();
    now = 5000;
    motion.go("fade", () => undefined);
    motion.stay();
    expect(made[0]!.cancel).toHaveBeenCalled();
  });

  it("goes on at a new speed, without starting again", () => {
    let speed = "1";
    vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => speed }));
    const motion = motionOf();
    const config = { type: "button", animation: "float" };
    motion.drawn(config, hassOf({}), false);
    speed = "2";
    motion.drawn(config, hassOf({}), false);
    expect(made.map((one) => one.playbackRate)).toEqual([2]);
    motion.disconnected();
  });

  it("goes at once with no movement set", () => {
    const motion = motionOf();
    now = 5000;
    expect(motion.go(undefined, () => undefined)).toBe(false);
    expect(motion.go("none", () => undefined)).toBe(false);
  });
});
