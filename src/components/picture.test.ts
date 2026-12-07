import { describe, expect, it } from "vitest";
import type { PictureConfig } from "../schema/components";
import { aspectOf, pictureCard } from "./picture";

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
          state_filter: { off: "grayscale(100%)" },
        }),
      ),
    ).toMatchObject({ aspect_ratio: "4:3", state_filter: { off: "grayscale(100%)" } });
  });
  it("is none without an entity: the address is drawn as an image of this library's", () => {
    expect(pictureCard(picture({ image: "/local/a.png" }))).toBeUndefined();
  });
});

describe("a picture's shape", () => {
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
