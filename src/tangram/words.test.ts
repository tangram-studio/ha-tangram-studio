import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { parse } from "yaml";
import { wholeSnapshot } from "./registry-client";
import { resolveInstance, type Tangrams } from "./resolve";
import { OWN_WORDS, fileFor, reworded, wordsIn, type Words } from "./words";

const SHIPPED = join(__dirname, "../../custom_components/tangram_studio/shipped/tangrams");
const WORDS = join(__dirname, "../words");
const shipped: Tangrams = Object.fromEntries(
  readdirSync(SHIPPED).map((file) => [
    file.replace(".yaml", ""),
    {
      file,
      origin: "shipped" as const,
      definition: parse(readFileSync(join(SHIPPED, file), "utf8"), { merge: true }) as unknown,
    },
  ]),
);
/** What stands where words can, and is none. */
const NAMES = new Set(["", "name", "state", "device", "auto", "start", "primary", "16:9"]);
/** Colours that stand as the value of a state or an input. */
for (const color of ["amber", "grey", "blue-grey", "transparent"]) NAMES.add(color);
const texts = new Set<string>();
for (const { definition } of Object.values(shipped))
  reworded(definition, (text) => {
    if (!NAMES.has(text) && !text.startsWith("mdi:")) texts.add(text);
    return text;
  });

it.each(readdirSync(WORDS).filter((file) => file !== "en-GB.json"))(
  "%s has every text of the library, and nothing else",
  (file) => {
    const words = JSON.parse(readFileSync(join(WORDS, file), "utf8")) as Words;
    expect(Object.keys(words).sort()).toEqual([...new Set([...texts, ...OWN_WORDS])].sort());
    for (const [text, said] of Object.entries(words)) {
      expect(said.trim(), text).toBe(said);
      expect(said, text).not.toBe("");
      for (const [gap] of text.matchAll(/\{\w+\}/g))
        if (gap !== "{count}" || text.startsWith("and")) expect(said).toContain(gap);
    }
  },
);

it("finds the file of a language, or of the one it is a kind of", () => {
  const found = (language: string) => fileFor(language)?.replace("../words/", "");
  expect(["de", "de-CH", "pt", "pt-BR", "es-419", "nn", "en-GB"].map(found)).toEqual([
    "de.json",
    "de.json",
    "pt.json",
    "pt-BR.json",
    "es.json",
    "nb.json",
    "en-GB.json",
  ]);
  expect(["en", "zh-Hant", "xx"].map(found)).toEqual([undefined, undefined, undefined]);
});

it("puts the library's texts in it, and leaves everyone's own", async () => {
  const german = await wordsIn("de");
  const mine = {
    file: "mine.yaml",
    origin: "file" as const,
    definition: {
      tangram: "mine",
      render: { type: "button", title: { text: "Batteries" } },
    },
  };
  const { tangrams } = wholeSnapshot({ tangrams: { ...shipped, mine }, errors: [] }, german);
  const drawn = (tangram: string, params = {}) =>
    JSON.stringify(resolveInstance({ tangram, params }, tangrams));
  expect(drawn("batteries")).toContain("Batterien");
  expect(drawn("batteries")).toContain("und {count} weitere");
  expect(drawn("batteries", { title: "Batteries" })).toContain('"Batteries"');
  expect(drawn("mine")).toContain('"Batteries"');
  // A state that Home Assistant names stays as it is, though it is a word of the library's too.
  expect(drawn("thermostats")).toContain('"hvac_action":["heating","preheating"]');
});

it("draws a room's cards from the library, whoever else has a tangram of that name", () => {
  const light = (definition: object) => ({
    file: "light.yaml",
    origin: "file" as const,
    definition: { tangram: "light", ...definition },
  });
  const room = (own: object) => {
    const { tangrams } = wholeSnapshot({
      tangrams: { ...shipped, light: light(own) },
      errors: [],
    });
    const kinds = [{ title: "Lights", domain: ["light"], card: "light" }];
    return JSON.stringify(
      resolveInstance({ tangram: "room", params: { area: "a", kinds } }, tangrams),
    );
  };
  const spacer = { render: { type: "text", title: { text: "Mine" } } };
  expect(room(spacer)).not.toContain("Mine");
  expect(
    room({ extends: "std_light", render: { type: "button", subtitle: { text: "Mine" } } }),
  ).toContain("Mine");
});
