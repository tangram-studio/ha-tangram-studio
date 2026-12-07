// Every part of Home Assistant's frontend this library relies on that is not promised to custom
// cards, each behind one adapter (docs/proposal-adapters.md). Each says what it relies on, checks
// that it is there, and falls back in one stated way, said once in the console.
import { adapter as actions } from "./actions";
import { adapter as appRoot } from "./app-root";
import { adapter as basics } from "./basics";
import { adapter as cardFeatures } from "./card-features";
import { adapter as cardHelpers } from "./card-helpers";
import { adapter as forms } from "./forms";
import { adapter as haEditors } from "./ha-editors";
import { fallbacks } from "./status";

export interface Adapter {
  name: string;
  /** The parts of Home Assistant's frontend it relies on. */
  relies: readonly string[];
  /** What of this library uses it. */
  used: string;
  /** What happens where it is missing. */
  fallback: string;
  /** Undefined when it holds; otherwise what is wrong. */
  check(): string | undefined | Promise<string | undefined>;
  /** False where it cannot be checked without acting. */
  checkable?: boolean;
}

/** Home Assistant's frontend version these were last checked on (dev Home Assistant). */
export const CHECKED_ON = "2026.12.0";

export const ADAPTERS: readonly Adapter[] = [
  basics,
  forms,
  cardHelpers,
  cardFeatures,
  haEditors,
  appRoot,
  actions,
];

export interface Checked {
  adapter: Adapter;
  /** "ok", "unchecked", or what is wrong. */
  result: string;
}

/** Every adapter checked, one after another, on this page. */
export async function checkAll(): Promise<Checked[]> {
  const out: Checked[] = [];
  for (const adapter of ADAPTERS) {
    let result: string;
    if (adapter.checkable === false) result = "unchecked";
    else {
      try {
        result = (await adapter.check()) ?? "ok";
      } catch (error) {
        result = error instanceof Error ? error.message : String(error);
      }
    }
    const fell = fallbacks().get(adapter.name);
    out.push({ adapter, result: result === "ok" && fell ? fell : result });
  }
  return out;
}
