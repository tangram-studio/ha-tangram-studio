// Adapter: the card Home Assistant keeps when one is cut or copied in a dashboard's editor. Its Add
// card dialog offers it, as "Paste card". It is kept in the browser's session storage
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

export const adapter: Adapter = {
  name: "The copied card",
  relies: [`${KEY} in the session storage`, "?edit=1 opening a dashboard's editor"],
  used: "opening a dashboard with a tangram ready to paste",
  fallback: "nothing is there to paste, and the tangram is picked in Add card as any other",
  check: () => undefined,
  checkable: false,
};
