import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// Anything that moves stops for people who ask their system for less motion.
const dir = __dirname;
const files = readdirSync(dir).filter((name) => name.endsWith(".ts") && !name.includes(".test."));

it.each(files)("%s stops moving when less motion is asked for", (name) => {
  const source = readFileSync(join(dir, name), "utf8");
  // CSS that moves: a name and a duration, such as `animation: tgs-spin 1.6s`.
  const moves = /\b(animation|transition):\s*[a-z-]+\s+([\d.]+m?s\b|var\()/.test(source);
  if (!moves) return;
  expect(source).toMatch(/prefers-reduced-motion/);
});

it("finds what moves", () => {
  const moving = files.filter((name) =>
    /\b(animation|transition):\s*[a-z-]+\s+([\d.]+m?s\b|var\()/.test(
      readFileSync(join(dir, name), "utf8"),
    ),
  );
  expect(moving).toEqual(expect.arrayContaining(["icon.ts", "slider.ts", "button.ts", "text.ts"]));
});
