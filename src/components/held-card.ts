import { css, html, unsafeCSS, type TemplateResult } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { Hass } from "../ha/types";
import type { HaCardConfig } from "../schema/components";

/** A whole card inside another stands on that one's own: no fill, line or shadow around it. */
export const unframed = css`
  tgs-frame.unframed {
    height: auto;
    --tangram-background: transparent;
    --ha-card-background: transparent;
    --tangram-border-width: 0px;
    --ha-card-border-width: 0px;
    --tangram-box-shadow: none;
    --ha-card-box-shadow: none;
    --tangram-on-shadow: none;
    --tangram-backdrop-filter: none;
    --ha-card-backdrop-filter: none;
  }
`;

/** How wide a card is beside a text, in px. */
export const BESIDE = 110;

/** Among sub-buttons: as wide as asked, and in a row of its own as wide as there is room. */
export const heldCard = css`
  ${unframed}
  tgs-frame.held {
    box-sizing: border-box;
    flex: none;
    width: var(--held-width, ${unsafeCSS(BESIDE)}px);
    max-width: 100%;
    /* A button with its icon on top centres its own words, not a card's. */
    text-align: start;
  }
  tgs-frame.held.grows {
    flex: 1 1 ${unsafeCSS(BESIDE)}px;
    min-width: 0;
  }
`;

/**
 * Another card among sub-buttons. A press on it is for it alone; `wide` where the row is its own and
 * not beside a text.
 */
export const heldCardIn = (hass: Hass, config: HaCardConfig, wide = false): TemplateResult =>
  html`<tgs-frame
    class="unframed held ${wide && config.width === undefined ? "grows" : ""}"
    style=${styleMap({ "--held-width": config.width ? `${config.width}px` : undefined })}
    .hass=${hass}
    .config=${config}
  ></tgs-frame>`;
