// Adapter, checked only: the small elements of Home Assistant's that cards draw with, `ha-card`,
// `ha-icon`, `ha-state-icon` and `ha-svg-icon`, and the Studio's `ha-menu-button`. They are used in
// many places as they are (wrapping each tag would change nothing), and a break shows on every
// card at once; this says which one went.
import { defined } from "./status";

export const NAME = "Basic elements";
const TAGS = ["ha-card", "ha-icon", "ha-state-icon", "ha-svg-icon", "ha-menu-button"];

export const adapter = {
  name: NAME,
  relies: TAGS,
  used: "every card's frame and icons, the Studio's menu button",
  fallback: "none: icons and frames are missing",
  async check(): Promise<string | undefined> {
    const missing = [];
    for (const tag of TAGS) if (!(await defined(tag, 2000))) missing.push(tag);
    return missing.length ? `${missing.join(", ")} not defined` : undefined;
  },
};
