// Adapter, checked only: Home Assistant's own controls, which the Studio draws all its buttons,
// fields, choices, notes, tabs and dialogs with, so that it looks and behaves as Home Assistant's
// own pages do. They come with its dashboards, loaded by the Forms adapter. They are used in many
// places as they are (wrapping each tag would change nothing), and a break shows on every page at
// once; this says which one went. What the Studio relies on of each:
// - `ha-button`: `appearance`, `variant`, `size` (`s`), `disabled`, slots `start` and `end`;
// - `ha-icon-button`: `label`, content in its default slot;
// - `ha-select`: `label`, `options` ({value, label}), `value`, `disabled`, and a `selected` event
//   with `detail.value` (it does not change its own value);
// - `ha-dropdown`, `ha-dropdown-item`: slot `trigger`, `value`, slot `icon`, and a `wa-select`
//   event with `detail.item.value`;
// - `ha-input`: `label`, `value`, `placeholder`, and `input` and `change` events;
// - `ha-switch`, `ha-checkbox`: `checked` and a `change` event;
// - `ha-dialog`: `open`, `headerTitle`, `width`, slot `footer`, and a `closed` event; in its
//   footer, `ha-dialog-footer` with slots `primaryAction` and `secondaryAction`;
// - `ha-alert`: `alert-type` and `title`;
// - `ha-expansion-panel`: `header`, `secondary`, `expanded`, `outlined`, slot `leading-icon`, and an
//   `expanded-changed` event with `detail.expanded`;
// - `ha-tab-group`, `ha-tab-group-tab`: `panel`, `active`, slot `nav`, and a `wa-tab-show` event.
import { defined } from "./status";

export const NAME = "Controls";
const TAGS = [
  "ha-button",
  "ha-icon-button",
  "ha-select",
  "ha-dropdown",
  "ha-dropdown-item",
  "ha-input",
  "ha-switch",
  "ha-checkbox",
  "ha-dialog",
  "ha-dialog-footer",
  "ha-alert",
  "ha-expansion-panel",
  "ha-tab-group",
  "ha-tab-group-tab",
];

export const adapter = {
  name: NAME,
  relies: TAGS,
  used: "every button, field, choice, note, tab, panel and dialog in the Studio",
  fallback: "the missing control does not draw",
  async check(): Promise<string | undefined> {
    const missing = [];
    for (const tag of TAGS) if (!(await defined(tag, 2000))) missing.push(tag);
    return missing.length ? `${missing.join(", ")} not defined` : undefined;
  },
};
