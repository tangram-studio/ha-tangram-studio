// Moments as text, the way the user's Home Assistant is set to show them.
import type { Hass } from "../ha/types";
import type { TIME_FORMATS } from "../schema/components";

export function relativeTime(hass: Hass, iso: string): string {
  const seconds = (Date.parse(iso) - Date.now()) / 1000;
  const format = new Intl.RelativeTimeFormat(hass.locale?.language, { numeric: "auto" });
  for (const [unit, size] of [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ] as const) {
    if (Math.abs(seconds) >= size) return format.format(Math.trunc(seconds / size), unit);
  }
  return format.format(Math.trunc(Math.min(0, seconds)), "second");
}

const MINUTE = 60_000;

/** How long a moment's text stays as it is, in ms; undefined for one that never changes. */
export function changesIn(when: Date, format: TimeFormat, now = Date.now()): number | undefined {
  if (format === "time") return undefined;
  // At a new day or year, which begins on a quarter of an hour in every time zone.
  if (format !== "relative") return 15 * MINUTE - (now % (15 * MINUTE));
  const away = when.getTime() - now;
  const size = [24 * 60 * MINUTE, 60 * MINUTE, MINUTE].find((unit) => Math.abs(away) >= unit);
  if (!size) return 1000 - (Math.abs(away) % 1000);
  // What is past counts up to the next whole one, what is to come down below this one.
  return away < 0 ? size - (-away % size) : (away % size) + 1;
}

export type TimeFormat = (typeof TIME_FORMATS)[number];

/** Home Assistant's time zone when the user has times shown in it; undefined for the browser's. */
export const timeZoneOf = (hass: Hass): string | undefined =>
  hass.locale?.time_zone === "server" ? hass.config?.time_zone : undefined;

/** A moment as text, following the user's language and 12 or 24 hour setting. */
export function formatTime(hass: Hass, when: Date, format: TimeFormat, now = new Date()): string {
  if (format === "relative") return relativeTime(hass, when.toISOString());
  const language = hass.locale?.language;
  const setting = hass.locale?.time_format;
  const hour12 = setting === "12" ? true : setting === "24" ? false : undefined;
  const timeZone = timeZoneOf(hass);
  // As numbers, in the zone the times are shown in: "2026-12-09".
  const dayOf = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(date);
  const today = dayOf(now);
  const day = dayOf(when);
  const time = () =>
    new Intl.DateTimeFormat(language, {
      // As Home Assistant does: two digits for the hour on a 24 hour clock.
      hour: hour12 === false ? "2-digit" : "numeric",
      minute: "2-digit",
      hour12,
      timeZone,
    }).format(when);
  const date = () =>
    new Intl.DateTimeFormat(language, {
      day: "numeric",
      month: "short",
      timeZone,
      ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
    }).format(when);
  if (format === "time") return time();
  if (format === "date") return date();
  if (format === "datetime") return `${date()} ${time()}`;
  return day === today ? time() : date();
}

/** A state or attribute that holds a moment, as a date; undefined when it does not. */
export const asDate = (value: unknown): Date | undefined => {
  if (typeof value !== "string" && !(value instanceof Date)) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};
