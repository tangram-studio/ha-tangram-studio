import { define } from "../define";
import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { ifDefined } from "lit/directives/if-defined.js";
import { live } from "lit/directives/live.js";
import { oneLine } from "../ha/adapters/picker-field";
import type { Hass } from "../ha/types";
import { isNode } from "../schema/check";
import { typed } from "../studio/typed";
import type { Field } from "./forms";
import { switchName } from "./spoken";

// An option as one line: its name, its control, and room for the link that lets an input set it.
// Every form of the Studio and of the card editors is made of these.

/** What an option is while it is left out: said in its control, dimmed. */
export interface Usual {
  words: string;
  /** The same as a value, where it is one of the option's. */
  value?: string;
}
type Set = (value: unknown) => void;
interface Option {
  value: string;
  label: string;
}

// Not a value of any option.
const LEFT_OUT = "\u0000";

/** A press on an option's name says what the option does; F1 does the same from its control. */
export const help = (row: Element | null | undefined): void => {
  row?.toggleAttribute("helped");
};

export interface RowParts {
  name: string;
  about?: string | undefined;
  control: unknown;
  /** At its end: what sets it. */
  end?: unknown;
  /** It stands under the option it depends on. */
  under?: boolean;
  classes?: string;
  /** Said under it: why it does nothing now. */
  unused?: unknown;
  /** The control has the whole line, with the name in it. */
  whole?: boolean;
}

/** One option. */
export const optionRow = ({
  name,
  about,
  control,
  end,
  under = false,
  classes = "",
  unused,
  whole = false,
}: RowParts): TemplateResult =>
  html`<div
    class="option row ${under ? "needs" : ""} ${whole ? "whole" : ""} ${classes}"
    @keydown=${(event: KeyboardEvent) => {
      if (event.key !== "F1" || !about || event.defaultPrevented) return;
      event.preventDefault();
      help(event.currentTarget as Element);
    }}
  >
    ${
      whole
        ? nothing
        : html`<button
            class="name"
            type="button"
            tabindex="-1"
            title=${about ?? nothing}
            ?disabled=${!about}
            @click=${(event: Event) => help((event.currentTarget as Element).closest(".row"))}
          >
            ${name}
          </button>`
    }
    <div class="control" role="group" aria-label=${name} aria-description=${about ?? nothing}>
      ${control}
    </div>
    <span class="end">${end ?? nothing}</span>
    ${about ? html`<p class="help">${about}</p>` : nothing}
    ${unused ? html`<p class="unused">${unused}</p>` : nothing}
  </div>`;

/** A few words that open what is under them, or the first of what is not there yet. */
export class FoldRow extends LitElement {
  static override properties = {
    name: {},
    said: {},
    add: { type: Boolean },
    open: { type: Boolean },
    about: {},
    content: { attribute: false },
    head: { attribute: false },
    at: {},
  };
  declare name: string;
  declare said: string;
  /** Nothing is there yet: it says "Add". */
  declare add: boolean;
  declare open: boolean;
  declare about: string | undefined;
  declare content: (() => unknown) | undefined;
  /** In the line itself, after its words, such as a switch. */
  declare head: unknown;
  /** What it is about: for another it starts closed, where nothing else keeps that. */
  declare at: string | undefined;

  /** Part of the page it is on, so that what it opens is styled, dragged and found as the rest. */
  protected override createRenderRoot(): this {
    return this;
  }

  constructor() {
    super();
    this.name = "";
    this.said = "";
    this.add = false;
    this.open = false;
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.get("at") !== undefined && !changed.has("open")) this.open = false;
  }

  private readonly toggle = (): void => {
    this.open = !this.open;
    this.dispatchEvent(new CustomEvent("fold-toggled", { detail: this.open }));
  };

  override render() {
    const { open, add, said, name } = this;
    return html`<div class="fold-line">
        <button
          class="opens ${open ? "open" : ""}"
          type="button"
          aria-expanded=${open ? "true" : "false"}
          title=${this.about ?? nothing}
          @click=${this.toggle}
        >
          <span>${name}</span>
          ${
            this.head
              ? html`<span class="said">${said}</span>`
              : add && !open
                ? html`<span class="adds"><ha-icon icon="mdi:plus"></ha-icon>Add</span>`
                : html`<span class="said">${said}</span>`
          }
        </button>
        ${this.head ?? nothing}
      </div>
      ${
        open
          ? html`<div class="opened">
              ${this.about ? html`<p class="dim about">${this.about}</p>` : nothing}
              ${this.content?.()}
            </div>`
          : nothing
      }`;
  }
}
define("tgs-fold-row", FoldRow);

