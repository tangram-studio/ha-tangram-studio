// Adapter: Home Assistant's forms (`ha-form` and its selectors), its YAML and code editors, and the
// way they are loaded. They come with its dashboards, which may not have been opened yet; it offers
// no way to ask for them, so its panel loader (`partial-panel-resolver`, `_updateRoutes`) is asked
// for a dashboard. Used by the Studio and the card editor.
import { defined, fellBack } from "./status";

export const NAME = "Forms";
const TAGS = ["ha-form", "ha-yaml-editor", "ha-code-editor"];

interface PanelResolver extends HTMLElement {
  hass?: unknown;
  _updateRoutes?: () => void;
  routerOptions?: { routes: Record<string, { load?: () => Promise<unknown> } | undefined> };
}

let loading: Promise<boolean> | undefined;

/** Loads Home Assistant's dashboard elements, forms among them; whether `ha-form` came. */
export function loadHaElements(): Promise<boolean> {
  loading ??= (async () => {
    if (window.loadCardHelpers && customElements.get("ha-form")) return true;
    try {
      if (await defined("partial-panel-resolver")) {
        const resolver = document.createElement("partial-panel-resolver") as PanelResolver;
        resolver.hass = { panels: { tmp: { url_path: "tmp", component_name: "lovelace" } } };
        resolver._updateRoutes?.();
        await resolver.routerOptions?.routes.tmp?.load?.();
      }
    } catch {
      // Said below.
    }
    const ok = await defined("ha-form", 10000);
    if (!ok) fellBack(NAME, "Home Assistant's forms could not be loaded in this version (ha-form)");
    return ok;
  })();
  return loading;
}

export const adapter = {
  name: NAME,
  relies: [...TAGS, "partial-panel-resolver and its _updateRoutes, to load them"],
  used: "every form, YAML and template box in the Studio and the card editor",
  fallback: "none: the Studio's forms are empty, and this list says why",
  async check(): Promise<string | undefined> {
    await loadHaElements();
    const missing = [];
    for (const tag of TAGS) if (!(await defined(tag))) missing.push(tag);
    return missing.length ? `${missing.join(", ")} not defined` : undefined;
  },
};
