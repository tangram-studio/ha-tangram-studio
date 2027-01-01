import { css, html, noChange, nothing, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import { docsFolder, VERSION } from "../version";

export const ui = css`
  ha-checkbox.tick {
    display: block;
    padding-block: 8px;
    overflow-wrap: anywhere;
  }
  :host {
    box-sizing: border-box;
    color: var(--primary-text-color);
    font-family: var(--ha-font-family-body, Roboto, sans-serif);
    font-size: 14px;
    --tgs-link-color: color-mix(in srgb, var(--primary-color) 70%, var(--primary-text-color));
  }
  * {
    box-sizing: border-box;
  }
  h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 500;
  }
  h4 {
    margin: 0;
    font-size: 14px;
    font-weight: 500;
    line-height: 40px;
  }
  h3,
  h2.small {
    margin: 16px 0 4px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--secondary-text-color);
  }
  p {
    margin: 4px 0;
    line-height: 1.4;
  }
  .dim {
    color: var(--secondary-text-color);
  }
  /* Home Assistant's own controls; ours only size them to one row height. */
  ha-icon-button {
    --ha-icon-button-size: 40px;
    --mdc-icon-size: 20px;
    color: var(--secondary-text-color);
    flex: none;
  }
  ha-select,
  ha-input {
    min-width: 0;
  }
  ha-dropdown.menu-button ha-button {
    width: var(--width);
  }
  ha-dropdown.menu-button ha-button::part(label) {
    white-space: nowrap;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: start;
  }
  .find {
    position: relative;
    display: flex;
    align-items: center;
    flex: 0 1 200px;
    min-width: 0;
    --mdc-icon-size: 20px;
    color: var(--secondary-text-color);
  }
  .find ha-icon {
    position: absolute;
    inset-inline-start: 12px;
    pointer-events: none;
  }
  .find input {
    box-sizing: border-box;
    width: 100%;
    height: 40px;
    padding: 0 8px;
    padding-inline-start: 32px;
    border: 1px solid var(--divider-color);
    border-radius: 999px;
    background: none;
    color: var(--primary-text-color);
    font: inherit;
    font-size: 14px;
  }
  .menu-apart {
    height: 1px;
    margin: 4px 0;
    background: var(--divider-color);
  }
  /* A text button that starts a line has its words where the line starts, not its edge. One that is
     switched on and off stays where it is. */
  .bar > ha-button[appearance="plain"]:first-child:not(.toggle),
  .add > ha-button,
  .add > ha-dropdown > ha-button,
  ha-button.flush {
    margin-inline-start: -12px;
  }
  ha-alert {
    display: block;
    overflow-wrap: anywhere;
  }
  /* What folds looks the same everywhere: a part's options, a theme's settings, a list. */
  details.fold {
    margin: 12px 0;
    padding: 0 12px;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
  }
  details.fold[open] {
    padding-bottom: 12px;
  }
  .fold > summary {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    font-weight: 500;
    cursor: pointer;
    --mdc-icon-size: 20px;
  }
  .fold > summary > ha-icon {
    flex: none;
    color: var(--secondary-text-color);
  }
  .fold > summary > .said {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-weight: 400;
    text-align: end;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--secondary-text-color);
  }
  .fold > summary::before {
    content: "";
    flex: none;
    width: 7px;
    height: 7px;
    margin: 0 4px;
    border: solid var(--secondary-text-color);
    border-width: 0 2px 2px 0;
    rotate: -45deg;
  }
  .fold > summary:dir(rtl)::before {
    rotate: 135deg;
  }
  .fold[open] > summary::before {
    rotate: 45deg;
  }
  /* How much of a group is set, in the colours of the bars before its settings. */
  .fold > summary > .said:has(.meter) {
    display: flex;
    align-items: center;
    justify-content: end;
    gap: 12px;
  }
  .meter {
    display: flex;
    flex: none;
    width: 72px;
    height: 4px;
    border-radius: 999px;
    overflow: hidden;
  }
  .meter > i {
    flex: 0 1 0;
    min-width: 4px;
    background: var(--primary-color);
  }
  .meter > .under {
    background: color-mix(in srgb, var(--primary-color) 35%, transparent);
  }
  .meter > .left {
    min-width: 0;
    background: var(--divider-color);
  }
  .count {
    flex: none;
    width: 48px;
    font-variant-numeric: tabular-nums;
  }
  @media (forced-colors: active) {
    .meter > i {
      background: Highlight;
      forced-color-adjust: none;
    }
    .meter > .under {
      background: GrayText;
    }
    .meter > .left {
      background: Canvas;
    }
  }
  .listing {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 4px;
  }
  .fold .more {
    margin-top: 8px;
  }
  /* A few choices in one row that always fit, where a tab bar would be a second one. */
  .segments {
    container-type: inline-size;
    margin: 4px 0 12px;
  }
  .segments > div {
    display: flex;
    gap: 4px;
    padding: 4px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  }
  .segments button {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 32px;
    padding: 4px 8px;
    border-radius: 8px;
    text-align: center;
    font-weight: 500;
    color: var(--secondary-text-color);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .segments button:hover {
    color: var(--primary-text-color);
  }
  .segments button[aria-selected="true"] {
    color: var(--primary-text-color);
    background: var(--card-background-color);
    box-shadow: 0 0 0 1px var(--divider-color);
  }
  @container (max-width: 330px) {
    .segments button {
      padding-inline: 4px;
      font-size: 12px;
    }
  }
  /* A row's words: what it is, over what tells it from others. */
  .words {
    flex: 1;
    min-width: 0;
    display: grid;
    line-height: 20px;
  }
  .words > * {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .words > .dim {
    font-size: 12px;
    line-height: 16px;
  }
  /* The title of a list, what it is for under it, and what adds to it at the end of the line. */
  .list-head {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-top: 16px;
  }
  /* What it is for may take more lines; the button stays by the title. */
  .list-head > .grow {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 40px;
  }
  .list-head h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 500;
    letter-spacing: normal;
    text-transform: none;
    color: var(--primary-text-color);
  }
  .list-head p {
    margin: 0;
    font-size: 12px;
  }
  .list-head > :last-child:not(.grow) {
    flex: none;
  }
  /* Lower than the line it is on, which a link beside it fills. */
  .list-head > ha-button,
  .list-head > ha-dropdown > ha-button {
    margin-top: 4px;
  }
  /* A native button is never a control here, but a tile, a row, a segment or an item to choose;
     each draws its own look on this. Controls are Home Assistant's. */
  button {
    font: inherit;
    color: inherit;
    text-align: start;
    cursor: pointer;
    padding: 0;
    border: none;
    background: none;
  }
  button:disabled {
    cursor: default;
    opacity: 0.45;
  }
  :focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  /* Past a preview, for the keyboard: seen while it has the focus. */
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
  /* The system's own few colours leave no tint to tell what is chosen by. */
  @media (forced-colors: active) {
    :is(button, a, .item):is(
      [aria-pressed="true"],
      [aria-selected="true"],
      [aria-checked="true"],
      [aria-current="true"],
      [aria-current="page"]
    ) {
      background: Highlight !important;
      color: HighlightText !important;
      forced-color-adjust: none;
    }
    ha-button[aria-pressed="true"] {
      outline: 3px solid Highlight;
      border-radius: 999px;
    }
  }
  /* For screen readers alone. */
  .spoken {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .tag {
    font-size: 12px;
    padding: 4px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
    color: var(--secondary-text-color);
    white-space: nowrap;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .bar.end {
    justify-content: end;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  /* The theme's primary colour, pulled toward the text colour so that links read at 4.5:1 or
     better on the default themes, light and dark. */
  a {
    color: var(--tgs-link-color);
  }
`;

/** Where what is beside an option's field stands: see `linkStyles`. */
export const optionClass = (
  field: { as?: unknown; selector?: Record<string, unknown> | undefined } | undefined,
): string => {
  const { as, selector = {} } = field ?? {};
  if (as === "address" || as === "width") return "option";
  if (as === "line" || as === "list" || as === "pairs") return "option whole-editor headed";
  if (as) return "option whole-editor";
  return "boolean" in selector
    ? "option toggle"
    : "entity" in selector
      ? "option labelled"
      : "option";
};

/** An option as one line (`editor/rows.ts`): its name, its control, and what sets it. */
const rowStyles = css`
  .option.row {
    display: grid;
    grid-template-columns: minmax(88px, 2fr) minmax(0, 3fr) 24px;
    gap: 0 8px;
    align-items: center;
    min-height: 44px;
    margin: 0;
  }
  .option.row.whole {
    grid-template-columns: minmax(0, 1fr) 24px;
    align-items: start;
  }
  /* In a box, as a setting of a theme: a bar before what is set, and the name of what is not dimmed. */
  :is(.folded, .lines) > .option.row {
    --tgs-name-color: var(--secondary-text-color);
    position: relative;
    margin: 4px -8px 0;
    padding: 0 8px;
    border-radius: 8px;
  }
  :is(.folded, .lines) > .option.row.set {
    --tgs-name-color: var(--primary-text-color);
  }
  :is(.folded, .lines) > .option.row:not(:has([opened])):hover {
    background: var(--secondary-background-color);
  }
  :is(.folded, .lines) > .option.row.set::before {
    content: "";
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    width: 4px;
    border-radius: 999px;
    background: var(--primary-color);
  }
  :is(.folded, .lines) > .option.row > .name,
  :is(.folded, .lines) > .option.row > .control > * > .fold-line > .opens > span:first-of-type {
    color: var(--tgs-name-color);
  }
  .row > .name {
    overflow: hidden;
    text-overflow: ellipsis;
    line-height: 18px;
    opacity: 1;
  }
  .row > .name:not(:disabled) {
    cursor: help;
  }
  .row > .control {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    min-width: 0;
    min-height: 44px;
    padding-block: 4px;
  }
  .row.whole > .control {
    padding-block: 0;
  }
  .row > .control > :not(ha-switch) {
    flex: 1 1 100%;
    min-width: 0;
  }
  .row > .end {
    align-self: start;
    display: flex;
    justify-content: center;
    align-items: center;
    height: 44px;
    --ha-icon-button-size: 24px;
  }
  .row > .end ha-icon-button,
  .row > .end ha-icon-button.link {
    --ha-icon-button-size: 24px;
    --mdc-icon-size: 16px;
  }
  .row > .help,
  .row > .unused {
    grid-column: 1 / -1;
    margin: 0 0 8px;
    font-size: 12px;
    color: var(--secondary-text-color);
  }
  .row:not([helped]):not(.explained) > .help {
    display: none;
  }
  /* What needs another option stands under it. */
  .option.row.needs {
    margin-inline-start: 4px;
    padding-inline-start: 12px;
    border-inline-start: 2px solid var(--divider-color);
    border-start-start-radius: 0;
    border-end-start-radius: 0;
  }
  .row .bound {
    --mdc-icon-size: 18px;
    min-height: 36px;
    padding: 4px 8px;
    white-space: nowrap;
    overflow: hidden;
  }
  .row .bound > .grow {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .entry {
    box-sizing: border-box;
    width: 100%;
    height: 36px;
    padding: 0 8px;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    background: none;
    color: var(--primary-text-color);
    font: inherit;
    text-overflow: ellipsis;
  }
  .entry:hover {
    border-color: var(--secondary-text-color);
  }
  .entry:focus,
  .entry:focus-within {
    outline: 2px solid var(--primary-color);
    outline-offset: -1px;
  }
  .entry::placeholder,
  .entry input::placeholder {
    color: var(--secondary-text-color);
    opacity: 1;
  }
  .entry.number {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .entry.number > input {
    flex: 1;
    min-width: 0;
    height: 32px;
    padding: 0;
    border: none;
    outline: none;
    background: none;
    color: inherit;
    font: inherit;
    appearance: textfield;
  }
  .entry.number > input::-webkit-inner-spin-button {
    display: none;
  }
  .choices {
    display: flex;
    height: 36px;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    overflow: hidden;
  }
  .choices > button {
    flex: 1 1 auto;
    min-width: 0;
    padding: 0 4px;
    overflow: hidden;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .choices > button + button {
    border-inline-start: 1px solid var(--divider-color);
  }
  .choices > button[aria-checked="true"] {
    background: color-mix(in srgb, var(--primary-color) 16%, transparent);
    color: var(--tgs-link-color);
  }
  .choices > button:focus-visible {
    outline-offset: -2px;
  }
  .row .usual {
    --tgs-field-color: var(--secondary-text-color);
  }
  @media (forced-colors: active) {
    :is(.folded, .lines) > .option.row.set::before {
      background: Highlight;
      forced-color-adjust: none;
    }
  }
  tgs-fold-row {
    display: block;
  }
  .fold-line {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
  }
  .fold-line > .opens {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
    min-height: 44px;
  }
  .opens::before {
    content: "";
    flex: none;
    width: 6px;
    height: 6px;
    margin-inline: 4px;
    border: solid var(--secondary-text-color);
    border-width: 0 2px 2px 0;
    rotate: -45deg;
  }
  /* Among options that open nothing, its name lines up with theirs, and the mark is at the end. */
  .opens::before {
    order: var(--tgs-fold-order, 0);
  }
  .opens:has(> .adds)::before {
    display: var(--tgs-fold-mark, block);
  }
  .opens:dir(rtl)::before {
    rotate: 135deg;
  }
  .opens.open::before {
    rotate: 45deg;
  }
  .opens > span:first-of-type {
    flex: none;
    max-width: 70%;
  }
  .opens > .said {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-align: end;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--secondary-text-color);
  }
  .opens > .adds {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-inline-start: auto;
    color: var(--tgs-link-color);
    font-weight: 500;
    --mdc-icon-size: 18px;
  }
  .opened {
    --tgs-fold-order: 1;
    --tgs-fold-mark: none;
    margin-bottom: 8px;
    padding: 4px 8px 8px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--primary-text-color) 4%, transparent);
  }
  .opened > .about {
    font-size: 12px;
  }
`;

/** An option, and the parameter that sets it. */
export const linkStyles = css`
  ${rowStyles}
  .option {
    display: flex;
    align-items: flex-start;
    gap: 4px;
    margin: 8px 0;
  }
  /* Beside the field, whatever is said under it; an entity's has its label above it. A menu takes no
     box of its own: it is its button that is placed. */
  .option > ha-icon-button,
  .option > ha-dropdown > [slot="trigger"] {
    margin-top: 8px;
  }
  .option:has(> .bound) > ha-icon-button,
  .option:has(> .bound) > ha-dropdown > [slot="trigger"] {
    margin-top: 4px;
  }
  .option.labelled > ha-icon-button,
  .option.labelled > ha-dropdown > [slot="trigger"] {
    margin-top: 32px;
  }
  .option > ha-form,
  .option > .value,
  .option > .bound {
    flex: 1;
    min-width: 0;
  }
  .bound {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 48px;
    padding: 8px 12px;
    border-radius: 8px;
    border: 1px solid color-mix(in srgb, var(--primary-color) 50%, transparent);
    background: color-mix(in srgb, var(--primary-color) 10%, transparent);
    overflow-wrap: anywhere;
  }
  ha-icon-button.link {
    --ha-icon-button-size: 40px;
    --mdc-icon-size: 18px;
  }
  ha-icon-button.link.on {
    color: var(--primary-color);
  }
  /* An editor of several fields, beside its title. */
  .option.whole-editor > ha-icon-button,
  .option.whole-editor > ha-dropdown > [slot="trigger"] {
    margin-top: 0;
  }
  /* On the line of the title of a list, beside what adds to it. */
  .option.headed > ha-icon-button,
  .option.headed > ha-dropdown > [slot="trigger"] {
    margin-top: 16px;
  }
  /* A switch's row is lower than a field's. */
  .option.toggle > ha-icon-button,
  .option.toggle > ha-dropdown > [slot="trigger"] {
    margin-top: 0;
  }
  /* With a pointer, a link shows on its row's hover or focus, and always once a parameter is set. */
  @media (hover: hover) {
    .option ha-icon-button.link:not(.on),
    .option > .quiet > ha-icon-button {
      opacity: 0;
    }
    .option:hover ha-icon-button.link,
    .option:focus-within ha-icon-button.link,
    .option:hover > .quiet > ha-icon-button,
    .option:focus-within > .quiet > ha-icon-button,
    .option > .quiet[open] > ha-icon-button,
    .option ha-dropdown[open] ha-icon-button.link {
      opacity: 1;
    }
  }
`;

/** A press on the words beside a switch, in its label: Home Assistant's does not take those itself. */
export function switchByName(event: Event): void {
  if ((event.target as HTMLElement).closest("ha-switch")) return;
  event.preventDefault();
  const own = (event.currentTarget as HTMLElement).querySelector<
    HTMLElement & { disabled?: boolean }
  >("ha-switch");
  if (!own?.disabled) own?.click();
}

/**
 * An icon button, as Home Assistant's own; `run` gets the press, which goes no further. `spoken` is
 * for screen readers, where the label says too little without what is around the button.
 */
export const iconButton = (
  icon: string,
  label: string,
  run: () => void,
  disabled = false,
  spoken = label,
): TemplateResult =>
  html`<ha-icon-button
    .label=${spoken}
    title=${label}
    ?disabled=${disabled}
    @click=${(event: Event) => {
      event.stopPropagation();
      run();
    }}
  >
    <ha-icon icon=${icon}></ha-icon>
  </ha-icon-button>`;

/**
 * A box to tick with its words, which tick it too: they go inside `ha-checkbox`, which is a label of
 * its own and does not answer to a `<label>` around it.
 */
export const tick = (words: unknown, on: boolean, change: (on: boolean) => void): TemplateResult =>
  html`<ha-checkbox
    class="tick"
    .checked=${live(on)}
    @change=${(event: Event) => change((event.target as HTMLInputElement).checked)}
    >${words}</ha-checkbox
  >`;

/**
 * One of a set of choices that shows which is on, as a button that is filled when pressed. Every
 * state has the same size and weight, so pressing one moves nothing.
 */
export const toggle = (
  label: string,
  pressed: boolean,
  run: () => void,
  icon?: string,
  disabled = false,
): TemplateResult =>
  html`<ha-button
    class="toggle"
    size="s"
    appearance=${pressed ? "filled" : "plain"}
    variant=${pressed ? "brand" : "neutral"}
    aria-pressed=${pressed ? "true" : "false"}
    title=${icon ? label : nothing}
    aria-label=${icon ? label : nothing}
    ?disabled=${disabled}
    @click=${run}
    >${icon ? html`<ha-icon icon=${icon}></ha-icon>` : label}</ha-button
  >`;

/** A button that stays pressed, with an icon and a label that a narrow preview leaves out. */
export const pressable = (
  label: string,
  icon: string,
  pressed: boolean,
  run: () => void,
  title: string,
): TemplateResult =>
  html`<ha-button
    class="compact"
    size="s"
    appearance=${pressed ? "filled" : "plain"}
    variant=${pressed ? "brand" : "neutral"}
    aria-pressed=${pressed ? "true" : "false"}
    aria-label=${label}
    title=${title}
    @click=${run}
  >
    <ha-icon slot="start" icon=${icon}></ha-icon><span class="label">${label}</span>
  </ha-button>`;

export interface Choice {
  value: string;
  label: string;
}

/** Home Assistant's select: it does not change its own value, so `pick` must. */
export const choose = (
  label: string,
  value: string,
  options: readonly Choice[],
  pick: (value: string) => void,
  disabled = false,
): TemplateResult =>
  html`<ha-select
    .label=${label}
    .value=${value}
    .options=${options}
    ?disabled=${disabled}
    @selected=${(event: CustomEvent<{ value: string }>) => {
      event.stopPropagation();
      if (event.detail.value !== value) pick(event.detail.value);
    }}
  ></ha-select>`;

/** One of a few, all in view: for going through them, each shown at once. */
export const radios = (
  label: string,
  value: string,
  options: readonly Choice[],
  pick: (value: string) => void,
): TemplateResult =>
  html`<div class="radios" role="radiogroup" aria-label=${label}>
    ${options.map(
      (one) =>
        html`<label
          ><input
            type="radio"
            name=${label}
            .checked=${one.value === value}
            @change=${() => pick(one.value)}
          /><span>${one.label}</span></label
        >`,
    )}
  </div>`;

/** Tabs, as Home Assistant's own; only the bar: what shows under it is the caller's. */
export const tabs = <T extends string>(
  items: readonly { value: T; label: string }[],
  current: T,
  pick: (value: T) => void,
): TemplateResult =>
  html`<ha-tab-group
    @wa-tab-show=${(event: CustomEvent<{ name: string }>) => {
      event.stopPropagation();
      if (event.detail.name !== current) pick(event.detail.name as T);
    }}
  >
    ${items.map(
      ({ value, label }) =>
        html`<ha-tab-group-tab slot="nav" .panel=${value} .active=${value === current}
          >${label}</ha-tab-group-tab
        >`,
    )}
  </ha-tab-group>`;

/** Tabs inside something that has tabs: a few choices in one row. Arrow keys go through them. */
export const segments = <T extends string>(
  label: string,
  items: readonly { value: T; label: string }[],
  current: T | undefined,
  pick: (value: T) => void,
): TemplateResult => {
  const go = (event: KeyboardEvent) => {
    const at = items.findIndex(({ value }) => value === current);
    const rtl = getComputedStyle(event.currentTarget as Element).direction === "rtl";
    const by = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[event.key];
    const to =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : by && (at + by + items.length) % items.length;
    if (to === undefined) return;
    event.preventDefault();
    const list = event.currentTarget as HTMLElement;
    list.querySelectorAll<HTMLElement>(":scope > button")[to]?.focus();
    pick(items[to]!.value);
  };
  return html`<div class="segments">
    <div role="tablist" aria-label=${label} @keydown=${go}>
      ${items.map(
        ({ value, label: text }) =>
          html`<button
            type="button"
            role="tab"
            aria-selected=${value === current ? "true" : "false"}
            tabindex=${value === current ? 0 : -1}
            @click=${() => value !== current && pick(value)}
          >
            ${text}
          </button>`,
      )}
    </div>
  </div>`;
};

/** How much of a group is set: by itself, by what is under it, and of how many. */
export interface Meter {
  own: number;
  under?: number;
  total: number;
  /** What it is under, for "3 from Glass". */
  underName?: string;
}

const metered = ({ own, under = 0, total, underName = "" }: Meter): TemplateResult => {
  const says = `${own} of ${total} set${under ? `, ${under} from ${underName}` : ""}`;
  return html`<span class="said" title=${says}>
    <span class="meter" aria-hidden="true"
      >${own ? html`<i style="flex-grow: ${own}"></i>` : nothing}${
        under ? html`<i class="under" style="flex-grow: ${under}"></i>` : nothing
      }<i class="left" style="flex-grow: ${Math.max(0, total - own - under)}"></i
    ></span>
    <span class="count" aria-hidden="true">${own} / ${total}</span>
    <span class="spoken">${says}</span>
  </span>`;
};

/** Which lines of the groups are listed: none, all, only what is set, or the common ones too. */
export type Listed = "none" | "all" | "set" | "usual";

/** Opens or closes every group, and leaves out what is not set. `usual` is without either. */
export const listing = (
  listed: Listed | undefined,
  list: (listed: Listed) => void,
  usual: Listed,
): TemplateResult => {
  const set = listed === "set";
  const open = listed === "all" || set;
  return html`<span class="listing" role="group" aria-label="What is listed">
    ${toggle("Only what is set", set, () => list(set ? usual : "set"), "mdi:filter-variant")}
    ${iconButton(
      open ? "mdi:unfold-less-horizontal" : "mdi:unfold-more-horizontal",
      open ? "Collapse all" : "Expand all",
      () => list(open ? "none" : "all"),
    )}
  </span>`;
};

/** The button at the end of a group, for the lines it leaves out. */
export const moreLines = (text: string, more: boolean, run: () => void): TemplateResult =>
  html`<ha-button class="more flush" size="s" appearance="plain" @click=${run}>
    <ha-icon slot="start" icon=${more ? "mdi:chevron-down" : "mdi:chevron-up"}></ha-icon>${text}
  </ha-button>`;

export interface PanelOptions {
  icon?: string | undefined;
  /** What is set in it, said while it is closed too: "2 set". */
  said?: string | undefined;
  /** The same, as a bar and a count. */
  meter?: Meter | undefined;
  /** Whether it is open, where the caller keeps that; it then draws the content only when so. */
  open?: boolean;
  toggled?: (open: boolean) => void;
}

/** What folds: its title, how much is set in it, and its content. */
export const panel = (
  title: string,
  content: unknown,
  { icon, said, meter, open, toggled }: PanelOptions = {},
): TemplateResult =>
  html`<details
    class="fold"
    .open=${open === undefined ? noChange : live(open)}
    @toggle=${(event: Event) => {
      const now = (event.currentTarget as HTMLDetailsElement).open;
      if (now !== open) toggled?.(now);
    }}
  >
    <summary
      @click=${(event: Event) => {
        // The browser says that it opened only later: drawn again before that, it would close.
        if (!toggled || open === undefined) return;
        event.preventDefault();
        toggled(!open);
      }}
    >
      ${icon ? html`<ha-icon icon=${icon}></ha-icon>` : nothing}<span>${title}</span>
      ${
        meter
          ? metered(meter)
          : html`<span class="said" title=${said || nothing}>${said ?? ""}</span>`
      }
    </summary>
    <div class="folded">${content}</div>
  </details>`;

/** How much is set in a part that folds, or nothing. */
export const setCount = (count: number): string | undefined => (count ? `${count} set` : undefined);

/** The title of a list, with what adds to it at the end of the line. */
export const listHead = (title: string, about: unknown, add: unknown): TemplateResult =>
  html`<div class="list-head">
    <div class="grow">
      ${title ? html`<h3>${title}</h3>` : nothing}
      ${about ? html`<p class="dim">${about}</p>` : nothing}
    </div>
    ${add}
  </div>`;

/** Smaller than this nothing can be read: a taller tangram shows its top (`cut`) instead. */
const SMALLEST = 0.6;

/**
 * Makes each `.fit` in a root small enough for its parent, the stage it is centred in: `--fit` is
 * the scale, which the stage's CSS applies. `watch` after each render, `stop` when disconnected.
 */
export class Fitter {
  private readonly observer = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const fit = target as HTMLElement;
      const room = (fit.parentElement?.clientHeight ?? 0) - 24;
      const scale = room > 0 && fit.offsetHeight > room ? room / fit.offsetHeight : 1;
      // One wider than its stage is made smaller too, whatever its height.
      const wide = Math.min(1, ((fit.parentElement?.clientWidth ?? 0) - 24) / fit.offsetWidth) || 1;
      const to = Math.min(wide > 0 ? wide : 1, Math.max(SMALLEST, scale));
      fit.style.setProperty("--fit", String(Math.round(to * 1000) / 1000));
      fit.toggleAttribute("cut", room > 0 && fit.offsetHeight * to > room + 1);
    }
  });
  private watched = new WeakSet<Element>();

  watch(root: ParentNode): void {
    for (const fit of root.querySelectorAll(".fit")) {
      if (this.watched.has(fit)) continue;
      this.watched.add(fit);
      this.observer.observe(fit);
    }
  }

  stop(): void {
    this.observer.disconnect();
    this.watched = new WeakSet();
  }
}

