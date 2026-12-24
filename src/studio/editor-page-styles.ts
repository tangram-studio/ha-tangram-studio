import { css } from "lit";

/** The tangram editor's own styles, beside the Studio's shared ones. */
export const editorStyles = css`
  :host {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .missing {
    padding: 16px;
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
  }
  .tools {
    padding: 8px 16px;
    border-bottom: 1px solid var(--divider-color);
    background: var(--card-background-color);
  }
  /* Messages float over the bottom of the page, so nothing moves when one comes or goes. */
  .messages {
    position: absolute;
    bottom: 16px;
    left: 50%;
    z-index: 6;
    transform: translateX(-50%);
    width: min(640px, calc(100% - 32px));
    display: grid;
    gap: 8px;
  }
  :host([layout="narrow"]) .messages {
    bottom: 80px;
  }
  .messages > ha-alert {
    border-radius: 8px;
    background: var(--card-background-color);
    box-shadow: var(--ha-card-box-shadow, 0 4px 16px rgb(0 0 0 / 0.16));
  }
  /* About and uses, or YAML, across the page. */
  .view {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 12px 16px 32px;
  }
  .view > * {
    max-width: 960px;
    margin-inline: auto;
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
  /* The preview stays in view; what it is tried with scrolls under it, in tabs. */
  :host(:not([layout="narrow"])) .stage {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding-bottom: 0;
  }
  :host(:not([layout="narrow"])) .pinned {
    flex: none;
    max-height: 60%;
    overflow: auto;
  }
  :host(:not([layout="narrow"])) .pinned.together {
    flex: 1;
    max-height: none;
  }
  /* Each variant brings its own values and states, so nothing is tried with here. */
  .pinned.together + .below {
    display: none;
  }
  :host([layout="narrow"]) .pinned.together {
    position: static;
    max-height: none;
  }
  :host(:not([layout="narrow"])) .below {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding-bottom: 32px;
  }
  :host([layout="narrow"]) .pinned {
    position: sticky;
    top: 0;
    z-index: 2;
    max-height: 55vh;
    overflow: auto;
    background: var(--primary-background-color);
  }
  .below > ha-tab-group {
    display: block;
    max-width: 760px;
    margin: 8px auto 0;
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
  .tools > ha-tab-group {
    --track-color: transparent;
    flex: none;
    align-self: end;
    margin-bottom: -8px;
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
    gap: 4px;
    height: auto;
    min-height: 48px;
    padding: 8px 4px;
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
    gap: 8px;
  }
  .switch button[aria-pressed="true"] {
    color: var(--primary-color);
    box-shadow: inset 0 -2px var(--primary-color);
  }
  :host([layout="narrow"]) .switch button[aria-pressed="true"] {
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
    white-space: nowrap;
  }
  /* In a narrow list the type is cut first, then the name; never what is required. */
  .item .name {
    white-space: nowrap;
  }
  .item .kind {
    flex: 0 1000 auto;
  }
  .item .need {
    flex: none;
    margin-inline-start: -4px;
  }
  /* What a use has to give stands out from what it may. */
  .item .required {
    color: var(--primary-text-color);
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
    margin-inline-start: 16px;
    padding-inline-start: 8px;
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
    gap: 8px;
    padding-block: 4px;
    padding-inline: 8px 0;
    font-size: 12px;
    color: var(--secondary-text-color);
  }
  /* Add, at the end of the Parameters heading; a list's label grows to put it at the end too. */
  h2.bar > ha-button {
    margin-inline-start: auto;
    flex: none;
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
    gap: 8px;
    margin: 0 auto 8px;
    max-width: 760px;
  }
  .palette .tangrams {
    flex-basis: 100%;
    text-align: center;
  }
  .palette .tangrams summary {
    width: fit-content;
    margin-inline: auto;
    cursor: pointer;
    color: var(--secondary-text-color);
    font-size: 14px;
    margin-bottom: 8px;
  }
  .palette .chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 12px 4px 8px;
    border: 1px solid var(--divider-color);
    border-radius: 999px;
    background: var(--card-background-color);
    font-size: 14px;
    --mdc-icon-size: 18px;
    cursor: grab;
    touch-action: none;
  }
  .palette .chip:hover {
    border-color: var(--primary-color);
  }
  .samples {
    max-width: 760px;
    margin: 16px auto 0;
  }
  .center {
    text-align: center;
  }
  /* Each column starts with one row of the same height: its title, or the preview's tools. */
  .head,
  .stage-tools {
    min-height: 40px;
    align-items: center;
  }
  .head {
    flex-wrap: nowrap;
  }
  .head h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 500;
    line-height: 40px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .head + h2.small {
    margin-top: 8px;
  }
  .stage-tools {
    margin-bottom: 12px;
    flex-wrap: wrap;
  }
  /* A long trail goes on to a second line, so the part's own name is always whole. */
  h2.where {
    display: flex;
    flex-wrap: wrap;
    gap: 0 4px;
    min-width: 0;
  }
  h2.where > span {
    flex: none;
    max-width: 100%;
    overflow-wrap: anywhere;
  }
  h2.where > .dim {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  h2.where > a {
    white-space: nowrap;
    text-decoration: none;
  }
  h2.where > a:hover {
    text-decoration: underline;
  }
  /* The form of a repeat or a condition. */
  .around {
    display: grid;
    gap: 12px;
    margin-block: 8px 16px;
  }
  .around > * {
    min-width: 0;
    margin: 0;
  }
  .look {
    position: relative;
  }
  /* In the browser's top layer, so that the preview's pane does not cut it (placeLook). */
  .look .popover {
    position: fixed;
    inset: auto;
    margin: 0;
    box-sizing: border-box;
    display: grid;
    gap: 12px;
    /* Light, dark and the two shipped add-ons in one line. */
    width: min(420px, calc(100vw - 16px));
    overflow: auto;
    color: var(--primary-text-color);
    padding: 16px;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    background: var(--card-background-color);
    box-shadow: var(--ha-card-box-shadow, 0 4px 16px rgb(0 0 0 / 0.16));
  }
  .variants input,
  /* Light or dark, a line, then the add-ons. */
  .modes {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .modes .add-ons {
    padding-inline-start: 8px;
    border-inline-start: 1px solid var(--divider-color);
  }
  .bar select {
    font: inherit;
    color: inherit;
    background: var(--card-background-color);
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    padding: 4px 8px;
  }
  /* All at once: as many columns of the preview's width as fit, each variant named above it. */
  .side {
    display: grid;
    grid-template-columns: repeat(auto-fill, min(100%, var(--column)));
    justify-content: center;
    align-items: start;
    gap: 16px 24px;
  }
  .side figure {
    margin: 0;
    min-width: 0;
  }
  .side .frame {
    margin: 0;
  }
  .side figcaption {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 8px;
    min-width: 0;
    white-space: nowrap;
  }
  .side figcaption .dim {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .link-like {
    border: 0;
    background: none;
    padding: 0;
    min-height: 0;
    font-weight: 500;
    color: var(--tgs-link-color);
  }
  .uses li {
    margin-bottom: 12px;
  }
  h4.where-used {
    margin: 12px 0 0;
    font-size: 14px;
    font-weight: 500;
  }
  .uses-table {
    width: 100%;
    border-collapse: collapse;
  }
  .uses-table td {
    padding: 4px 0;
    border-bottom: 1px solid var(--divider-color);
    vertical-align: middle;
    font-size: 14px;
  }
  .uses-table td.act {
    width: 40px;
  }
  .uses-table .set {
    margin-inline-end: 16px;
    overflow-wrap: anywhere;
  }
  /* The last press in a demo, on one line kept for it, so nothing moves when one comes. */
  .played {
    max-width: 760px;
    min-height: 20px;
    margin: 4px auto 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    text-align: center;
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
    margin: 12px 0;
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
    padding-left: 16px;
    line-height: 1.7;
    overflow-wrap: anywhere;
  }
`;