/** Options in groups: those in none as they are, and each group in one line that opens. */
export const grouped = (
  groups: readonly { title: string | undefined; names: readonly string[] }[],
  line: (name: string) => unknown,
  isSet: (name: string) => boolean,
): unknown[] =>
  groups.map(({ title, names }) => {
    if (title === undefined) return names.map(line);
    const own = names.filter(isSet).length;
    return html`<tgs-fold-row
      class="divided"
      .name=${title}
      .said=${own ? `${own} / ${names.length}` : String(names.length)}
      .content=${() => names.map(line)}
    ></tgs-fold-row>`;
  });

/** How much a value has in it, in a word; nothing where there is none. */
export const countOf = (value: unknown): string =>
  Array.isArray(value)
    ? value.length
      ? String(value.length)
      : ""
    : isNode(value)
      ? Object.keys(value).length
        ? `${Object.keys(value).length} set`
        : ""
      : value === true
        ? "On"
        : value === undefined || value === false || value === null
          ? ""
          : String(value as string | number);

// --- controls ----------------------------------------------------------------------------------------

const fits = (options: readonly Option[]): boolean =>
  options.length < 4 &&
  options.every(({ label }) => label.length < 10) &&
  options.reduce((sum, { label }) => sum + label.length, 0) < 21;

/** A few short choices side by side, else a list of Home Assistant's. */
export function choiceControl(
  name: string,
  options: readonly Option[],
  value: unknown,
  set: Set,
  usual?: Usual,
): TemplateResult {
  const known = usual?.value !== undefined && options.some((one) => one.value === usual.value);
  // What it is when left out is one of the list where it is none of the choices, set or not.
  if (fits(options) && (known || (value !== undefined && !usual?.words))) {
    const now = value ?? usual?.value;
    const at = options.findIndex((one) => one.value === now);
    const go = (event: KeyboardEvent) => {
      const rtl = getComputedStyle(event.currentTarget as Element).direction === "rtl";
      const by = {
        ArrowRight: rtl ? -1 : 1,
        ArrowLeft: rtl ? 1 : -1,
        ArrowDown: 1,
        ArrowUp: -1,
      }[event.key];
      if (!by) return;
      event.preventDefault();
      const to = (at + by + options.length) % options.length;
      (event.currentTarget as Element).querySelectorAll<HTMLElement>("button")[to]?.focus();
      set(options[to]!.value);
    };
    return html`<div class="choices" role="radiogroup" aria-label=${name} @keydown=${go}>
      ${options.map(
        (one, index) =>
          html`<button
            type="button"
            role="radio"
            aria-checked=${index === at ? "true" : "false"}
            tabindex=${index === at || (at < 0 && !index) ? 0 : -1}
            class=${value === undefined ? "usual" : ""}
            @click=${() => {
              // A press on the one that is set leaves it out again.
              if (one.value !== value) set(one.value);
              else if (usual?.value !== undefined) set(undefined);
            }}
          >
            ${one.label}
          </button>`,
      )}
    </div>`;
  }
  // One that says what it is when left out would be there twice.
  const others = options.filter(
    (one) => one.value === value || one.label.toLowerCase() !== usual?.words?.toLowerCase(),
  );
  return listControl(name, others, value, set, usual?.words || "Not set");
}

/** One of a list, however short; `words` are for none of them, where that can be. */
export const listControl = (
  name: string,
  options: readonly Option[],
  value: unknown,
  set: Set,
  words?: string,
): TemplateResult =>
  html`<ha-select
    class=${value === undefined ? "usual" : ""}
    .label=${name}
    .value=${value === undefined ? LEFT_OUT : String(value)}
    .options=${[...(words ? [{ value: LEFT_OUT, label: words }] : []), ...options]}
    @selected=${(event: CustomEvent<{ value: string }>) => {
      event.stopPropagation();
      const next = event.detail.value === LEFT_OUT ? undefined : event.detail.value;
      if (next !== value) set(next);
    }}
    ${oneLine()}
  ></ha-select>`;

/** A box to type in. */
export const textControl = (
  name: string,
  value: string,
  set: (text: string) => void,
  placeholder = "",
): TemplateResult =>
  html`<input
    class="entry"
    type="text"
    aria-label=${name}
    placeholder=${placeholder}
    .value=${live(value)}
    @input=${(event: Event) => set((event.target as HTMLInputElement).value)}
  />`;

const numberControl = (
  name: string,
  spec: Record<string, unknown>,
  value: unknown,
  set: Set,
  placeholder: string,
): TemplateResult => {
  const unit = typeof spec.unit_of_measurement === "string" ? spec.unit_of_measurement : "";
  const bound = (key: string) => (typeof spec[key] === "number" ? spec[key] : undefined);
  return html`<span class="entry number">
    <input
      type="number"
      aria-label=${unit ? `${name}, ${unit}` : name}
      placeholder=${placeholder}
      min=${ifDefined(bound("min"))}
      max=${ifDefined(bound("max"))}
      step=${typeof spec.step === "number" ? spec.step : spec.step === "any" ? "any" : 1}
      .value=${typed(typeof value === "number" || typeof value === "string" ? String(value) : "")}
      @input=${(event: Event) => {
        const input = event.target as HTMLInputElement;
        // Half a number, such as "-", is not one yet.
        if (input.validity.badInput) return;
        const next = input.value === "" ? undefined : Number(input.value);
        if (next !== value) set(next);
      }}
    />
    ${unit ? html`<span class="dim" aria-hidden="true">${unit}</span>` : nothing}
  </span>`;
};

