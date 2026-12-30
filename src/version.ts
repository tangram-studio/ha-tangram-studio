export const VERSION: string = __TANGRAM_VERSION__;

/**
 * The folder of the documentation for a version, `0.7/` for 0.7.2 and `1/` for 1.4.0, as `folderOf`
 * in site/scripts/versions.mjs. A development build has the latest.
 */
export function docsFolder(version: string): string {
  const [major, minor] = version.split(".").map(Number);
  if (!major && !minor) return "";
  return major ? `${major}/` : `0.${minor}/`;
}
