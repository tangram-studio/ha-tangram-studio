import { z } from "zod";

/**
 * Whether a value can go into an inline style without taking what follows with it: brackets
 * and quotes closed, no blocks. Home Assistant 2026.12 sets one in dark mode whose value runs on into
 * a CSS rule (`var(--ha-space-3)@layer wa-utilities{@supports (scrollbar-gutter`): set alone it is
 * taken, but in a style attribute its open bracket swallows every declaration after it.
 */
export function wellFormed(value: string): boolean {
  const open: string[] = [];
  const pairs: Record<string, string> = { ")": "(", "]": "[" };
  let quote: string | undefined;
  for (const c of value) {
    if (quote) {
      if (c === quote) quote = undefined;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "{" || c === "}" || c === ";") return false;
    else if (c === "(" || c === "[") open.push(c);
    else if (c in pairs && open.pop() !== pairs[c]) return false;
  }
  return !quote && open.length === 0;
}

/** A value that stays inside its own declaration: nothing that could end it or start another. */
export const cssValue = z
  .string()
  .refine((text) => text.trim() !== "" && !/[;{}<>\\]/.test(text) && text.length <= 200, {
    message: "must be a CSS value, without ; { } < > or \\",
  })
  .refine((text) => !text.includes("/*") && wellFormed(text), {
    message: "must be a whole CSS value: every bracket and quote closed, and no comment",
  });
