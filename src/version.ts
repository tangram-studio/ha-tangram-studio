/** A script that reads the sources without building them has a development version. */
export const VERSION: string =
  typeof __TANGRAM_VERSION__ === "undefined" ? "0.0.0" : __TANGRAM_VERSION__;

const partsOf = (version: string): number[] =>
  (version.match(/\d+/g) ?? []).slice(0, 3).map(Number);

/**
 * Why a tangram or a theme cannot be used by a version, where it says that it needs a later one
 * (`min_version`). Asked before anything else of it is read: what that version added would only be
 * unknown here. A development build has everything.
 */
export function tooNew(definition: unknown, version = VERSION): string | undefined {
  const needs = (definition as { min_version?: unknown } | null | undefined)?.min_version;
  if (needs === undefined || !partsOf(version).some(Boolean)) return undefined;
  const here = partsOf(version);
  const wanted = partsOf(String(needs));
  const first = [0, 1, 2].find((i) => (wanted[i] ?? 0) !== (here[i] ?? 0));
  return first !== undefined && (wanted[first] ?? 0) > (here[first] ?? 0)
    ? `it needs Tangram Studio ${String(needs)} or later, and this is ${version}`
    : undefined;
}

/**
 * The folder of the documentation for a version, `0.7/` for 0.7.2 and `1/` for 1.4.0, as `folderOf`
 * in site/scripts/versions.mjs. A development build has the latest.
 */
export function docsFolder(version: string): string {
  const [major, minor] = version.split(".").map(Number);
  if (!major && !minor) return "";
  return major ? `${major}/` : `0.${minor}/`;
}
