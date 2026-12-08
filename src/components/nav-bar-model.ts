// What the nav bar (S10) needs to know, kept apart from the elements so it can be tested on its own.
import type { Hass } from "../ha/types";
import type { Action, BadgeConfig } from "../schema/components";

type Badge = Omit<BadgeConfig, "type">;

/** Where the page is: its path and its hash. */
export interface Place {
  pathname: string;
  hash: string;
}

const pathOf = (path: string): string => path.replace(/[?#].*$/, "").replace(/\/+$/, "");

/**
 * Whether pressing the badge goes where the page is now: a `navigate` to this view (or to this
 * `#hash`), or a pop-up that is open. "aria-current" then says which kind it is.
 */
export function currentOf(action: Action | undefined, at: Place): "page" | "true" | undefined {
  if (!action) return undefined;
  const hash = decodeURIComponent(at.hash.replace(/^#/, ""));
  if (action.action === "popup" && typeof action.popup === "string") {
    return action.popup.replace(/^#/, "") === hash && hash !== "" ? "true" : undefined;
  }
  if (action.action !== "navigate" || typeof action.navigation_path !== "string") return undefined;
  const target = action.navigation_path;
  if (target.startsWith("#")) return target.slice(1) === hash && hash !== "" ? "true" : undefined;
  const sameView = pathOf(target) === pathOf(at.pathname);
  const wanted = target.includes("#") ? target.slice(target.indexOf("#") + 1) : undefined;
  if (!sameView) return undefined;
  if (wanted === undefined) return "page";
  return wanted === hash ? "true" : undefined;
}

/** The badges, those whose entity changed last first when asked; ties keep their order. */
export function ordered(badges: Badge[], order: string | undefined, hass: Hass): Badge[] {
  if (order !== "last_changed") return badges;
  const when = (badge: Badge): number => {
    const entity = typeof badge.entity === "string" ? hass.states[badge.entity] : undefined;
    const time = entity ? Date.parse(entity.last_changed) : NaN;
    return Number.isNaN(time) ? -Infinity : time;
  };
  return badges
    .map((badge, index) => ({ badge, index, time: when(badge) }))
    .sort((a, b) => b.time - a.time || a.index - b.index)
    .map(({ badge }) => badge);
}
