import { describe, expect, it } from "vitest";
import type { Hass } from "../ha/types";
import { asDate, formatTime } from "./time";

const hass = (time_format?: string) => ({ locale: { language: "en-GB", time_format } }) as Hass;
const now = new Date(2026, 10, 27, 18, 0);

describe("formatTime", () => {
  it("gives the time today and the date before", () => {
    expect(formatTime(hass("24"), new Date(2026, 10, 27, 14, 5), "time_or_date", now)).toBe(
      "14:05",
    );
    expect(formatTime(hass("24"), new Date(2026, 11, 3, 9, 0), "time_or_date", now)).toBe("3 Dec");
  });
  it("follows the 12 or 24 hour setting", () => {
    expect(formatTime(hass("12"), new Date(2026, 10, 27, 14, 5), "time", now)).toMatch(
      /2:05\s?pm/i,
    );
  });
  it("adds the year when it is another one", () => {
    expect(formatTime(hass(), new Date(2025, 0, 2), "date", now)).toBe("2 Jan 2025");
    expect(formatTime(hass("24"), new Date(2026, 0, 2, 7, 30), "datetime", now)).toBe(
      "2 Jan 07:30",
    );
  });
  it("reads only text that is a moment", () => {
    expect(asDate("2026-07-28T10:00:00+00:00")).toBeInstanceOf(Date);
    expect(asDate("on")).toBeUndefined();
    expect(asDate(5)).toBeUndefined();
  });
});
