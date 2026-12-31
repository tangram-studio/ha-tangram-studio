import { ownWord } from "../tangram/words";
import type { Hass } from "./types";

type Speaker = Pick<Hass, "localize" | "locale"> | undefined;

/**
 * A word of ours on a card, in the user's language: Home Assistant's own for it, by its key, or
 * else the library's (`src/words/`). In English it is as written here.
 */
export function said(hass: Speaker, english: string, key?: string): string {
  const language = hass?.locale?.language;
  if (!language || language.split("-")[0] === "en") return english;
  return (key && hass?.localize?.(key)) || ownWord(english, language);
}