/** Where the documentation of this version is published. */
export const DOCS = `https://tangram-studio.github.io/ha-tangram-studio/${docsFolder(VERSION)}`;

/** A link to a page of the documentation, `page` as `studio/preview/#what-a-press-does`, in a new tab. */
export const docsLink = (page: string, text: string): TemplateResult =>
  html`<a href=${DOCS + page} target="_blank" rel="noreferrer">${text}</a>`;

export interface MenuItem {
  value: string;
  label: string;
  icon?: string;
  disabled?: boolean;
  danger?: boolean;
}

/** A menu of things to add, as Home Assistant's own, from a button that says `text`, or a plus. */
export const addMenu = (
  label: string,
  items: readonly MenuItem[],
  pick: (value: string) => void,
  text: string | null = "Add",
): TemplateResult =>
  html`<ha-dropdown
    placement="bottom-end"
    @wa-select=${(event: CustomEvent<{ item?: { value?: string } }>) => {
      event.stopPropagation();
      const value = event.detail.item?.value;
      if (value) pick(value);
    }}
  >
    ${
      text === null
        ? html`<ha-icon-button slot="trigger" .label=${label} title=${label}>
            <ha-icon icon="mdi:plus"></ha-icon>
          </ha-icon-button>`
        : html`<ha-button
            slot="trigger"
            size="s"
            appearance="plain"
            aria-label=${label}
            title=${text === label ? nothing : label}
          >
            <ha-icon slot="start" icon="mdi:plus"></ha-icon>${text}
          </ha-button>`
    }
    ${items.map(
      ({ value, label: text, icon }) =>
        html`<ha-dropdown-item value=${value}>
          ${icon ? html`<ha-icon slot="icon" icon=${icon}></ha-icon>` : nothing}${text}
        </ha-dropdown-item>`,
    )}
  </ha-dropdown>`;

