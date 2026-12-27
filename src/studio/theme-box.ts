import { css, html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import type { Hass } from "../ha/types";
import type { Field } from "../editor/forms";
import type { Box } from "../editor/options-panel";
import type { Snapshot } from "../tangram/registry-client";
import {
  globalThemes,
  splitTheme,
  withAddOns,
  withLook,
  type ThemeChoice,
} from "../tangram/themes";
import { sampleStyles, themeSample } from "./theme-sample";
import { switchByName } from "./ui";

// The box in which a part gets a theme of its own: in the Studio, and in the card editors.

export interface ThemeOf {
  hass: Hass;
  snapshot: Snapshot;
  /** Every theme there is, Home Assistant's own too. */
  choices: readonly ThemeChoice[];
  /** The part's `theme:`. */
  raw: unknown;
  dark: boolean;
  set: (theme: unknown) => void;
  /** The option itself, for a theme by its name. */
  field: Field | undefined;
  form: (field: Field, value: unknown, set: (value: unknown) => void) => unknown;
  /** Whether Home Assistant's own themes are listed. */
  listed: boolean;
  list: () => void;
  link: unknown;
}

/** The look a part has, each drawn as it looks, and the add-ons on top of it. */
export function themeBox(of: ThemeOf): Box {
  const { hass, snapshot, raw, dark, set, field, link } = of;
  const { themes } = snapshot;
  const choices = of.choices.filter(({ value }) => themes?.[value]);
  const ids = choices.filter(({ addOn }) => addOn).map(({ value }) => value);
  const { look, addOns } = splitTheme(raw, ids);
  const global = globalThemes(snapshot);
  const tile = (value: string | undefined, name: string) =>
    html`<button
      class="look-tile"
      aria-pressed=${(look || undefined) === value ? "true" : "false"}
      @click=${() => set(withLook(raw, value, ids))}
    >
      <span>${name}</span>
      ${themeSample(hass, snapshot, [value ?? global.look, ...global.addOns, ...addOns], dark, 1)}
    </button>`;
  // Home Assistant's own have no picture of their own: they are in a list.
  const theirs = field && {
    ...field,
    title: "Home Assistant theme",
    selector: {
      select: {
        mode: "dropdown",
        custom_value: true,
        options: of.choices
          .filter(({ value }) => !themes?.[value])
          .map(({ value, label }) => ({ value, label })),
      },
    },
  };
  const other = look !== undefined && !themes?.[String(look)];
  const some = theirs && (other || theirs.selector.select.options.length > 0);
  const named = (value: unknown) =>
    of.choices.find((one) => one.value === value)?.label ?? String(value);
  const now = [look ? named(look) : "As the dashboard", ...addOns.map(named)].join(" + ");
  const content = () =>
    html`${link === nothing ? nothing : html`<div class="bar end">${link}</div>`}
      <div class="looks" role="group" aria-label="Look">
        ${tile(undefined, "As the dashboard")}
        ${choices.filter(({ addOn }) => !addOn).map(({ value, label }) => tile(value, label))}
      </div>
      ${
        some
          ? !(other || of.listed)
            ? html`<ha-button size="s" appearance="plain" @click=${of.list}
                >Use a Home Assistant theme</ha-button
              >`
            : html`<div class="option">
                ${of.form(theirs, other ? look : undefined, (value) => set(withLook(raw, value, ids)))}
              </div>`
          : nothing
      }
      <div class="on-top" role="group" aria-label="Add-ons on top">
        ${choices
          .filter(({ addOn }) => addOn)
          .map(({ value, label }) => {
            // One used everywhere is on every card, whatever look the card has.
            const always = global.addOns.includes(value) && !addOns.includes(value);
            return html`<label
              @click=${switchByName}
              title=${always ? "On all your tangram cards" : ""}
            >
              <ha-switch
                .checked=${live(always || addOns.includes(value))}
                ?disabled=${always}
                @change=${(event: Event) => {
                  const on = (event.target as HTMLInputElement).checked;
                  const next = on ? [...addOns, value] : addOns.filter((one) => one !== value);
                  set(withAddOns(raw, next, ids));
                }}
              ></ha-switch>
              ${label}
            </label>`;
          })}
      </div>`;
  // Most parts have the dashboard's: the closed box says so.
  return { title: "Theme", said: now, own: raw === undefined ? 0 : 1, content };
}

export const themeBoxStyles = [
  sampleStyles,
  css`
    /* The themes a part can have, each drawn as it looks. */
    .looks {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 150px), 1fr));
      gap: 8px;
    }
    .look-tile {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 8px;
      border: 1px solid var(--divider-color);
      border-radius: 12px;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    .look-tile[aria-pressed="true"] {
      border-color: var(--primary-color);
      box-shadow: 0 0 0 1px var(--primary-color);
    }
    .look-tile:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 2px;
    }
    .look-tile .sample {
      align-self: stretch;
      padding: 8px;
    }
    .theme-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .on-top {
      display: flex;
      flex-wrap: wrap;
      gap: 0 24px;
      margin-top: 8px;
    }
    .on-top label {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      min-height: 40px;
      cursor: pointer;
    }
  `,
];
