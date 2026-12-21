import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The Studio's look keeps to one scale: spacing in steps of 4 (4, 8, 12, 16, 24, 32, negative to
// reach an edge), three text sizes (12, 14, 16, and Home Assistant's own 20 for the page title),
// and corners of 8 for controls, 12 for cards and round pills. A pressed or chosen control keeps
// its text's weight, so nothing beside it moves.

const DIR = join(__dirname);
const files = readdirSync(DIR).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"));
const blocks = files.flatMap((name) =>
  [...readFileSync(join(DIR, name), "utf8").matchAll(/css`([\s\S]*?)`/g)].map((m) => ({
    name,
    css: m[1]!,
  })),
);

const SPACING = new Set(["0", "4px", "8px", "12px", "16px", "24px", "32px", "auto"]);
const TEXT = new Set(["12px", "14px", "16px", "20px", "inherit"]);
const CORNERS = new Set(["0", "8px", "12px", "999px", "50%", "inherit"]);

function offScale(property: RegExp, allowed: Set<string>): string[] {
  return blocks.flatMap(({ name, css }) =>
    [...css.matchAll(property)].flatMap((m) =>
      // A Home Assistant variable, a sum or the safe area is not ours to scale; its fallback is.
      m[1]!
        .replace(/var\(--[\w-]+,\s*([^()]*)\)/g, "$1")
        .replace(/(?:var|calc|env|max|min)\([^()]*\)/g, "")
        .trim()
        .split(/\s+/)
        .filter((value) => value && !allowed.has(value.replace(/^-/, "")))
        .map((value) => `${name}: ${m[0].trim()} (${value})`),
    ),
  );
}

describe("the Studio's scale", () => {
  it("spaces in steps of 4", () => {
    expect(
      offScale(
        /^\s*(?:padding|margin|gap|row-gap|column-gap)(?:-[a-z-]+)?\s*:\s*([^;]*);/gm,
        SPACING,
      ),
    ).toEqual([]);
  });

  it("uses three text sizes", () => {
    expect(offScale(/^\s*font-size\s*:\s*([^;]*);/gm, TEXT)).toEqual([]);
  });

  it("rounds corners in two sizes, or as a pill", () => {
    expect(offScale(/^\s*border-radius\s*:\s*([^;]*);/gm, CORNERS)).toEqual([]);
  });

  it("keeps the weight of a pressed or chosen control", () => {
    const bold = blocks.flatMap(({ name, css }) =>
      [...css.matchAll(/([^{}]*(?:pressed|selected|checked)[^{}]*)\{([^}]*)\}/g)]
        .filter((m) => /font-weight/.test(m[2]!))
        .map((m) => `${name}: ${m[1]!.trim()}`),
    );
    expect(bold).toEqual([]);
  });
});
