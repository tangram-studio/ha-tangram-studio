import { announceLocation } from "../ha/adapters/app-root";
import type { Hass } from "../ha/types";
import type { Node } from "../schema/check";
import type { ThemeNames } from "../tangram/themes";
import type { Dashboard } from "./usage";

/** Stores a tangram; without a revision it must be a new one. Returns the new revision. */
export async function saveTangram(
  hass: Hass,
  definition: Node,
  revision?: string,
): Promise<string> {
  const result = await hass.connection.sendMessagePromise<{ revision: string }>({
    type: "tangram_studio/save",
    definition,
    ...(revision !== undefined && { revision }),
  });
  return result.revision;
}

export const deleteTangram = (hass: Hass, tangram: string, revision: string): Promise<unknown> =>
  hass.connection.sendMessagePromise({ type: "tangram_studio/delete", tangram, revision });

/** The text of the file a tangram is in. */
export const readFile = (
  hass: Hass,
  tangram: string,
): Promise<{ text: string; revision: string }> =>
  hass.connection.sendMessagePromise({ type: "tangram_studio/read_file", tangram });

/** Writes the text, unless it says anything but `definition`. Returns the new revision. */
export async function saveFile(
  hass: Hass,
  tangram: string,
  text: string,
  revision: string,
  definition: Node,
): Promise<string> {
  const result = await hass.connection.sendMessagePromise<{ revision: string }>({
    type: "tangram_studio/save_file",
    tangram,
    text,
    revision,
    definition,
  });
  return result.revision;
}

export const renameTangram = (
  hass: Hass,
  tangram: string,
  to: string,
  revision: string,
  update: boolean,
): Promise<{ changed: number; failed: string[] }> =>
  hass.connection.sendMessagePromise({
    type: "tangram_studio/rename",
    tangram,
    to,
    revision,
    update,
  });

export const messageOf = (error: unknown): string =>
  typeof error === "object" && error !== null && "message" in error
    ? String(error.message)
    : String(error);

/** Every dashboard whose configuration can be read; a generated one has none. */
export async function loadDashboards(hass: Hass): Promise<Dashboard[]> {
  const { connection } = hass;
  const listed = await connection.sendMessagePromise<
    { url_path: string | null; title?: string; mode?: string }[]
  >({ type: "lovelace/dashboards/list" });
  const all: typeof listed = [{ url_path: null, title: "Overview" }, ...listed];
  const loaded = await Promise.all(
    all.map(async ({ url_path, title, mode }) => {
      try {
        const config = await connection.sendMessagePromise<unknown>({
          type: "lovelace/config",
          url_path,
        });
        const url = `/${url_path ?? "lovelace"}`;
        return [{ title: title ?? url_path ?? "Overview", url, config, fixed: mode === "yaml" }];
      } catch {
        return [];
      }
    }),
  );
  return loaded.flat();
}

/** Opens a page of Home Assistant without loading it all again. */
export function navigate(path: string, replace = false): void {
  if (replace) history.replaceState(null, "", path);
  else history.pushState(null, "", path);
  announceLocation(replace);
}

/** Stores a theme made in the Studio; without a revision it must be a new one. */
export async function saveTheme(hass: Hass, definition: Node, revision?: string): Promise<string> {
  const result = await hass.connection.sendMessagePromise<{ revision: string }>({
    type: "tangram_studio/save_theme",
    definition,
    ...(revision !== undefined && { revision }),
  });
  return result.revision;
}

export const deleteTheme = (hass: Hass, theme: string, revision: string): Promise<unknown> =>
  hass.connection.sendMessagePromise({ type: "tangram_studio/delete_theme", theme, revision });

/** Puts an add-on on the cards of these users only, in place of everyone's; of nobody with none. */
export const setThemePeople = (hass: Hass, theme: string, users: string[]): Promise<unknown> =>
  hass.connection.sendMessagePromise({ type: "tangram_studio/theme_people", theme, users });

/** The theme of every tangram card, or none. */
export const setGlobalTheme = (hass: Hass, theme: ThemeNames | null): Promise<unknown> =>
  hass.connection.sendMessagePromise({ type: "tangram_studio/global_theme", theme });

/** Takes the library's new version of these, in place of the one kept since before an update. */
export const useNew = (hass: Hass, tangrams: string[], themes: string[]): Promise<unknown> =>
  hass.connection.sendMessagePromise({ type: "tangram_studio/use_new", tangrams, themes });

/** The Import page, which goes back to the page it was opened from. */
export const importFrom = (page: "_themes" | "_new"): string =>
  `/tangram-studio/_import?from=${page}`;

/** Where the arrow of a page that is under another one goes. */
export function backFrom(page: string): { path: string; label: string } {
  const from = page === "_import" ? new URLSearchParams(location.search).get("from") : undefined;
  if (from === "_themes") return { path: "/tangram-studio/_themes", label: "Back to Themes" };
  if (from === "_new" || page === "_from")
    return { path: "/tangram-studio/_new", label: "Back to New tangram" };
  return { path: "/tangram-studio", label: "Back to all tangrams" };
}
