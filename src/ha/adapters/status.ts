// What each adapter fell back from, on this page, so it is said once and the Studio can list it.

const fallen = new Map<string, string>();

/** Notes that an adapter could not use Home Assistant's part and fell back; logged once. */
export function fellBack(adapter: string, why: string): void {
  if (fallen.has(adapter)) return;
  fallen.set(adapter, why);
  console.warn(`Tangram Studio: ${adapter}: ${why}`);
}

/** The adapters that fell back on this page, with why. */
export const fallbacks = (): ReadonlyMap<string, string> => fallen;

/** Waits for an element to be defined, at most `ms`; whether it is. */
export async function defined(tag: string, ms = 5000): Promise<boolean> {
  if (customElements.get(tag)) return true;
  await Promise.race([
    customElements.whenDefined(tag),
    new Promise((resolve) => setTimeout(resolve, ms)),
  ]);
  return customElements.get(tag) !== undefined;
}
