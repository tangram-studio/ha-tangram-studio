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
  .tools {
    min-height: 56px;
    padding: 4px 16px 4px 12px;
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
  .view {
    display: flex;
    flex-direction: column;
  }
  .view > * {
    box-sizing: border-box;
    flex: none;
    width: 100%;
    max-width: 960px;
    margin-inline: auto;
  }
  /* About and uses: a card for each question it answers. */
  .box {
    margin-bottom: 16px;
    padding: 16px;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    background: var(--card-background-color);
  }
  .box > h2:first-child {
    margin: 0 0 12px;
  }
  .count {
    margin-inline-start: 4px;
    font-weight: 400;
    color: var(--secondary-text-color);
  }
  h3.where-used {
    letter-spacing: normal;
    text-transform: none;
    margin: 16px 0 4px;
    font-size: 14px;
    font-weight: 500;
  }
  /* The file as text takes what the page has left. */
  .whole-file {
    --code-mirror-height: 100%;
    display: block;
    flex: 1 1 320px;
    min-height: 320px;
    overflow: hidden;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
  }
  .panes {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  /* The card at its own width, and all the rest of the page for what is changed. */
  .panes.both {
    grid-template-columns: minmax(0, min(var(--card, 470px), 58%)) minmax(0, 1fr);
  }
  .stage {
    display: flex;
    flex-direction: column;
    min-height: 0;
    container-type: inline-size;
  }
  .both > .stage {
    border-inline-end: 1px solid var(--divider-color);
  }
  /* The rows over the card stay; the card, its parts and its inputs scroll under them. */
  .stage-tools,
  .acts {
    flex: none;
    padding-inline: 16px;
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 0 16px 32px;
  }
  aside {
    min-height: 0;
    overflow: auto;
    padding: 12px 24px 32px;
    background: var(--card-background-color);
    container-type: inline-size;
  }
  .options {
    max-width: 1100px;
  }
  .options > p.dim {
    margin-block: 0 12px;
  }
  /* Where the name and the search do not fit one line, the search has its own. */
  @container (max-width: 480px) {
    aside .head {
      flex-wrap: wrap;
    }
    .head .find {
      order: 1;
      flex: 1 1 100%;
      margin-bottom: 8px;
    }
  }
  .around-forms {
    margin-top: 8px;
  }
  /* A narrow column: its buttons keep their icons only. */
  @container (max-width: 440px) {
    .stage .compact .label {
      display: none;
    }
    .stage-tools .menu-button .compact {
      width: auto;
    }
  }
  /* Narrower still, the carets go too, so that the tools stay on one line. */
  @container (max-width: 350px) {
    .stage .compact::part(caret) {
      display: none;
    }
    .stage-tools ha-button::part(base) {
      padding-inline: 8px;
    }
  }
  .tools {
    flex-wrap: nowrap;
  }
  .tools > h1 {
    flex: 0 1 auto;
    min-width: 0;
  }
  .tools .grow {
    text-align: end;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tools > button {
    flex: none;
  }
  /* First by keyboard, and only then in sight. */
  .skip {
    position: absolute;
    z-index: 7;
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--card-background-color);
    color: var(--primary-color);
  }
  .skip:not(:focus) {
    clip-path: inset(50%);
    pointer-events: none;
  }
  /* On a phone the row is the name, the menu and Save. */
  :host([layout="narrow"]) .status,
  :host([layout="narrow"]) .origin {
    display: none;
  }
  :host([layout="narrow"]) .tools > h1,
  :host([layout="narrow"]) .tools > .way {
    flex: 1;
  }
  :host([layout="narrow"]) .panes:has(> .in-sight) {
    grid-template-rows: auto minmax(0, 1fr);
  }
  /* The card stays in sight over its options. */
  .in-sight {
    max-height: 30vh;
    padding: 8px 16px;
    overflow: hidden;
    border-bottom: 1px solid var(--divider-color);
    container-type: inline-size;
  }
  :host([layout="narrow"]) aside {
    padding-inline: 16px;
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
    min-height: 36px;
    padding: 0 8px;
    border: 0;
    border-radius: 8px;
    background: none;
    text-align: start;
  }
  :host([layout="narrow"]) .item {
    min-height: 44px;
  }
  .item ha-icon {
    --mdc-icon-size: 18px;
    flex: none;
    color: var(--secondary-text-color);
  }
  .item > .name {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .item > .tag {
    flex: 0 1 auto;
    min-width: 48px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .item > .name + .tag {
    margin-inline-start: auto;
  }
  .item .dim {
    flex: none;
    font-size: 12px;
    white-space: nowrap;
  }
  .item .kind {
    flex: 0 1000 auto;
    margin-inline-start: auto;
  }
  .item .need {
    margin-inline-start: -4px;
  }
  .item.empty {
    color: var(--secondary-text-color);
  }
  .item:hover {
    background: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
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
  }
  /* An input: its name, a press from what it is, and what it is worth in the preview. */
  .input {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
  }
  .input > .item {
    flex: 1 1 45%;
    min-width: 0;
  }
  .input > ha-switch {
    margin-inline-end: 8px;
  }
  .worth {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex: 0 1 auto;
    gap: 8px;
    min-width: 0;
    min-height: 40px;
    padding: 0 8px;
    border-radius: 8px;
    --mdc-icon-size: 18px;
  }
  .worth:hover {
    background: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
  }
  .worth > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .worth > ha-icon {
    flex: none;
    color: var(--secondary-text-color);
  }
  .input > .tag {
    margin-inline-end: 8px;
  }
  .inputs .list-head h2 {
    margin: 0;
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
  .frame {
    margin: 0 auto;
    max-width: 100%;
    padding: 16px;
    border: 1px dashed var(--divider-color);
    border-radius: 12px;
  }
  .live-switch {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .shown-as {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-width: 0;
  }
  .shown-as .as {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .shown-as > :not(.as) {
    flex: none;
  }
  .short > .frame {
    position: sticky;
    top: 0;
    z-index: 2;
    background: var(--primary-background-color);
  }
  .frame.building {
    cursor: default;
    touch-action: pan-y;
    user-select: none;
  }
  .under {
    display: flex;
    justify-content: center;
    padding-block: 4px;
  }
  .center {
    text-align: center;
  }
  .head {
    min-height: 40px;
  }
  /* Whether the options shown are the part's always, or by one of its rules. */
  .rules {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    margin: 0 0 8px;
    --ha-icon-button-size: 40px;
  }
  .rules-end {
    display: flex;
    align-items: center;
  }
  .rules-end:first-child {
    margin-inline-start: -12px;
  }
  .rule {
    max-width: 100%;
    min-height: 32px;
    padding: 4px 12px;
    border: 1px solid var(--divider-color);
    border-radius: 999px;
    font-weight: 500;
    color: var(--primary-text-color);
    background: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .rule[aria-pressed="true"] {
    border-color: var(--primary-color);
    background: color-mix(in srgb, var(--primary-color) 14%, transparent);
  }
  :host([layout="narrow"]) .rule {
    min-height: 44px;
  }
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
  /* What the rule changes, among what it leaves as it is. */
  .option.changed {
    position: relative;
  }
  .option.changed::before {
    content: "";
    position: absolute;
    inset-block: 0;
    inset-inline-start: -8px;
    width: 3px;
    border-radius: 8px;
    background: var(--primary-color);
  }
  .as-always {
    flex: none;
    --ha-icon-button-size: 40px;
    --mdc-icon-size: 18px;
  }
  .as-always.off {
    visibility: hidden;
  }
  /* A label of the part that can be pressed. */
  .tag.label {
    display: flex;
    align-items: center;
    gap: 4px;
    --mdc-icon-size: 16px;
  }
  .head h2 {
    flex: 0 1 auto;
    margin: 0;
    font-size: 16px;
    font-weight: 500;
    line-height: 40px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .stage-tools {
    flex-wrap: nowrap;
    min-height: 40px;
    margin-top: 12px;
    gap: 4px;
  }
  /* As tall with nothing to do in it, so that the card stays where it is. */
  .acts {
    flex-wrap: nowrap;
    height: 40px;
    margin-block: 4px 8px;
    gap: 4px;
  }
  .stage-tools > *,
  .acts > * {
    flex: none;
  }
  .stage-tools > .grow,
  .acts > .grow {
    flex: 1;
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
  .uses li {
    margin-bottom: 12px;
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
  /* The last press in a demo, on a line kept for it, so nothing moves when one comes. */
  .played {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    box-sizing: border-box;
    max-width: 760px;
    height: 36px;
    margin: 4px auto 0;
    color: var(--secondary-text-color);
  }
  .played > p {
    margin: 0;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .played > ha-button {
    flex: none;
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
  /* Forms of one field each, one under the other. */
  .options > ha-form,
  .box > ha-form {
    margin-bottom: 12px;
  }
  ul.uses {
    margin: 4px 0;
    padding-left: 16px;
    line-height: 1.7;
    overflow-wrap: anywhere;
  }
  /* The cards of a section, each with its width. */
  .parts .sized {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 136px;
    align-items: center;
    gap: 8px;
    margin-block: 4px;
  }
  /* Its name first, where there is little room: the list of parts says what repeats it. */
  @container (max-width: 480px) {
    .parts .sized .tag {
      display: none;
    }
  }
`;
