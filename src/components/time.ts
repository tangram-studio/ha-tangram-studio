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

export type TimeFormat = (typeof TIME_FORMATS)[number];

const sameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** A moment as text, following the user's language and 12 or 24 hour setting. */
export function formatTime(hass: Hass, when: Date, format: TimeFormat, now = new Date()): string {
  if (format === "relative") return relativeTime(hass, when.toISOString());
  const language = hass.locale?.language;
  const setting = hass.locale?.time_format;
  const hour12 = setting === "12" ? true : setting === "24" ? false : undefined;
  const time = () =>
    new Intl.DateTimeFormat(language, {
      // As Home Assistant does: two digits for the hour on a 24 hour clock.
      hour: hour12 === false ? "2-digit" : "numeric",
      minute: "2-digit",
      hour12,
    }).format(when);
  const date = () =>
    new Intl.DateTimeFormat(language, {
      day: "numeric",
      month: "short",
      ...(when.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
    }).format(when);
  if (format === "time") return time();
  if (format === "date") return date();
  if (format === "datetime") return `${date()} ${time()}`;
  return sameDay(when, now) ? time() : date();
}

/** A state or attribute that holds a moment, as a date; undefined when it does not. */
export const asDate = (value: unknown): Date | undefined => {
  if (typeof value !== "string" && !(value instanceof Date)) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};