/** Home Assistant's own pickers, as high as a line. */
const PICKERS = [
  "entity",
  "icon",
  "area",
  "floor",
  "label",
  "state",
  "attribute",
  "ui_color",
  "ui_action",
];

export const choicesOf = (options: unknown): Option[] =>
  (Array.isArray(options) ? options : []).map((one: unknown) =>
    isNode(one)
      ? { value: String(one.value), label: String(one.label ?? one.value) }
      : { value: String(one), label: String(one) },
  );

/** The control of a value that takes one line, or none for what needs more room. */
export function lineControl(
  hass: Hass,
  field: Field,
  name: string,
  value: unknown,
  set: Set,
  usual?: Usual,
): TemplateResult | undefined {
  const { selector = {} } = field;
  if (field.as || field.schema) return undefined;
  if ("boolean" in selector) {
    return html`<ha-switch
      .checked=${live(value === true)}
      @change=${(event: Event) => {
        event.stopPropagation();
        set((event.target as HTMLInputElement).checked);
      }}
      >${switchName(name)}</ha-switch
    >`;
  }
  if ("time" in selector) {
    const now = typeof value === "string" ? value.split(":").slice(0, 2) : [];
    return html`<input
      class="entry"
      type="time"
      aria-label=${name}
      .value=${now.map((part) => part.padStart(2, "0")).join(":")}
      @change=${(event: Event) => set((event.target as HTMLInputElement).value || undefined)}
    />`;
  }
  const { text, number, select } = selector;
  const words = usual?.words ?? "";
  if (isNode(text) && text.multiple !== true)
    return textControl(
      name,
      typeof value === "string" || typeof value === "number" ? String(value) : "",
      set,
      words,
    );
  if (isNode(number)) return numberControl(name, number, value, set, words);
  if (isNode(select) && !select.multiple && !select.custom_value)
    return choiceControl(name, choicesOf(select.options), value ?? undefined, set, usual);
  if (PICKERS.some((kind) => kind in selector) || (isNode(select) && !select.multiple)) {
    const empty = value === undefined || value === "" || value === null;
    // Home Assistant's pickers are named by their value alone.
    return html`<ha-selector
      role="group"
      aria-label=${name}
      class=${empty ? "usual" : ""}
      .hass=${hass}
      .selector=${selector}
      .value=${value}
      .label=${"entity" in selector ? undefined : empty ? words || "Not set" : name}
      .placeholder=${"icon" in selector || "entity" in selector ? words || undefined : words || "Not set"}
      .required=${field.required === true}
      @value-changed=${(event: CustomEvent<{ value: unknown }>) => {
        event.stopPropagation();
        const next = event.detail.value;
        if (JSON.stringify(next) !== JSON.stringify(value)) set(next);
      }}
      ${oneLine()}
    ></ha-selector>`;
  }
  return undefined;
}

export const layoutStyles = css`
  .sections {
    display: grid;
    gap: 0 32px;
    align-items: start;
  }
  .column {
    min-width: 0;
  }
  .section.start {
    --tgs-fold-order: 1;
    --tgs-fold-mark: none;
  }
  .section > .title,
  .more-options {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }
  .section > .title {
    margin: 16px 0 4px;
    padding-bottom: 4px;
    border-bottom: 1px solid var(--divider-color);
  }
  .section > .title h3 {
    flex: 1;
    margin: 0;
    font-size: 14px;
    font-weight: 500;
    letter-spacing: normal;
    text-transform: none;
    color: var(--primary-text-color);
  }
  .section > .title .dim {
    font-size: 12px;
  }
  .more-options {
    flex-wrap: wrap;
    margin-top: 16px;
    padding-top: 4px;
    border-top: 1px solid var(--divider-color);
  }
  .more-options > span {
    font-weight: 500;
  }
  .more-options button {
    min-height: 32px;
    padding: 0 4px;
    border-radius: 8px;
    color: var(--secondary-text-color);
  }
  .more-options button:hover {
    color: var(--primary-text-color);
    text-decoration: underline;
  }
  tgs-fold-row.divided {
    display: block;
    border-bottom: 1px solid var(--divider-color);
  }
  /* Two columns only where a value is as wide in each as it is in one. */
  .sections {
    max-width: 640px;
  }
  @container (min-width: 960px) {
    .sections.two {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      max-width: none;
    }
  }
`;
