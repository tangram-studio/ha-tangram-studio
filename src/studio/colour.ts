/**
 * A colour as it is written in a field: how opaque it is, and the same writing with another opacity or
 * another colour. The browser's own picker knows neither: it takes and gives `#rrggbb`.
 */
const HEX = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const MIX = /^color-mix\(in srgb, (.+) ([\d.]+)%, transparent\)$/i;
const CALL = /^(rgb|hsl)a?\(([^()]+)\)$/i;

interface Written {
  /** The colour without its opacity. */
  solid: string;
  /** From 0 to 100. */
  opacity: number;
}

/** `rgb(1, 2, 3)`, `rgba(1, 2, 3, 0.5)` or `rgb(1 2 3 / 50%)`, taken apart. */
function called(
  text: string,
): { by: string; parts: string[]; alpha?: string; commas: boolean } | undefined {
  const [, by, inside] = CALL.exec(text) ?? [];
  if (!by || !inside) return undefined;
  const commas = inside.includes(",");
  const [first, last] = inside.split("/");
  const parts = (commas ? inside.split(",") : first!.trim().split(/\s+/)).map((part) =>
    part.trim(),
  );
  const alpha = commas ? parts[3] : last?.trim();
  // Three parts, all of them written out: not `rgb(from red r g b)`.
  const three = parts.slice(0, 3);
  if (
    parts.length < 3 ||
    parts.length > (commas ? 4 : 3) ||
    !three.every((part) => /^[-\d.]/.test(part))
  )
    return undefined;
  return { by: by.toLowerCase(), parts: three, commas, ...(alpha !== undefined && { alpha }) };
}

function apart(text: string): Written {
  const mixed = MIX.exec(text);
  if (mixed) return { solid: mixed[1]!, opacity: Number(mixed[2]) };
  const [, digits] = HEX.exec(text) ?? [];
  if (digits) {
    const long = digits.length < 6 ? digits.replace(/./g, "$&$&") : digits;
    if (long.length === 6) return { solid: text, opacity: 100 };
    return {
      solid: `#${long.slice(0, 6)}`,
      opacity: Math.round(parseInt(long.slice(6), 16) / 2.55),
    };
  }
  const call = called(text);
  if (call?.alpha !== undefined) {
    const part = parseFloat(call.alpha) * (call.alpha.endsWith("%") ? 1 : 100);
    if (Number.isFinite(part))
      return {
        solid: `${call.by}(${call.parts.join(" ")})`,
        opacity: Math.round(Math.min(100, Math.max(0, part))),
      };
  }
  return { solid: text, opacity: 100 };
}

/** How opaque a colour is, from 0 to 100, by how it is written. */
export const opacityOf = (text: string): number => apart(text.trim()).opacity;

/** The colour as it is written, at another opacity; at 100 without one. */
export function withOpacity(text: string, opacity: number): string {
  const { solid } = apart(text.trim());
  if (opacity >= 100) return solid;
  const [, digits] = HEX.exec(solid) ?? [];
  if (digits) {
    const long = digits.length < 6 ? digits.replace(/./g, "$&$&") : digits;
    return `#${long}${Math.round((opacity * 255) / 100)
      .toString(16)
      .padStart(2, "0")}`;
  }
  const call = called(solid);
  if (call) return `${call.by}(${call.parts.join(" ")} / ${opacity}%)`;
  return `color-mix(in srgb, ${solid} ${opacity}%, transparent)`;
}

const round = (value: number): number => Math.round(value * 10) / 10;

function hsl(red: number, green: number, blue: number): string[] {
  const [r, g, b] = [red / 255, green / 255, blue / 255] as const;
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  const light = max - range / 2;
  const sector =
    range === 0
      ? 0
      : max === r
        ? ((g - b) / range + 6) % 6
        : max === g
          ? (b - r) / range + 2
          : (r - g) / range + 4;
  const full = range === 0 ? 0 : range / (1 - Math.abs(2 * light - 1));
  return [`${round(sector * 60)}`, `${round(full * 100)}%`, `${round(light * 100)}%`];
}

/** The colour `#rrggbb`, written as the one it takes the place of: its type and its opacity. */
export function writtenAs(text: string, hex: string): string {
  const before = text.trim();
  const { solid, opacity } = apart(before);
  // Nothing to see is no opacity to keep.
  const kept = before === "transparent" ? 100 : opacity;
  const call = called(solid);
  if (!call) return withOpacity(hex, kept);
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [
    number,
    number,
    number,
  ];
  const parts = call.by === "hsl" ? hsl(red, green, blue) : [red, green, blue].map(String);
  return withOpacity(`${call.by}(${parts.join(call.commas ? ", " : " ")})`, kept);
}
