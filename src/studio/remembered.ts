// Choices of how a page is shown, kept in this browser.
/** The tangram looked at last, in the list or in its editor. */
export const CHOSEN = "tangram-studio:list-chosen";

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
