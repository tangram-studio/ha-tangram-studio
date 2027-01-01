// The words the library's tangrams show, such as "All off" and "Batteries", in the user's language.
// The tangrams are written in English; `src/words/LANGUAGE.json` gives each text's translation, by
// the English one, and what a file lacks stays English. Only the library's own texts are looked up:
// what somebody types, and the names from Home Assistant, are theirs.
import type { Tangrams } from "./resolve";

export type Words = Readonly<Record<string, string>>;
type Node = Record<string, unknown>;
const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const FILES = import.meta.glob<Words>("../words/*.json", { import: "default" });
/** Languages Home Assistant names in more than one way. */
const SAME: Record<string, string> = { nn: "nb", no: "nb", iw: "he" };

/** The options, and the fields of a list's items, whose value is words to read. */
const READ = new Set(["name", "title", "text", "one", "many", "none", "more", "empty", "default"]);
/** Of a tangram, what is no text it draws: names, and the made-up homes of its variants. */
const LEFT = new Set(["tangram", "description", "variants", "slots"]);

/** The file for a language: its own, or that of the language it is a kind of; none for English. */
export function fileFor(language: string | undefined): string | undefined {
  if (!language) return undefined;
  const base = language.split("-")[0]!;
  return [language, SAME[base] ?? base]
    .map((name) => `../words/${name}.json`)
    .find((path) => Object.hasOwn(FILES, path));
}

const loaded = new Map<string, Words>();

/** The words of a language: at once where they are here or none are needed, else when they come. */
export function wordsIn(
  language: string | undefined,
): Words | undefined | Promise<Words | undefined> {
  const file = fileFor(language);
  if (!file) return undefined;
  return (
    loaded.get(file) ??
    FILES[file]!().then(
      (words) => {
        loaded.set(file, words);
        return words;
      },
      () => undefined,
    )
  );
}

/** What our own cards say that Home Assistant has no word for: `src/ha/said.ts` asks for these. */
export const OWN_WORDS = [
  "Clean spot",
  "Locate",
  "Area not found",
  "Tap",
  "Hold",
  "Double tap",
  "Details",
  "Shift+F10 lists the actions.",
  "Set the volume",
  "Open pop-up",
  "Open link",
  "Go to {path}",
  "Custom action",
  "Decrease {name}",
  "Increase {name}",
  "Navigation",
  "Progress",
] as const;

/** One of them in a language; English until its file is here, which is asked for. */
export function ownWord(english: string, language: string): string {
  const words = loaded.get(fileFor(language) ?? "");
  if (!words) void wordsIn(language);
  return words?.[english] ?? english;
}

/** Goes through the texts of a tangram, giving each what `say` makes of it. */
function inWords(value: unknown, say: (text: string) => string, key?: string): unknown {
  if (typeof value === "string") return key !== undefined && READ.has(key) ? say(value) : value;
  if (Array.isArray(value)) {
    const next = value.map((item) =>
      inWords(item, say, typeof item === "string" ? undefined : key),
    );
    return next.some((item, i) => item !== value[i]) ? next : value;
  }
  if (!isNode(value)) return value;
  let next = value;
  for (const [name, child] of Object.entries(value)) {
    // What a drawing is called is for the Studio's list of parts alone.
    if (name === "name" && (value.type === "shape" || value.type === "canvas")) continue;
    const said = inWords(child, say, name);
    if (said === child) continue;
    if (next === value) next = { ...next };
    next[name] = said;
  }
  return next;
}

/** Of inputs, only what they are left out for: their names and descriptions are the editor's. */
const inputs = (params: Node, say: (text: string) => string): Node =>
  Object.fromEntries(
    Object.entries(params).map(([name, param]) => [
      name,
      isNode(param) && param.default !== undefined && param.type !== "enum"
        ? { ...param, default: inWords(param.default, say, "default") }
        : param,
    ]),
  );

/** A tangram of the library with its texts as `say` gives them. */
export function reworded(definition: unknown, say: (text: string) => string): unknown {
  if (!isNode(definition)) return definition;
  return Object.fromEntries(
    Object.entries(definition).map(([key, value]) => {
      if (LEFT.has(key)) return [key, value];
      return [key, key === "params" && isNode(value) ? inputs(value, say) : inWords(value, say)];
    }),
  );
}

/** These of the library's tangrams in these words. */
export function inTheirWords<T extends { definition: unknown }>(
  of: Record<string, T>,
  words: Words | undefined,
): Record<string, T> {
  if (!words) return of;
  const say = (text: string): string => (Object.hasOwn(words, text) ? words[text]! : text);
  return Object.fromEntries(
    Object.entries(of).map(([id, one]) => [
      id,
      { ...one, definition: reworded(one.definition, say) },
    ]),
  );
}

/** The registry with the library's tangrams in these words; everyone's own as they are. */
export function translated(tangrams: Tangrams, words: Words | undefined): Tangrams {
  if (!words) return tangrams;
  const library = Object.entries(tangrams).filter(([, { origin }]) => origin === "shipped");
  return { ...tangrams, ...inTheirWords(Object.fromEntries(library), words) };
}