/** The same, from a name in a line of names. */
export const nameMenu = (
  text: string,
  label: string,
  items: readonly MenuItem[],
  pick: (value: string) => void,
): TemplateResult =>
  html`<ha-dropdown
    placement="bottom-start"
    @wa-select=${(event: CustomEvent<{ item?: { value?: string } }>) => {
      event.stopPropagation();
      const value = event.detail.item?.value;
      if (value) pick(value);
    }}
  >
    <button slot="trigger" type="button" class="named" title=${label}>${text}</button>
    ${items.map(
      ({ value, label: words, icon }) =>
        html`<ha-dropdown-item value=${value}>
          ${icon ? html`<ha-icon slot="icon" icon=${icon}></ha-icon>` : nothing}${words}
        </ha-dropdown-item>`,
    )}
  </ha-dropdown>`;

export interface MenuEntry extends MenuItem {
  /** A choice: a check mark beside it when chosen, room for one when not. */
  checked?: boolean;
  /** A line above it, to set it apart from what comes before. */
  apart?: boolean;
}

/**
 * A toolbar menu, as Home Assistant's own: a small button saying `text`, at a fixed width so that
 * a change of text moves nothing beside it, opening choices and actions. A `compact` one is its icon
 * alone where the page's own styles say there is no room for the text.
 */
