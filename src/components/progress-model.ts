import type { HassEntity } from "../ha/types";

/**
 * How far a media player is through what it plays, from its own attributes (core,
 * `media_player`): `media_position` at `media_position_updated_at`, moving on while it plays.
 * Undefined while it reports no duration.
 */
export function mediaProgress(
  entity: HassEntity | undefined,
  now: number,
): { position: number; duration: number } | undefined {
  const a = entity?.attributes;
  const duration = Number(a?.media_duration);
  const reported = Number(a?.media_position);
  if (!entity || !(duration > 0) || !Number.isFinite(reported)) return undefined;
  let position = reported;
  const at = Date.parse(String(a?.media_position_updated_at));
  if (entity.state === "playing" && Number.isFinite(at)) position += (now - at) / 1000;
  return { position: Math.min(Math.max(position, 0), duration), duration };
}

/** `m:ss`, or `h:mm:ss` from an hour. */
export function clock(seconds: number): string {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`;
}
