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
  :host([layout="medium"]) .panes.both {
    grid-template-columns: minmax(0, 45%) minmax(0, 1fr);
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
  /* The rows over the card stay. The card has a part of the column to itself, and its parts and inputs
     the rest: each scrolls by itself, so neither moves the other. */
  .stage-tools,
  .variants {
    flex: none;
    padding-inline: 16px;
  }
  .canvas,
  .scroll,
  aside {
    /* What is placed in them, such as words for screen readers alone, scrolls with them. */
    position: relative;
    overscroll-behavior: contain;
  }
  .canvas {
    flex: 9 1 0;
    min-height: 0;
    overflow: auto;
    padding: 8px 16px 16px;
    border-bottom: 1px solid var(--divider-color);
  }
  /* All variants are there to be looked at together, so they have most of the height. */
  .canvas.all {
    flex-grow: 33;
  }
  .scroll {
    flex: 11 1 0;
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
    max-width: 760px;
  }
  .options > p.dim {
    margin-block: 0 12px;
  }
  /* It starts a line of a box, so its words stand where the line starts. */
  .across > ha-dropdown > ha-button {
    margin-inline-start: -12px;
  }
  /* The two tabs, the search, and what the boxes under them list. */
  .options-bar {
    margin: 4px 0 12px;
  }
  .options-bar > .segments {
    flex: 1 1 200px;
    margin: 0;
  }
  .options-bar > .find {
    flex: 1 1 160px;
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
    flex: 0 1000 auto;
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
  /* The rows under a part: how many there are, while they are folded. */
  .holds {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    min-width: 36px;
    min-height: 36px;
    padding: 0 8px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--secondary-text-color);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
    --mdc-icon-size: 18px;
  }
  .holds:hover {
    background: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
  }
  .holds:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: -2px;
  }
  .item[aria-current="true"] ~ .remove {
    opacity: 1;
  }
  /* Its place is kept, so that a row does not change as the pointer comes to it. */
  .movable .remove {
    flex: none;
    opacity: 0;
    color: var(--secondary-text-color);
    --ha-icon-button-size: 36px;
    --mdc-icon-button-size: 36px;
    --mdc-icon-size: 18px;
  }
  .movable:hover > .remove,
  .movable:focus-within > .remove,
  .item[aria-current="true"] + .remove {
    opacity: 1;
  }
  @media (hover: none) {
    .movable .remove {
      opacity: 1;
    }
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
  /* What an input is worth in the preview, at the end of its row. */
  .worth {
    display: flex;
    flex: 0 1 auto;
    align-items: center;
    gap: 8px;
    min-width: 0;
    margin-inline-start: auto;
    color: var(--secondary-text-color);
  }
  .worth > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .stage .list-head {
    align-items: center;
    min-height: 40px;
    margin-top: 8px;
  }
  .adds-to {
    min-width: 0;
    max-width: 75%;
    margin-inline-end: -8px;
  }
  .stage .list-head > .adds-to {
    margin-top: 0;
  }
  .adds-to::part(label) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .stage .list-head h2 {
    margin: 0;
  }
  ha-dialog p {
    min-width: 0;
    overflow-wrap: anywhere;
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
  .frame.building {
    cursor: default;
    touch-action: pan-y;
    user-select: none;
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
  /* The variant shown, picked from a list, and all of them. */
  .variants {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 48px;
    --ha-icon-button-size: 40px;
  }
  .variants > * {
    flex: none;
  }
  .variants > .look,
  .variants > .grow {
    flex: 1;
    min-width: 0;
  }
  .variants > .look {
    max-width: 360px;
  }
  .picker {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 36px;
    padding: 0 12px;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    text-align: start;
    background: var(--card-background-color);
  }
  .picker > .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .picker > ha-icon {
    flex: none;
    color: var(--secondary-text-color);
  }
  :host([layout="medium"]) .picker > .dim,
  :host([layout="narrow"]) .picker > .dim {
    display: none;
  }
  .drag.none {
    width: 16px;
    cursor: default;
  }
  .for-one.off {
    visibility: hidden;
  }
  .variants > .rules-end {
    margin-inline: auto -8px;
  }
  .rules-end {
    display: flex;
    align-items: center;
    /* As tall as the names beside it, whatever its buttons take. */
    margin-block: -4px;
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
  :host([layout="narrow"]) .picker,
  :host([layout="narrow"]) .rule {
    min-height: 44px;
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
  /* What can be done with a part stays together beside its name, however long that is. */
  .head.named {
    flex-wrap: nowrap;
    align-items: flex-start;
  }
  .acts {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    min-height: 40px;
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
  .stage-tools > * {
    flex: none;
  }
  .stage-tools > .grow {
    flex: 1;
  }
  /* A long trail goes on to a second line, so the part's own name is always whole. */
  /* It takes the focus when the page opens, to go on from; it is nothing to press. */
  h2.where:focus {
    outline: none;
  }
  h2.where {
    display: flex;
    flex-wrap: wrap;
    gap: 0 4px;
    min-width: 0;
  }
  .head h2.grow {
    flex: 1;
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
    width: min(320px, calc(100vw - 16px));
    overflow: auto;
    color: var(--primary-text-color);
    padding: 16px;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    background: var(--card-background-color);
    box-shadow: var(--ha-card-box-shadow, 0 4px 16px rgb(0 0 0 / 0.16));
  }
  /* A few rows of it at most: the card under it stays in view. */
  .look-panel {
    flex: none;
    display: grid;
    gap: 8px;
    max-height: min(40%, 260px);
    margin: 8px 16px 0;
    padding: 8px 12px;
    overflow: auto;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    background: var(--card-background-color);
  }
  .radios {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 110px), 1fr));
    column-gap: 8px;
  }
  .radios label {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    min-height: 36px;
    margin: 0;
    cursor: pointer;
  }
  .radios label > span {
    overflow-wrap: anywhere;
  }
  .radios input {
    flex: none;
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: var(--primary-color);
  }
  .own-theme {
    display: flex;
    align-items: center;
    gap: 12px;
    box-sizing: border-box;
    min-height: 40px;
    padding: 8px 12px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--primary-color) 10%, transparent);
    font-size: 14px;
    --mdc-icon-size: 20px;
  }
  .own-theme > span {
    flex: 1;
    min-width: 0;
  }
  .own-theme:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  .look .popover.list {
    display: block;
    width: min(360px, calc(100vw - 16px));
    padding: 8px;
  }
  /* A name is whole before anything is said about it. */
  .popover.list .name {
    flex: 0 0 auto;
    max-width: 100%;
  }
  .popover.list .kind {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .modes {
    display: flex;
    gap: 4px;
  }
  /* All at once: as many columns of the preview's width as fit, each variant named above it. */
  .side {
    display: grid;
    grid-template-columns: repeat(auto-fill, min(100%, var(--column)));
    justify-content: center;
    align-items: start;
    gap: 8px 24px;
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
  /* The last press, on a line that is always there. */
  .played {
    margin: 0;
    overflow: hidden;
    line-height: 36px;
    white-space: nowrap;
    text-overflow: ellipsis;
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
`;