export const menuButton = (
  label: string,
  text: string,
  width: number,
  entries: readonly MenuEntry[],
  pick: (value: string) => void,
  icon?: string,
  compact = false,
): TemplateResult =>
  html`<ha-dropdown
    class="menu-button"
    placement="bottom-start"
    @wa-select=${(event: CustomEvent<{ item?: { value?: string } }>) => {
      event.stopPropagation();
      const value = event.detail.item?.value;
      if (value !== undefined) pick(value);
    }}
  >
    <ha-button
      slot="trigger"
      size="s"
      appearance="plain"
      variant="neutral"
      .withCaret=${true}
      class=${compact ? "compact" : ""}
      style="--width: ${width}px"
      title=${`${label}: ${text}`}
      aria-label=${`${label}: ${text}`}
    >
      ${icon ? html`<ha-icon slot="start" icon=${icon}></ha-icon>` : nothing}
      <span class="label">${text}</span>
    </ha-button>
    ${entries.map(
      (entry) =>
        html`${entry.apart ? html`<div class="menu-apart" role="separator"></div>` : nothing}
          <ha-dropdown-item
            .value=${entry.value}
            ?disabled=${entry.disabled === true}
            variant=${entry.danger ? "danger" : "default"}
          >
            <ha-icon
              slot="icon"
              icon=${
                entry.checked === undefined
                  ? (entry.icon ?? "mdi:blank")
                  : entry.checked
                    ? "mdi:check"
                    : "mdi:blank"
              }
            ></ha-icon
            >${entry.label}
          </ha-dropdown-item>`,
    )}
  </ha-dropdown>`;

