import { css, unsafeCSS } from "lit";

/**
 * Bubble Card's step for two colours that are too close (v3.4.3): a tinted sub-button whose colour
 * is within 15 of the card's fill, added over red, green and blue, is drawn 8 % lighter, or 8 %
 * darker where its text is light, so it stays apart from the card.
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

export const isLight = ([r, g, b]: Rgb): boolean =>
  (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5;

/** How far a colour goes from the text on it: darker under light text, lighter under dark. */
export const stepOf = (lightText: boolean): number => (lightText ? 0.92 : 1.08);

/** The CSS colour stepped so far. It is worked out by the browser, so it goes along with a theme. */
export function stepped(color: string, by: number): string {
  const channel = (name: string): string => `min(255, ${name} * ${by})`;
  return `rgb(from ${color} ${channel("r")} ${channel("g")} ${channel("b")})`;
}

/**
 * The CSS colour of text over another colour: near black where that is light and white where it is
 * dark. `from` is how bright it must be for the dark one, 0 to 1; left out, it is near where the
 * two have the same contrast. The second argument is how solid the text is, over light and over dark.
 */
export function legibleOn(under: string, [onLight, onDark] = [0.87, 1], from = "0.46"): string {
  const light = `clamp(0, (r * 0.2126 + g * 0.7152 + b * 0.0722 - 255 * ${from}) * 1000, 1)`;
  const channel = `calc(255 - 255 * ${light})`;
  return `rgb(from ${under} ${channel} ${channel} ${channel} / calc(${onDark} - ${Math.round((onDark! - onLight!) * 100) / 100} * ${light}))`;
}

/**
 * The CSS colour of text over another colour: `text` as it is where that reads, else near black over
 * what is light, or white over what is dark. A light text stays up to where the two have the same
 * contrast; a dark one, whose contrast falls later, down to 0.4. Under 0.62 a dark text has to be
 * solid and near black: one that is grey or see-through, as a second line, is made so.
 */
export function readableOn(under: string, text: string): string {
  const bright = "calc(r * 0.2126 + g * 0.7152 + b * 0.0722)";
  // A colour can only be worked out from one other, so one holds how bright the two are, halved.
  const both = `color-mix(in srgb, rgb(from ${under} ${bright} 0 0 / 1), rgb(from ${text} 0 ${bright} 0 / 1))`;
  const over = (channel: string, from: number): string =>
    `clamp(0, (${channel} - ${(255 * from) / 2}) * 1000, 1)`;
  const lightText = over("g", 0.5);
  const dark = `${lightText} * ${over("r", 0.46)}`;
  const light = `(1 - ${lightText}) * (1 - ${over("r", 0.4)})`;
  const firm = `(1 - ${lightText}) * ${over("r", 0.4)} * (1 - ${over("r", 0.62)})`;
  const channel = `calc(255 * ${light} + 33 * ${firm})`;
  const other = `rgb(from ${both} ${channel} ${channel} ${channel} / calc(${dark} + ${light} + ${firm}))`;
  // Clear, the other adds nothing to the text's colour, whose own transparency is given back.
  return `rgb(from color-mix(in srgb, ${other} 99%, ${text}) r g b / calc(min(1, alpha * 100)))`;
}

// The card's colour, for text to be legible on. A theme's card background may be a gradient, which
// is no colour: then it is the colour inherited from the part, that of Home Assistant's cards. Only
// a registered property falls back like that; without it, such text would lose its colour.
try {
  if (typeof CSS !== "undefined")
    for (const name of [
      "--tgs-card-color",
      "--tgs-under-color",
      // What a filled card's sub-button is over, what it is then, and its text. Registered, each is
      // worked out once, not again in every colour that is made of it.
      "--tgs-over-fill",
      "--tgs-sub-behind",
      "--tgs-sub-read",
    ])
      CSS.registerProperty?.({ name, syntax: "<color>", inherits: true, initialValue: "white" });
} catch {
  // Registered already, by a second copy of this code on the page.
}
/** On a part's host. */
export const UNDER = css`
  --tgs-card-color: var(--card-background-color);
  --tgs-under-color: var(--card-background-color);
  --tgs-text-color: var(--tangram-title-color, var(--primary-text-color));
`;
const CARD = "var(--tangram-background, var(--ha-card-background, var(--card-background-color)))";
/**
 * How much of a colour is seen, against a thousandth of what is under it: mixed by these, the two
 * come out as the one drawn over the other. A solid one leaves next to nothing of what is under.
 */
const SEEN = "calc(0.001 * alpha / max(0.0001, 1 - alpha))";
/** The colour seen where one is drawn over another that is solid. */
export function layered(over: string, under: string): string {
  return `rgb(from color-mix(in srgb, rgb(from ${over} r g b / ${SEEN}), rgb(from ${under} r g b / 0.001)) r g b / 1)`;
}
/**
 * In the styles of a part in a card that has a colour of its own behind it: `--tgs-sub-own`, or else
 * a sub-button's. On a filled card, whose text was made to read over the fill, `--tgs-sub-text` is
 * what reads over this. `--tgs-filled` is there, and empty, only on a filled card: without it neither
 * are these. Not in a `style` of each part: a page has many, and would read it for each.
 */
export const OVER_FILL = unsafeCSS(
  Object.entries({
    "--tgs-sub-behind": layered(
      "var(--tgs-sub-own, var(--tangram-sub-background, var(--tgs-surface)))",
      "var(--tgs-over-fill)",
    ),
    "--tgs-sub-read": readableOn("var(--tgs-sub-behind)", "var(--tgs-plain-text)"),
    "--tgs-sub-text": "var(--tgs-sub-read)",
  })
    .map(([name, value]) => `${name}: var(--tgs-filled) ${value};`)
    .join(" "),
);
/**
 * On an element inside it, which may not be the host: it takes the host's where this is no colour.
 * A card that is see-through is the colour of what is under it, not the black of `transparent`.
 */
export const CARD_COLOR = { "--tgs-card-color": layered(CARD, "var(--tgs-under-color)") };
