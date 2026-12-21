// What a forecast shows: which kind of forecast a weather entity gives, and each slot of it as text.
// Read from Home Assistant as its own weather card does (core and frontend 2026.12).
import type { Hass, HassEntity } from "../ha/types";
import type { ForecastConfig } from "../schema/components";
import { formatTime, timeZoneOf } from "./time";

export type ForecastType = NonNullable<ForecastConfig["forecast_type"]>;

/** One time of a forecast, as Home Assistant sends it. */
export interface ForecastItem {
  datetime: string;
  condition?: string | null;
  temperature?: number | null;
  templow?: number | null;
  is_daytime?: boolean | null;
}

/** In the order they are tried when none is asked for, with their supported-features bits. */
const FEATURES: [ForecastType, number][] = [
  ["daily", 1],
  ["twice_daily", 4],
  ["hourly", 2],
];

/** The forecast to ask for: the one given, or the first the entity has. */
export function forecastType(
  entity: HassEntity | undefined,
  asked?: ForecastType,
): ForecastType | undefined {
  if (!entity) return undefined;
  const supported = Number(entity.attributes.supported_features) || 0;
  return FEATURES.find(
    ([type, feature]) => (supported & feature) !== 0 && (!asked || type === asked),
  )?.[0];
}

/** A `forecast` attribute, which made-up states (and a few older integrations) give directly. */
export function ownForecast(entity: HassEntity | undefined): ForecastItem[] | undefined {
  const own = entity?.attributes.forecast;
  return Array.isArray(own) ? (own as ForecastItem[]) : undefined;
}

const ICONS: Record<string, string> = {
  "clear-night": "mdi:weather-night",
  cloudy: "mdi:weather-cloudy",
  exceptional: "mdi:alert-circle-outline",
  fog: "mdi:weather-fog",
  hail: "mdi:weather-hail",
  lightning: "mdi:weather-lightning",
  "lightning-rainy": "mdi:weather-lightning-rainy",
  partlycloudy: "mdi:weather-partly-cloudy",
  pouring: "mdi:weather-pouring",
  rainy: "mdi:weather-rainy",
  snowy: "mdi:weather-snowy",
  "snowy-rainy": "mdi:weather-snowy-rainy",
  sunny: "mdi:weather-sunny",
  windy: "mdi:weather-windy",
  "windy-variant": "mdi:weather-windy-variant",
};

/** An hour, short enough to stand beside the next: "16:00", or "4 PM" on a 12 hour clock. */
function hourOf(hass: Hass, at: Date): string {
  const setting = hass.locale?.time_format;
  const hour = new Intl.DateTimeFormat(hass.locale?.language, {
    hour: "numeric",
    hour12: setting === "12" ? true : setting === "24" ? false : undefined,
    timeZone: timeZoneOf(hass),
  });
  return hour.resolvedOptions().hour12 ? hour.format(at) : formatTime(hass, at, "time");
}

export interface Slot {
  when: string;
  /** Day or night, where a day has both. */
  part?: string;
  icon: string;
  condition: string;
  /** The condition in words. */
  words: string;
  high?: string;
  low?: string;
}

export function slots(
  hass: Hass,
  entity: HassEntity,
  type: ForecastType,
  items: readonly ForecastItem[],
  count: number,
): Slot[] {
  const language = hass.locale?.language;
  const timeZone = timeZoneOf(hass);
  const weekday = new Intl.DateTimeFormat(language, { weekday: "short", timeZone });
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
  const degrees = (value: number | null | undefined) =>
    typeof value === "number" ? { text: `${number.format(value)}°` } : undefined;
  return items
    .filter(({ datetime }) => !Number.isNaN(Date.parse(datetime)))
    .slice(0, count)
    .map((item) => {
      const at = new Date(item.datetime);
      const condition = item.condition ?? "";
      const high = degrees(item.temperature);
      const low = degrees(item.templow);
      const night = item.is_daytime === false;
      return {
        when: type === "hourly" ? hourOf(hass, at) : weekday.format(at),
        // Day or night only where the forecast says which; daily data has neither.
        ...(type === "twice_daily" &&
          typeof item.is_daytime === "boolean" && {
            part:
              hass.localize?.(`ui.card.weather.${night ? "night" : "day"}`) ||
              (night ? "Night" : "Day"),
          }),
        // A clear night is sent as one; a cloudy one only by the time it is for.
        icon:
          night && condition === "partlycloudy"
            ? "mdi:weather-night-partly-cloudy"
            : (ICONS[condition] ?? "mdi:weather-cloudy-alert"),
        condition,
        words: condition ? hass.formatEntityState(entity, condition) : "",
        ...(high && { high: high.text }),
        ...(low && { low: low.text }),
      };
    });
}
