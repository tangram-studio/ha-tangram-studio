/**
 * Bubble Card's step for two colours that are too close (v3.4.3): a tinted sub-button whose colour
 * is within 15 of the card's fill, added over red, green and blue, is drawn 8 % lighter, or 8 %
 * darker where the text is light (dark mode), so it stays apart from the card.
 */

export type Rgb = [number, number, number];

/** A computed CSS colour as red, green and blue: `#rgb`, `#rrggbb`, `rgb()`, `rgba()` or `color(srgb …)`. */
export function rgbOf(text: string | undefined): Rgb | undefined {
  const value = text?.trim().toLowerCase() ?? "";
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(value)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
    return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as Rgb;
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/.exec(
    value,
  );
  if (rgb) {
    if (rgb[4] !== undefined && parseFloat(rgb[4]) === 0) return undefined;
    return [rgb[1], rgb[2], rgb[3]].map(Number) as Rgb;
  }
  const srgb =
    /^color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)\s*(?:\/\s*([\d.]+%?))?\s*\)$/.exec(value);
  if (srgb) {
    if (srgb[4] !== undefined && parseFloat(srgb[4]) === 0) return undefined;
    return [srgb[1], srgb[2], srgb[3]].map((c) => Math.round(Number(c) * 255)) as Rgb;
  }
  return undefined;
}

/** Close enough to step: within 15, added over the three channels. */
export const tooClose = (a: Rgb, b: Rgb): boolean =>
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= 15;

/** Light text means a dark page. */
export const isLight = ([r, g, b]: Rgb): boolean =>
  (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5;

/** The colour stepped away: darker on a dark page, lighter on a light one, as Bubble Card's. */
export function stepped(color: Rgb, lightText: boolean): string {
  const [r, g, b] = color.map((c) =>
    Math.max(0, Math.min(255, Math.round(c * (lightText ? 0.92 : 1.08)))),
  );
  return `rgb(${r}, ${g}, ${b})`;
}
