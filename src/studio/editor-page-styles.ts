import { css } from "lit";

/** The tangram editor's own styles, beside the Studio's shared ones. */
export const editorStyles = css`
  :host {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 8px 0;
  }
  .tabs [aria-selected="true"] {
    border-color: var(--primary-color);
    background: color-mix(in srgb, var(--primary-color) 14%, transparent);
    font-weight: 600;
  }
  .tools {
    padding: 8px 16px;
    border-bottom: 1px solid var(--divider-color);
    background: var(--card-background-color);
  }
  .messages:not(:empty) {
    padding: 8px 16px 0;
    display: grid;
    gap: 8px;
  }
  .panes {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(200px, 270px) minmax(0, 1fr) minmax(300px, 400px);
  }
  nav,
  aside,
  .stage {
    overflow: auto;
    padding: 12px 16px 32px;
  }
  nav {
    border-inline-end: 1px solid var(--divider-color);
  }
  aside {
    border-inline-start: 1px solid var(--divider-color);
    background: var(--card-background-color);
  }
  .stage {
    container-type: inline-size;
  }
  .narrow-only {
    display: none;
  }
  /* A narrow preview pane: its buttons keep their icons, and the variants become a menu. */
  @container (max-width: 900px) {
    .stage .wide-only {
      display: none;
    }
    .stage .narrow-only {
      display: revert;
    }
  }
  @container (max-width: 760px) {
    .stage .label {
      display: none;
    }
    .stage select {
      max-width: 160px;
    }
  }
  .tools {
    flex-wrap: nowrap;
  }
  .tools .grow {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tools > button {
    flex: none;
  }
  .more {
    position: relative;
    flex: none;
  }
  .more > button {
    width: 36px;
    padding: 0;
    justify-content: center;
  }
  .more .menu {
    position: absolute;
    inset-inline-end: 0;
    top: calc(100% + 4px);
    z-index: 5;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    min-width: 180px;
    padding: 6px;
    border: 1px solid var(--divider-color);
    border-radius: 10px;
    background: var(--card-background-color);
    box-shadow: 0 4px 16px rgb(0 0 0 / 20%);
  }
  .more .menu button {
    justify-content: flex-start;
  }
  :host([layout="medium"]) .panes {
    grid-template-columns: minmax(0, 1fr) minmax(300px, min(380px, 40%));
  }
  .sidepanel {
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-inline-start: 1px solid var(--divider-color);
    background: var(--card-background-color);
  }
  .sidepanel > nav,
  .sidepanel > aside {
    flex: 1;
    min-height: 0;
    border: 0;
  }
  :host([layout="narrow"]) .panes {
    display: block;
    overflow: auto;
  }
  :host([layout="narrow"]) .panes > * {
    overflow: visible;
    border: 0;
    padding-inline: 12px;
  }
  .switch {
    display: flex;
    flex: none;
    border-bottom: 1px solid var(--divider-color);
  }
  :host([layout="narrow"]) .switch {
    border-bottom: 0;
    border-top: 1px solid var(--divider-color);
    background: var(--card-background-color);
    padding-bottom: env(safe-area-inset-bottom);
  }
  .switch button {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    height: auto;
    min-height: 48px;
    padding: 6px 4px;
    border: 0;
    border-radius: 0;
    background: none;
    color: var(--secondary-text-color);
    font-size: 12px;
  }
  :host([layout="medium"]) .switch button {
    flex-direction: row;
    justify-content: center;
    font-size: 14px;
    gap: 6px;
  }
  .switch button[aria-selected="true"] {
    color: var(--primary-color);
    font-weight: 600;
    box-shadow: inset 0 -2px var(--primary-color);
  }
  :host([layout="narrow"]) .switch button[aria-selected="true"] {
    box-shadow: inset 0 2px var(--primary-color);
  }
  .item {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 8px;
    width: 100%;
    height: 34px;
    padding: 0 8px;
    border: 0;
    background: none;
    text-align: start;
  }
  .item ha-icon {
    --mdc-icon-size: 18px;
    flex: none;
    color: var(--secondary-text-color);
  }
  .item span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .item .dim {
    font-size: 12px;
    margin-inline-start: auto;
  }
  .item[aria-current="true"] {
    background: color-mix(in srgb, var(--primary-color) 18%, transparent);
  }
  .movable {
    display: flex;
    align-items: center;
  }
  .movable .item {
    flex: 1;
    min-width: 0;
  }
  .drag {
    display: flex;
    flex: none;
    padding: 4px 0;
    cursor: grab;
    touch-action: none;
    color: var(--secondary-text-color);
  }
  .drag ha-icon {
    --mdc-icon-size: 16px;
  }
  .children {
    margin-inline-start: 14px;
    padding-inline-start: 6px;
    border-inline-start: 1px solid var(--divider-color);
  }
  .diff {
    max-height: 40vh;
    overflow: auto;
    margin: 8px 0;
    font-size: 12px;
    line-height: 1.5;
  }
  .diff .added {
    background: color-mix(in srgb, var(--success-color, #43a047) 25%, transparent);
  }
  .diff .removed {
    background: color-mix(in srgb, var(--error-color) 22%, transparent);
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .check input {
    height: 18px;
  }
  .group {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 8px;
    font-size: 12px;
    color: var(--secondary-text-color);
  }
  .group select,
  .add {
    margin-inline-start: auto;
    height: 26px;
    padding: 0 4px;
    font-size: 12px;
    max-width: 96px;
  }
  .frame {
    margin: 0 auto;
    max-width: 100%;
    padding: 16px;
    border: 1px dashed var(--divider-color);
    border-radius: 12px;
  }
  .frame.arranging {
    border-style: solid;
    border-color: var(--primary-color);
    cursor: default;
    touch-action: none;
    user-select: none;
  }
  .palette {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
    margin: 0 auto 8px;
    max-width: 760px;
  }
  .palette .tangrams {
    flex-basis: 100%;
    text-align: center;
  }
  .palette .tangrams summary {
    cursor: pointer;
    color: var(--secondary-text-color);
    font-size: 13px;
    margin-bottom: 6px;
  }
  .palette .chip {
    cursor: grab;
    touch-action: none;
  }
  .samples {
    max-width: 760px;
    margin: 16px auto 0;
  }
  .center {
    text-align: center;
  }
  .variants {
    margin-bottom: 12px;
    flex-wrap: wrap;
  }
  .variants input,
  .bar select {
    font: inherit;
    color: inherit;
    background: var(--card-background-color);
    border: 1px solid var(--divider-color);
    border-radius: 6px;
    padding: 4px 6px;
  }
  .side {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    justify-content: center;
  }
  .side figure {
    margin: 0;
    max-width: 100%;
  }
  .side figcaption {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 6px;
  }
  .link-like {
    border: 0;
    background: none;
    padding: 0;
    min-height: 0;
    font-weight: 500;
    color: var(--tgs-link-color);
  }
  .given {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 2px 8px;
    margin: 4px 0;
    font-size: 0.9em;
  }
  .given dt {
    color: var(--secondary-text-color);
  }
  .given dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .uses li {
    margin-bottom: 10px;
  }
  /* Live is marked in the error colour, as the preview that it reaches Home Assistant from. */
  .live-switch.on {
    color: var(--error-color, #db4437);
    border-color: var(--error-color, #db4437);
  }
  .played {
    max-width: 760px;
    margin: 4px auto;
    padding-inline-start: 20px;
    color: var(--secondary-text-color);
  }
  details {
    border-top: 1px solid var(--divider-color);
  }
  summary {
    display: flex;
    align-items: center;
    min-height: 44px;
    cursor: pointer;
    font-weight: 500;
  }
  summary::before {
    content: "›";
    width: 18px;
    transition: transform 0.15s;
  }
  details[open] > summary::before {
    transform: rotate(90deg);
  }
  summary .link {
    margin: 0 0 0 auto;
  }
  label {
    display: grid;
    gap: 4px;
    margin: 10px 0;
    font-size: 12px;
    color: var(--secondary-text-color);
  }
  label > * {
    font-size: 14px;
    color: var(--primary-text-color);
  }
  ha-form {
    display: block;
  }
  ul.uses {
    margin: 4px 0;
    padding-left: 18px;
    line-height: 1.7;
    overflow-wrap: anywhere;
  }
`;
