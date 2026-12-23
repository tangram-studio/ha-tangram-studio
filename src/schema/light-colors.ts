/** The colours a stop of a light's colour slider can name, as CSS and Home Assistant name them. */
export const LIGHT_COLORS = {
  white: "#ffffff",
  red: "#ff0000",
  salmon: "#fa8072",
  orange: "#ffa500",
  gold: "#ffd700",
  yellow: "#ffff00",
  green: "#008000",
  turquoise: "#40e0d0",
  cyan: "#00ffff",
  skyblue: "#87ceeb",
  blue: "#0000ff",
  purple: "#800080",
  magenta: "#ff00ff",
  violet: "#ee82ee",
  pink: "#ffc0cb",
} as const;

/** What a stop of a colour slider sets: a white, in kelvin, or a colour's hue and saturation. */
export type StopColor = { kelvin: number } | { hue: number; saturation: number; css: string };

const HEX = /^#[0-9a-f]{6}$/i;

/** `2700K` (or 2700), a name of LIGHT_COLORS, or `#ff8800`; undefined for anything else. */
export function stopColor(value: number | string): StopColor | undefined {
  const kelvin = typeof value === "number" ? value : Number(/^(\d+) ?K$/i.exec(value)?.[1]);
  if (kelvin > 0) return { kelvin };
  const name = String(value).toLowerCase();
  const css = Object.hasOwn(LIGHT_COLORS, name)
    ? LIGHT_COLORS[name as keyof typeof LIGHT_COLORS]
    : name;
  if (!HEX.test(css)) return undefined;
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(css.slice(at, at + 2), 16)) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const spread = max - Math.min(r, g, b);
  const turn =
    spread === 0
      ? 0
      : max === r
        ? ((g - b) / spread + 6) % 6
        : max === g
          ? (b - r) / spread + 2
          : (r - g) / spread + 4;
  return {
    hue: Math.round(turn * 60),
    saturation: max === 0 ? 0 : Math.round((spread / max) * 100),
    css,
  };
}
