// Adapter: Home Assistant's card features (`hui-card-features`). The element comes with its tile
// card, so it is loaded by making one.
import { createCard } from "./card-helpers";
import { defined, fellBack } from "./status";

export const NAME = "Card features";
export const FEATURES_TAG = "hui-card-features";

let loading: Promise<boolean> | undefined;

/** Whether Home Assistant's card features can be used, loading them the first time. */
export function loadFeatures(entity: string): Promise<boolean> {
  if (customElements.get(FEATURES_TAG)) return Promise.resolve(true);
  loading ??= (async () => {
    await createCard({ type: "tile", entity, features: [{ type: "toggle" }] });
    const ok = await defined(FEATURES_TAG);
    if (!ok) {
      loading = undefined;
      fellBack(
        NAME,
        `Home Assistant's card features cannot be loaded in this version (${FEATURES_TAG})`,
      );
    }
    return ok;
  })();
  return loading;
}

export const adapter = {
  name: NAME,
  relies: [FEATURES_TAG, "its properties hass, context, features, position, columns, color"],
  used: "card features on a button",
  fallback: "a message in place of the features",
  async check(): Promise<string | undefined> {
    if (!(await loadFeatures("sun.sun"))) return `${FEATURES_TAG} is not defined`;
    const element = document.createElement(FEATURES_TAG) as HTMLElement & Record<string, unknown>;
    const missing = ["hass", "context", "features"].filter((key) => !(key in element));
    return missing.length ? `${FEATURES_TAG} has no ${missing.join(", ")}` : undefined;
  },
};
