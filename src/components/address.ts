/** Part of an address as it was typed; one that is not encoded properly, as it stands. */
export function decoded(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** The address's hash, without its `#`. */
export const readHash = (hash: string): string => decoded(hash.replace(/^#/, ""));
