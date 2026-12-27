// Choices of how a page is shown, kept in this browser.
export function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered, then.
  }
}

const CHOSEN = "tangram-studio:list-chosen";
/** The tangram looked at last, in the list or in its editor: in this tab, or else in any. */
export function lastChosen(): string | undefined {
  try {
    return sessionStorage.getItem(CHOSEN) ?? localStorage.getItem(CHOSEN) ?? undefined;
  } catch {
    return undefined;
  }
}
export function rememberChosen(id: string): void {
  remember(CHOSEN, id);
  try {
    sessionStorage.setItem(CHOSEN, id);
  } catch {
    // Not remembered, then.
  }
}
