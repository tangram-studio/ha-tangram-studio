import { describe, expect, it, test } from "vitest";
import type { PictureConfig } from "../schema/components";
import {
  aspectOf,
  entityPicture,
  hasNoPicture,
  pictureActions,
  pictureCard,
  pictureFilter,
  stretchedShape,
} from "./picture";
import type { Hass } from "../ha/types";

const picture = (extra: Partial<PictureConfig>): PictureConfig => ({ type: "picture", ...extra });

describe("the card that draws a picture", () => {
  it("is Home Assistant's picture-entity card, with presses and text left to this library", () => {
    expect(pictureCard(picture({ entity: "camera.door", camera_view: "live" }))).toEqual({
      type: "picture-entity",
      entity: "camera.door",
      camera_view: "live",
      show_name: false,
      show_state: false,
      tap_action: { action: "none" },
      hold_action: { action: "none" },
      double_tap_action: { action: "none" },
    });
  });
  it("shows another entity's own picture, or an address in its place", () => {
    expect(pictureCard(picture({ entity: "media_player.tv" }))).toMatchObject({
      show_entity_picture: true,
    });
    const at = pictureCard(picture({ entity: "media_player.tv", image: "/local/a.png" }));
    expect(at).toMatchObject({ image: "/local/a.png" });
    expect(at).not.toHaveProperty("show_entity_picture");
  });
  it("passes on its shape and a filter for each state", () => {
    expect(
      pictureCard(
        picture({
          entity: "camera.door",
          aspect_ratio: "4:3",
          fit_mode: "contain",
          state_filter: { off: "grayscale(100%)" },
        }),
      ),
    ).toMatchObject({
      aspect_ratio: "4:3",
      fit_mode: "contain",
      state_filter: { off: "grayscale(100%)" },
    });
  });
  it("filters by another entity's state itself", () => {
    const config = picture({
      entity: "camera.frame",
      state_filter: { on: "grayscale(100%)" },
      filter_entity: "binary_sensor.sleep",
    });
    expect(pictureCard(config)).not.toHaveProperty("state_filter");
    const hass = (state: string) =>
      ({ states: { "binary_sensor.sleep": { state } } }) as unknown as Hass;
    expect(pictureFilter(config, hass("on"))).toBe("grayscale(100%)");
    expect(pictureFilter(config, hass("off"))).toBeUndefined();
    expect(pictureFilter(picture({ state_filter: { on: "x" } }), hass("on"))).toBeUndefined();
  });
  it("is none without an entity: the address is drawn as an image of this library's", () => {
    expect(pictureCard(picture({ image: "/local/a.png" }))).toBeUndefined();
  });
});

describe("a picture's shape", () => {
  it("is its space's where that is taller, give or take a pixel", () => {
    expect(stretchedShape("16 / 9", 160, 90)).toBeUndefined();
    expect(stretchedShape("16 / 9", 160, 91)).toBeUndefined();
    expect(stretchedShape("16 / 9", 160, 200)).toBe("160:200");
    expect(stretchedShape("1.5", 150, 200)).toBe("150:200");
    expect(stretchedShape(undefined, 160, 200)).toBeUndefined();
    expect(stretchedShape("16 / 9", 0, 200)).toBeUndefined();
  });
  it.each([
    ["16:9", "16 / 9"],
    ["16x9", "16 / 9"],
    ["1.78", "1.78"],
    ["50%", "100 / 50"],
    [undefined, undefined],
    ["wide", undefined],
  ])("%s is %s", (text, css) => {
    expect(aspectOf(text)).toBe(css);
  });
});

describe("info_entity", () => {
  it("is what more-info opens, on a press or a hold, unless the action names its own", () => {
    const actions = pictureActions({
      entity: "camera.front_door_sd",
      info_entity: "camera.front_door_hd",
      double_tap_action: { action: "more-info", entity: "camera.garden" },
    });
    expect(actions.tap_action).toEqual({ action: "more-info", entity: "camera.front_door_hd" });
    expect(actions.hold_action).toEqual({ action: "more-info", entity: "camera.front_door_hd" });
    expect(actions.double_tap_action).toEqual({ action: "more-info", entity: "camera.garden" });
  });
  it("leaves other actions alone", () => {
    const actions = pictureActions({
      entity: "camera.front_door_sd",
      info_entity: "camera.front_door_hd",
      tap_action: { action: "toggle" },
    });
    expect(actions.tap_action).toEqual({ action: "toggle" });
  });
});

describe("the entity's own picture, where Home Assistant's card cannot be made", () => {
  const hass = {
    states: {
      "media_player.tv": { attributes: { entity_picture: "/art.jpg" } },
      "light.lamp": { attributes: {} },
    },
  } as unknown as Hass;

  it("is the entity_picture attribute", () => {
    expect(entityPicture(hass, "media_player.tv")).toBe("/art.jpg");
  });

  it("is nothing when the entity has none, or is missing", () => {
    expect(entityPicture(hass, "light.lamp")).toBeUndefined();
    expect(entityPicture(hass, "camera.gone")).toBeUndefined();
    expect(entityPicture(hass, undefined)).toBeUndefined();
  });
});

test("a player without artwork has no picture to wait for; a camera's comes by itself", () => {
  const hass = {
    states: {
      "media_player.a": { attributes: {} },
      "media_player.b": { attributes: { entity_picture: "/a.jpg" } },
      "camera.c": { attributes: {} },
    },
  } as unknown as Hass;
  const bare = (rest: object) => hasNoPicture({ type: "picture", ...rest }, hass);
  expect(bare({ entity: "media_player.a" })).toBe(true);
  expect(bare({ entity: "media_player.a", image: "/b.jpg" })).toBe(false);
  expect(bare({ entity: "media_player.b" })).toBe(false);
  expect(bare({ entity: "camera.c" })).toBe(false);
  expect(bare({ entity: "media_player.gone" })).toBe(false);
});
