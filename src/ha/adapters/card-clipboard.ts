// Adapter: the card Home Assistant keeps when one is cut or copied in a dashboard's editor. Its Add
// card dialog offers it, as "Paste card"; 2026.10 only among the cards of its By card tab, as "Paste
// from clipboard" (its hui-card-picker). It is kept in the browser's session storage
// (`dashboardCardClipboard`, measured in 2026.12's hui-dialog-create-card), read once per page load,
// so the dashboard is opened as a new page.
import type { Adapter } from "./index";

const KEY = "dashboardCardClipboard";

/** Opens a dashboard in its editor with a card ready to paste; false where that cannot be. */
export function openWithCard(url: string, card: Record<string, unknown>): boolean {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(card));
  } catch {
    return false;
  }
  location.assign(`${url}?edit=1`);
  return true;
}

/** What to press in the Add card dialog for the card: its tab first, where it is not on both. */
export function pasteSteps(hass: unknown): { tab?: string; paste: string } {
  const version = (hass as { config?: { version?: string } } | undefined)?.config?.version;
  return version?.startsWith("2026.10.")
    ? { tab: "By card", paste: "Paste from clipboard" }
    : { paste: "Paste card" };
}

export const adapter: Adapter = {
  name: "The copied card",
  relies: [`${KEY} in the session storage`, "?edit=1 opening a dashboard's editor"],
  used: "opening a dashboard with a tangram ready to paste",
  fallback: "nothing is there to paste, and the tangram is picked in Add card as any other",
  check: () => undefined,
  checkable: false,
};
