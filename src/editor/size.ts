import type { Field } from "./forms";
import type { Usual } from "./rows";

// How much room a card takes in its section: its width as a part of the section's, and its height
// as its content's or in rows. Home Assistant's grid has twelve columns.

/** What a card takes that says nothing, and one that says just that. */
const USUAL: Record<string, unknown> = { columns: 12, rows: "auto" };

const WIDTHS: Record<string, string> = {
  3: "Quarter",
  4: "Third",
  6: "Half",
  8: "Two thirds",
  9: "Three quarters",
  12: "Full",
};
const ROWS = [1, 2, 3, 4, 5, 6];

/** A width in words. */
export const widthWords = (columns: number): string => WIDTHS[columns] ?? `${columns} of 12`;

/** The known numbers and the one that is set, but for the usual one: that is leaving it out. */
const numbers = (known: readonly number[], value: unknown, usual: unknown): number[] =>
  [...new Set([...known, ...(typeof value === "number" ? [value] : [])])]
    .filter((n) => n !== usual)
    .sort((a, b) => a - b);

function options(name: string, value: unknown, usual: unknown): { value: string; label: string }[] {
  if (name === "columns")
    return [
      ...numbers(Object.keys(WIDTHS).map(Number), value, usual).map((n) => ({
        value: String(n),
        label: widthWords(n),
      })),
      // A section can be several wide, and then has more than twelve columns.
      { value: "full", label: "Full, even in a wide section" },
    ];
  return numbers(ROWS, value, usual).map((n) => ({
    value: String(n),
    label: n === 1 ? "1 row" : `${n} rows`,
  }));
}

export interface SizeLine {
  field: Field;
  options: { value: string; label: string }[];
  /** As text, and nothing for what a card takes anyway. */
  value: unknown;
  usual: Usual;
  about: string;
}

/**
 * One of the two, `columns` or `rows`, as a line of options; `usual` is what it is unless set,
 * null where only the group around it knows. */
export function sizeLine(name: string, raw: unknown, usual = USUAL[name]): SizeLine {
  const width = name === "columns";
  const choices = options(name, raw, usual);
  return {
    field: {
      name,
      title: width ? "Width" : "Height",
      selector: { select: { mode: "dropdown", options: choices } },
    },
    options: choices,
    value: raw === usual ? undefined : typeof raw === "number" ? String(raw) : raw,
    usual: {
      words: width
        ? usual === null
          ? "As the others"
          : widthWords(Number(usual))
        : "Fits its content",
    },
    about: width
      ? "How much of its section's width the card takes."
      : "How tall the card is, in rows of its section.",
  };
}

/** What a line's text is in the card. */
export const sizeOf = (text: unknown): unknown =>
  typeof text === "string" && /^\d+(\.\d+)?$/.test(text) ? Number(text) : text;
