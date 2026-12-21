import { expect, it } from "vitest";
import type { Hass, HassEntity } from "../ha/types";
import { forecastType, ownForecast, slots } from "./forecast-model";

const weather = (attributes: Record<string, unknown> = {}): HassEntity => ({
  entity_id: "weather.home",
  state: "sunny",
  attributes,
  last_changed: "",
  last_updated: "",
});
const hass = {
  states: {},
  locale: { language: "en", time_format: "24", time_zone: "server" },
  config: { time_zone: "UTC" },
  formatEntityState: (_: unknown, state: string) => state.toUpperCase(),
} as unknown as Hass;

it("takes the first forecast the entity has, or the one asked for if it has it", () => {
  expect(forecastType(weather({ supported_features: 7 }))).toBe("daily");
  expect(forecastType(weather({ supported_features: 6 }))).toBe("twice_daily");
  expect(forecastType(weather({ supported_features: 7 }), "hourly")).toBe("hourly");
  expect(forecastType(weather({ supported_features: 1 }), "hourly")).toBeUndefined();
  expect(forecastType(weather())).toBeUndefined();
  expect(forecastType(undefined)).toBeUndefined();
});

it("reads a forecast given as an attribute", () => {
  expect(ownForecast(weather({ forecast: [] }))).toEqual([]);
  expect(ownForecast(weather())).toBeUndefined();
});

it("puts each slot in words, as many as asked", () => {
  const items = [
    { datetime: "2026-06-01T12:00:00Z", condition: "rainy", temperature: 21.6, templow: 0 },
    { datetime: "not a time", condition: "sunny", temperature: 1 },
    { datetime: "2026-06-02T12:00:00Z", condition: "new", temperature: null },
    { datetime: "2026-06-03T12:00:00Z" },
  ];
  expect(slots(hass, weather(), "daily", items, 2)).toEqual([
    {
      when: "Mon",
      icon: "mdi:weather-rainy",
      condition: "rainy",
      words: "RAINY",
      high: "22°",
      low: "0°",
    },
    { when: "Tue", icon: "mdi:weather-cloudy-alert", condition: "new", words: "NEW" },
  ]);
});

it("tells the night from the day where a day has both", () => {
  const night = {
    datetime: "2026-06-01T18:00:00Z",
    condition: "partlycloudy",
    temperature: 9,
    is_daytime: false,
  };
  expect(slots(hass, weather(), "twice_daily", [night], 5)[0]).toMatchObject({
    part: "Night",
    icon: "mdi:weather-night-partly-cloudy",
  });
});

it("says neither day nor night where the forecast does not", () => {
  const day = { datetime: "2026-06-01T12:00:00Z", condition: "sunny", temperature: 21 };
  expect(slots(hass, weather(), "twice_daily", [day], 5)[0]!.part).toBeUndefined();
});

it("reads an hour on the clock Home Assistant is set to", () => {
  const item = { datetime: "2026-06-01T18:00:00Z", condition: "sunny", temperature: 9 };
  const there = { ...hass, config: { time_zone: "Asia/Tokyo" } } as Hass;
  expect(slots(there, weather(), "hourly", [item], 1)[0]!.when).toBe("03:00");
  const twelve = { ...hass, locale: { ...hass.locale, time_format: "12" } } as Hass;
  expect(slots(twelve, weather(), "hourly", [item], 1)[0]!.when).toBe("6 PM");
});
