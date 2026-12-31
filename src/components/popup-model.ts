// What pop-ups (S9) need to know, kept apart from the elements so it can be tested on its own.
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { COMPONENT_LEVEL, type ComponentConfig, type PopupConfig } from "../schema/components";
import type { Resolved } from "../tangram/resolve";
import { readHash } from "./address";

/** What `{ action: popup }` and `fire-dom-event`'s `tangram_popup` give. */
export interface PopupRequest {
  /** The pop-up with this hash, on the same dashboard. */
  popup?: string;
  /** Or a tangram, which need not be on any dashboard. */
  tangram?: string;
  params?: Record<string, unknown>;
  slots?: Record<string, unknown>;
}

/** The request in an action or a `fire-dom-event`, or undefined for one that names nothing. */
export function requestOf(value: unknown): PopupRequest | undefined {
  if (!isNode(value)) return undefined;
  const { popup, tangram, params, slots } = value;
  if (typeof popup === "string" && popup) return { popup: popup.replace(/^#/, "") };
  if (typeof tangram !== "string" || !tangram) return undefined;
  return {
    tangram,
    ...(isNode(params) && { params }),
    ...(isNode(slots) && { slots }),
  };
}

/**
 * What a tangram opened by an action shows: its pop-up, or the cards of its section, or the one
 * card it is, in a pop-up without a header.
 */
export function popupOf(result: Resolved): { ok: true; config: PopupConfig } | { error: string } {
  if (!result.ok) return { error: result.errors.join("; ") };
  const config: ComponentConfig = result.config;
  if (config.type === "popup") return { ok: true, config };
  if (config.type === "section") {
    const cards = config.cards.filter((card) => card.type !== "popup");
    return { ok: true, config: titled(cards) };
  }
  if (COMPONENT_LEVEL[config.type] !== "card") {
    return { error: `a pop-up shows cards, and this tangram is a ${config.type}` };
  }
  // A group with a heading and nothing of its own to say: its heading is the pop-up's.
  if (config.type === "group" && config.cards[0]?.type === "heading") {
    const [heading, ...cards] = config.cards;
    return {
      ok: true,
      config: {
        type: "popup",
        header: [without(heading as Node, "grid_options")],
        cards: [{ ...config, cards }],
      } as PopupConfig,
    };
  }
  return { ok: true, config: titled([config]) };
}

const without = (node: Node, key: string): Node =>
  Object.fromEntries(Object.entries(node).filter(([name]) => name !== key));

/** Cards in a pop-up, a heading that they begin with in its header, beside the close button. */
function titled(cards: { type: string }[]): PopupConfig {
  const [first, ...rest] = cards;
  return (
    first?.type === "heading" && rest.length
      ? { type: "popup", header: [without(first as Node, "grid_options")], cards: rest }
      : { type: "popup", cards }
  ) as PopupConfig;
}

/** The address without its hash, so closing a pop-up opened from a link stays on the page. */
export const withoutHash = (href: string): string => href.replace(/#.*$/, "");

/** Whether the address shows the pop-up of this hash. */
export const isShown = (hash: string | undefined, at: string): boolean =>
  hash !== undefined && hash !== "" && readHash(at) === hash;

/**
 * A name for the dialog, for screen readers: the title of the first part of its header that has
 * one, else that part's entity's name. One card alone is looked at the same way, and `other` is what
 * a pop-up that has no such name is called.
 */
export function nameOf(config: PopupConfig, hass: Hass | undefined, other?: string): string {
  const alone = config.cards?.length === 1 ? config.cards : [];
  for (const part of [...(config.header ?? []), ...alone] as unknown[]) {
    if (!isNode(part)) continue;
    const first: unknown = [part.title].flat()[0];
    if (isNode(first) && typeof first.text === "string" && first.text) return first.text;
    if (typeof part.name === "string" && part.name) return part.name;
    const area = [isNode(first) ? first.area : undefined, part.area].find(
      (one) => typeof one === "string",
    ) as string | undefined;
    if (area) return hass?.areas?.[area]?.name ?? area;
    const entity = typeof part.entity === "string" ? part.entity : undefined;
    const friendly = entity && hass?.states[entity]?.attributes.friendly_name;
    if (typeof friendly === "string") return friendly;
  }
  return other ?? (config.hash ? `Pop-up ${config.hash}` : "Pop-up");
}

/** How far down a sheet has to be pulled to close, in pixels, or how fast (pixels a millisecond). */
export const SWIPE = { distance: 80, speed: 0.5 };

/** Whether a pull down by `dy` pixels in `ms` milliseconds closes the sheet. */
export const swipeCloses = (dy: number, ms: number): boolean =>
  dy > SWIPE.distance || (dy > 20 && dy / Math.max(ms, 1) > SWIPE.speed);
