import { askedIn, KIND_WORDS, meantBy, wordsOf } from "./words";

// Finding a tangram: by its name first, then by what it is about, what is in it and where it is.

export type Kind =
  "name" | "about" | "entity" | "area" | "domain" | "part" | "input" | "place" | "file";

/** What a tangram is found by, each text on its own so that the one that was found can be said. */
export interface Texts {
  id: string;
  texts: readonly { kind: Kind; text: string }[];
}

export interface Found {
  id: string;
  /** What was found, where neither the name nor the description shows it. */
  why?: string;
}

const WORTH: Record<Kind, number> = {
  name: 100,
  about: 40,
  entity: 35,
  area: 35,
  domain: 30,
  part: 25,
  input: 25,
  place: 20,
  file: 10,
};
const SAYS: Record<Kind, string> = {
  name: "",
  about: "",
  entity: "Entity",
  area: "Area",
  domain: "For",
  part: "Has",
  input: "Input",
  place: "Used in",
  file: "File",
};

/** Whether two words are one slip apart: a letter wrong, missing, too many, or two swapped. */
export function slip(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  const [restA, restB] = [a.slice(start), b.slice(start)];
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  );
}

/** Whether a word starts with what is typed, give or take a slip. */
const nearly = (typed: string, word: string): boolean =>
  typed.length > 3 &&
  [-1, 0, 1].some(
    (more) => word.length >= typed.length + more && slip(typed, word.slice(0, typed.length + more)),
  );

/** How well a text has a word: whole, its start, what it stands for, or nearly. */
function match(word: string, there: readonly string[], loose: boolean): number {
  if (there.includes(word)) return 1;
  if (there.some((one) => one.startsWith(word))) return 0.8;
  if (meantBy(word, KIND_WORDS).some((other) => there.some((one) => one.startsWith(other))))
    return 0.5;
  return loose && there.some((one) => nearly(word, one)) ? 0.4 : 0;
}

/**
 * The tangrams that have every word typed, somewhere, the best first and otherwise in the order
 * given. When `loose`, a word may have a slip in it.
 */
export function rank(typed: string, all: readonly Texts[], loose = false): Found[] {
  const asked = askedIn(typed);
  const whole = wordsOf(typed).join(" ");
  const found: (Found & { score: number })[] = [];
  for (const { id, texts } of all) {
    const words = texts.map(({ text }) => wordsOf(text));
    let score = 0;
    let why: string | undefined;
    const every = asked.every((word) => {
      let best = 0;
      let at = -1;
      texts.forEach(({ kind }, index) => {
        const worth = WORTH[kind] * match(word, words[index]!, loose);
        if (worth > best) [best, at] = [worth, index];
      });
      if (at < 0) return false;
      score += best;
      const { kind, text } = texts[at]!;
      if (SAYS[kind]) why ??= `${SAYS[kind]}: ${text}`;
      return true;
    });
    if (!every) continue;
    const name = wordsOf(id).join(" ");
    if (whole && name === whole) score += 100;
    else if (whole && name.startsWith(whole)) score += 50;
    // The more of its name was typed, the better: with a slip in it, `light` before `light_row`.
    const inName = asked.filter((word) => match(word, wordsOf(id), loose)).length;
    score += (20 * inName) / wordsOf(id).length;
    found.push({ id, score, ...(why !== undefined && { why }) });
  }
  return found
    .sort((a, b) => b.score - a.score)
    .map(({ id, why }) => ({ id, ...(why !== undefined && { why }) }));
}

/** A text in pieces, those that start with a word typed marked, to show what was found. */
export function marked(text: string, typed: string): { text: string; found: boolean }[] {
  const asked = askedIn(typed).sort((a, b) => b.length - a.length);
  if (!asked.length) return [{ text, found: false }];
  const pieces = text.split(new RegExp(`(?<![\\p{L}\\p{N}])(${asked.join("|")})`, "giu"));
  return pieces
    .map((piece, index) => ({ text: piece, found: index % 2 === 1 }))
    .filter((piece) => piece.text);
}
