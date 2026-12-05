import { describe, expect, it } from "vitest";
import { clock, mediaProgress } from "./progress-model";

const player = (state: string, attributes: Record<string, unknown>) => ({
  entity_id: "media_player.m",
  state,
  attributes,
  last_changed: "",
  last_updated: "",
});

describe("a media player's progress", () => {
  const at = "2026-12-04T10:00:00Z";
  const now = Date.parse(at) + 30_000;
  it("moves on while it plays, and stands still while paused", () => {
    const attributes = { media_duration: 200, media_position: 10, media_position_updated_at: at };
    expect(mediaProgress(player("playing", attributes), now)).toEqual({
      position: 40,
      duration: 200,
    });
    expect(mediaProgress(player("paused", attributes), now)).toEqual({
      position: 10,
      duration: 200,
    });
  });
  it("is nothing without a duration, and never past the end", () => {
    expect(mediaProgress(player("playing", { media_position: 3 }), now)).toBeUndefined();
    const late = { media_duration: 20, media_position: 10, media_position_updated_at: at };
    expect(mediaProgress(player("playing", late), now)?.position).toBe(20);
  });
  it("reads as a clock", () => {
    expect(clock(65)).toBe("1:05");
    expect(clock(3725)).toBe("1:02:05");
  });
});