/** Rarer actions behind a ⋮ button, as Home Assistant's own pages keep theirs. */
export const moreMenu = (
  items: readonly MenuItem[],
  pick: (value: string) => void,
  label = "More actions",
  trigger = "mdi:dots-vertical",
  /** For a control of an option: seen on its row's hover or focus only, as its link is. */
  quiet = false,
): TemplateResult =>
  html`<ha-dropdown
    class=${quiet ? "quiet" : nothing}
    placement="bottom-end"
    @wa-select=${(event: CustomEvent<{ item?: { value?: string } }>) => {
      event.stopPropagation();
      const value = event.detail.item?.value;
      if (value) pick(value);
    }}
  >
    <ha-icon-button slot="trigger" .label=${label} title=${label}>
      <ha-icon icon=${trigger}></ha-icon>
    </ha-icon-button>
    ${items.map(
      ({ value, label: text, icon, disabled, danger }) =>
        html`<ha-dropdown-item
          value=${value}
          ?disabled=${disabled === true}
          variant=${danger ? "danger" : "default"}
        >
          ${icon ? html`<ha-icon slot="icon" icon=${icon}></ha-icon>` : nothing}${text}
        </ha-dropdown-item>`,
    )}
  </ha-dropdown>`;

/** A note, as Home Assistant's own: info, warning or error. */
export const note = (
  kind: "info" | "warning" | "error" | "success",
  content: unknown,
  title?: string,
): TemplateResult =>
  html`<ha-alert
    alert-type=${kind}
    title=${title ?? nothing}
    role=${kind === "error" || kind === "warning" ? "alert" : "status"}
    >${content}</ha-alert
  >`;

/** What to do with one that the library offers no more, or that is made from it. */
export const retiredNote = (
  { name, instead }: { name: string; instead: string | undefined },
  keep?: () => void,
): TemplateResult =>
  note(
    "info",
    html`The library no longer offers ${name}. It works until the next major
    version.${instead ? html` <strong>${instead}</strong> is there in its place.` : nothing}
    ${
      keep
        ? html`<div style="margin-block-start: 8px">
            <ha-button size="s" appearance="filled" @click=${keep}>Keep as my own</ha-button>
          </div>`
        : nothing
    }`,
  );

/** The Studio's search, as high as the buttons beside it. */
export const searchBox = (label: string, value: string, search: (text: string) => void) =>
  html`<span class="find">
    <ha-icon icon="mdi:magnify"></ha-icon>
    <input
      type="search"
      placeholder=${label}
      aria-label=${label}
      .value=${live(value)}
      @input=${(event: Event) => search((event.target as HTMLInputElement).value)}
      @keydown=${(event: KeyboardEvent) => {
        // It is emptied by it first; what is around it gets the next one.
        if (event.key === "Escape" && value) event.stopPropagation();
      }}
    />
  </span>`;
