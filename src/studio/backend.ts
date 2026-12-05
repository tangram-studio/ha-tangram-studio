import type { Hass } from "../ha/types";
import type { Node } from "../schema/check";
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

interface PanelResolver extends HTMLElement {
  hass?: unknown;
  _updateRoutes?: () => void;
  routerOptions?: { routes: Record<string, { load?: () => Promise<unknown> } | undefined> };
}

/**
 * Forms and cards of Home Assistant come with its dashboards, which may not have been opened yet.
 * It offers no way to ask for them, so this asks its panel loader for a dashboard.
 */
export async function loadHaElements(): Promise<void> {
  if (window.loadCardHelpers && customElements.get("ha-form")) return;
  try {
    await customElements.whenDefined("partial-panel-resolver");
    const resolver = document.createElement("partial-panel-resolver") as PanelResolver;
    resolver.hass = { panels: { tmp: { url_path: "tmp", component_name: "lovelace" } } };
    resolver._updateRoutes?.();
    await resolver.routerOptions?.routes.tmp?.load?.();
  } catch (error) {
    console.warn("Tangram Studio: could not load Home Assistant's dashboard elements", error);
  }
  await customElements.whenDefined("ha-form");
}

/** Opens a page of Home Assistant without loading it all again. */
export function navigate(path: string, replace = false): void {
  if (replace) history.replaceState(null, "", path);
  else history.pushState(null, "", path);
  window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace } }));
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

/** The theme of every tangram card, or none. */
export const setGlobalTheme = (hass: Hass, theme: string | null): Promise<unknown> =>
  hass.connection.sendMessagePromise({ type: "tangram_studio/global_theme", theme });
