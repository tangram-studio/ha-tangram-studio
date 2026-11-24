import { LitElement, css } from "lit";
import type { Hass } from "../ha/types";

/** Base of every component element: it gets Home Assistant and its validated configuration. */
export abstract class Part<Config> extends LitElement {
  static override properties = { hass: { attribute: false }, config: { attribute: false } };
  declare hass: Hass;
  declare config: Config;
}

export const shared = css`
  :host {
    --tgs-radius: var(--tangram-border-radius, var(--ha-card-border-radius, 12px));
    --tgs-surface: var(
      --tangram-surface-color,
      color-mix(in srgb, var(--primary-text-color) 7%, transparent)
    );
    box-sizing: border-box;
    font-family: var(--ha-font-family-body, Roboto, sans-serif);
    color: var(--primary-text-color);
  }
  :focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
`;
