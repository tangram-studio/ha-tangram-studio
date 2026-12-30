import { define } from "../define";
import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { isColorVariable } from "../tangram/themes";
import { opacityOf, withOpacity, writtenAs } from "./colour";
import {
  asCss,
  canFade,
  scaleOf,
  suggestions,
  variablesFor,
  type Suggestion,
} from "./css-value-model";
import { asHex, valueProblem } from "./theme-draft";
import type { ValueChoice } from "./theme-choices";
import { baseVariables, pageVariables } from "./themes";
import { typed } from "./typed";
import { iconButton, ui } from "./ui";

/** Every CSS variable of the page, with what it is now. */
function variablesNow(): Record<string, string> {
  const style = getComputedStyle(document.documentElement);
  const names = Object.keys({ ...baseVariables(), ...pageVariables() });
  return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]));
}

/** `rgb(1, 2, 3)`, or `color(srgb 0.1 0.2 0.3)` for a mix, as the browser says a colour, for its picker. */
function hexOf(color: string): string | undefined {
  const mixed = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)/.exec(color)?.slice(1);
  if (mixed) return hexOf(`rgb(${mixed.map((part) => Math.round(Number(part) * 255)).join(", ")}`);
  const parts = /^rgba?\((\d+), (\d+), (\d+)/.exec(color)?.slice(1);
  return parts && `#${parts.map((part) => Number(part).toString(16).padStart(2, "0")).join("")}`;
}

/** The room of the dot, beside a value that is no colour. */
const GUTTER = html`<i class="gutter"></i>`;

/**
 * The value of a theme's variable, to change where it is read: a line of text with its colour's dot,
 * a slider for a part of a whole, and a list to pick from. What it is without a value of its own
 * stands in its place, to change from there, with a button that uses it as it is. Says `value-set`
 * with the text.
 */
class CssValue extends LitElement {
  static override properties = {
    name: {},
    label: {},
    value: {},
    given: {},
    usual: {},
    modes: { attribute: false },
    mode: {},
    invalid: { type: Boolean },
    fixed: { type: Boolean },
    accepts: { attribute: false },
    typing: { state: true },
    offered: { state: true },
    active: { state: true },
  };
  /** The variable, without `--tangram-`. */
  declare name: string;
  declare label: string;
  declare value: string;
  /** What it is while it has no value, as CSS. */
  declare given: string;
  /** The same in words, where it is not CSS. */
  declare usual: string;
  /** The same in light mode and in dark, where the field is for both and they differ. */
  declare modes: readonly [string, string] | undefined;
  /** Said after the value: the one mode it is for, `Light` or `Dark`. */
  declare mode: string;
  declare invalid: boolean;
  /** Only read: the same line, without what changes it. */
  declare fixed: boolean;
  /** Which values can be used, where not all that the variable takes can. */
  declare accepts: ((name: string, text: string) => boolean) | undefined;
  /** The text while it is being typed: the field is as wide as it. */
  declare typing: string | undefined;
  /** What the open list has. */
  declare offered: readonly Suggestion[] | undefined;
  declare active: number;
  private variables: readonly ValueChoice[] = [];

  static override styles = [
    ui,
    css`
      :host {
        display: flex;
        align-items: center;
        /* Room for the ring of the field, clear of the dot. */
        gap: 12px;
        min-width: 0;
        min-height: 24px;
      }
      input.text {
        flex: 0 1 auto;
        min-width: 24px;
        max-width: 100%;
        height: 24px;
        /* The text stands where it does when it is only read. */
        margin-inline: -4px;
        padding: 0 4px;
        border: none;
        border-radius: 8px;
        background: none;
        color: inherit;
        text-overflow: ellipsis;
        font-family: var(--ha-font-family-code, monospace);
        font-size: 14px;
      }
      .read {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        font-family: var(--ha-font-family-code, monospace);
        font-size: 14px;
      }
      .wide {
        flex-grow: 1 !important;
      }
      /* A default looks as any value; whether it is one is said beside the name. */
      input.text::placeholder {
        color: inherit;
        opacity: 1;
      }
      input.text:focus::placeholder {
        color: var(--secondary-text-color);
      }
      input.text:hover {
        outline: 1px solid var(--divider-color);
      }
      input.text:focus {
        outline: 2px solid var(--primary-color);
        outline-offset: 0;
        background: var(--card-background-color);
      }
      input.text.invalid {
        outline: 1px solid var(--error-color);
      }
      .dot {
        position: relative;
        flex: none;
        width: 20px;
        height: 20px;
        border: 1px solid var(--divider-color);
        border-radius: 50%;
        overflow: hidden;
      }
      /* A value without a colour keeps the dot's room, so that all texts start on one line. */
      .gutter {
        flex: none;
        width: 20px;
      }
      .dot:focus-within {
        outline: 2px solid var(--primary-color);
        outline-offset: 2px;
      }
      .dot > * {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
      .dot input {
        padding: 0;
        opacity: 0;
        cursor: pointer;
      }
      /* No colour that can be shown: a line across. */
      .dot.unset {
        background: linear-gradient(
          to top right,
          transparent calc(50% - 1px),
          var(--secondary-text-color) calc(50% - 1px) calc(50% + 1px),
          transparent calc(50% + 1px)
        );
      }
      input[type="range"] {
        flex: 0 1 140px;
        min-width: 60px;
        height: 24px;
        margin: 0;
        margin-inline-start: auto;
        appearance: none;
        background: none;
        cursor: pointer;
      }
      input[type="range"]:dir(rtl) {
        --tgs-to: to left;
      }
      input[type="range"]::-webkit-slider-runnable-track {
        height: 4px;
        border-radius: 999px;
        background: linear-gradient(
          var(--tgs-to, to right),
          var(--primary-color) var(--at),
          var(--divider-color) var(--at)
        );
      }
      input[type="range"]::-moz-range-track {
        height: 4px;
        border-radius: 999px;
        background: linear-gradient(
          var(--tgs-to, to right),
          var(--primary-color) var(--at),
          var(--divider-color) var(--at)
        );
      }
      input[type="range"]::-webkit-slider-thumb {
        appearance: none;
        width: 14px;
        height: 14px;
        border: none;
        border-radius: 50%;
        background: var(--primary-color);
        translate: 0 -5px;
      }
      input[type="range"]::-moz-range-thumb {
        appearance: none;
        width: 14px;
        height: 14px;
        border: none;
        border-radius: 50%;
        background: var(--primary-color);
      }
      @media (forced-colors: active) {
        input[type="range"] {
          appearance: auto;
        }
      }
      input[type="range"].unset {
        opacity: 0.45;
      }
      ha-icon-button {
        --ha-icon-button-size: 24px;
        --mdc-icon-size: 16px;
      }
      /* Only the value gives way where there is little room. */
      .mode,
      .button {
        flex: none;
      }
      .button {
        display: flex;
      }
      .end {
        margin-inline-start: auto;
      }
      /* On the line pointed at, as the page's own buttons are. */
      @media (hover: hover) {
        ha-icon-button {
          opacity: var(--tgs-line-buttons, 1);
        }
        ha-icon-button:focus-within {
          opacity: 1;
        }
      }
      @media (pointer: coarse) {
        :host,
        input.text {
          min-height: 40px;
        }
        ha-icon-button {
          --ha-icon-button-size: 40px;
        }
      }
      .popup {
        display: flex;
        flex-direction: column;
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 4px;
        width: 340px;
        max-width: calc(100vw - 16px);
        max-height: 280px;
        overflow: hidden;
        border: 1px solid var(--divider-color);
        border-radius: 12px;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        box-shadow: 0 4px 16px rgb(0 0 0 / 20%);
      }
      .popup:not(:popover-open) {
        display: none;
      }
      [role="listbox"] {
        min-height: 0;
        overflow: auto;
        overscroll-behavior: contain;
      }
      /* Over the list, where it stays as the list is scrolled. */
      .opacity {
        display: flex;
        flex: none;
        align-items: center;
        gap: 12px;
        min-height: 40px;
        padding: 0 8px;
      }
      .opacity input {
        flex: 1;
        margin: 0;
      }
      .opacity .dim {
        min-width: 5ch;
        text-align: end;
      }
      [role="option"] {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 32px;
        padding: 4px 8px;
        border-radius: 8px;
        cursor: pointer;
      }
      [role="option"] > span:first-of-type {
        overflow-wrap: anywhere;
      }
      [role="option"].active {
        background: var(--secondary-background-color);
      }
      [role="option"] .dim {
        margin-inline-start: auto;
        font-size: 12px;
        text-align: end;
      }
    `,
  ];

  constructor() {
    super();
    this.name = "";
    this.label = "";
    this.value = "";
    this.given = "";
    this.usual = "";
    this.mode = "";
    this.invalid = false;
    this.fixed = false;
    this.active = -1;
  }

  private get field(): HTMLInputElement {
    // None while it is only read.
    return this.renderRoot.querySelector<HTMLInputElement>("input.text")!;
  }
  override focus(): void {
    if (this.fixed) return;
    this.field.focus();
    this.field.select();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("scroll", this.moved, true);
    window.addEventListener("resize", this.close);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("scroll", this.moved, true);
    window.removeEventListener("resize", this.close);
  }
  /** The list hangs from the field, so it goes when the page is scrolled under it. */
  private moved = (event: Event): void => {
    if (this.offered && event.composedPath()[0] !== this.list) this.close();
  };
  private close = (): void => {
    this.offered = undefined;
    this.active = -1;
  };
  private get list(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('[role="listbox"]');
  }
  private get popup(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(".popup");
  }

  /** How opaque the colour is, where that can be set: not of a gradient, or of no colour at all. */
  private opacity(text: string): number | undefined {
    if (!canFade(this.name) || !text || text === "transparent") return undefined;
    return valueProblem("title-color", text) ? undefined : opacityOf(text);
  }
  /** Out of the slider the list closes, unless the field has the focus again. */
  private readonly outOfPopup = (event: FocusEvent): void => {
    if (event.relatedTarget !== this.field) this.close();
  };

  /** What it is while it has no value, where that is CSS. */
  private get without(): string {
    return this.given || (this.modes ? "" : asCss(this.name, this.usual)) || "";
  }

  /** The field starts from what is shown; left as it was, that is not a value of its own. */
  private readonly fill = (): void => {
    if (this.value || this.field.value) return;
    this.field.value = this.without;
    this.filled = true;
  };
  /** Filled and not pressed yet: the first press selects it all, so typing takes its place. */
  private filled = false;
  private readonly pressed = (): void => {
    const { field } = this;
    if (this.filled && field.selectionStart === field.selectionEnd) field.select();
    this.filled = false;
    if (!this.offered) this.offer(false);
  };
  /** A press on the list leaves the focus in the field; one on the slider takes it there. */
  private readonly pressedPopup = (event: Event): void => {
    const target = event.target as HTMLElement;
    if (target.localName !== "input") event.preventDefault();
    // Safari does not do so itself.
    else target.focus();
  };
  private readonly left = (event: FocusEvent): void => {
    // The list stays while its slider is used.
    if (!this.popup?.contains(event.relatedTarget as Node | null)) this.close();
    this.filled = false;
    if (!this.value) this.field.value = "";
    this.typing = undefined;
  };

  private set(text: string): void {
    const typing = this.typing !== undefined;
    this.typing = undefined;
    if (text.trim() === this.value) return;
    if (typing && !this.value && text.trim() === this.without) return;
    this.dispatchEvent(new CustomEvent("value-set", { detail: text.trim() }));
  }

  /** Opens the list: with all that suits the setting, or what has the text that was typed. */
  private offer(typedNow: boolean): void {
    if (!this.offered)
      this.variables = variablesFor(this.name, variablesNow()).filter(
        ({ value }) => this.accepts?.(this.name, value) ?? true,
      );
    const { value: text, selectionStart } = this.field;
    const found = suggestions(
      this.name,
      typedNow ? { text, caret: selectionStart ?? text.length } : undefined,
      this.variables,
    );
    this.offered =
      found.length || this.opacity(text.trim() || this.without) !== undefined ? found : undefined;
    this.active = -1;
  }

  private take(suggestion: Suggestion): void {
    const { field } = this;
    field.value = suggestion.text;
    field.focus();
    field.setSelectionRange(suggestion.caret, suggestion.caret);
    this.close();
    // Picked, it is a value of its own, also when it is what stood there.
    this.typing = undefined;
    this.set(suggestion.text);
  }

  private key(event: KeyboardEvent): void {
    const { offered } = this;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!offered) return this.offer(false);
      if (!offered.length) return;
      const by = event.key === "ArrowDown" ? 1 : -1;
      const from = this.active < 0 && by < 0 ? 0 : this.active;
      this.active = (from + by + offered.length) % offered.length;
    } else if (event.key === "Enter") {
      const chosen = offered?.[this.active];
      if (chosen) this.take(chosen);
      else {
        this.close();
        if (this.typing !== undefined) this.set(this.field.value);
      }
    } else if (event.key === "Escape" && (offered || this.typing !== undefined)) {
      // First the list goes, then what was typed; what is around it gets the next one.
      event.stopPropagation();
      if (offered) return this.close();
      this.typing = undefined;
      this.field.value = this.value || this.without;
    }
  }

  protected override updated(changed: PropertyValues): void {
    // Emptied while it has the focus: it goes on from what it is now.
    if (changed.has("value") && !this.value && this.field?.matches(":focus")) this.fill();
    const { popup } = this;
    if (!popup) return;
    if (!popup.matches(":popover-open")) {
      popup.showPopover();
      const { left, right, top, bottom } = this.field.getBoundingClientRect();
      const { width, height } = popup.getBoundingClientRect();
      const rtl = getComputedStyle(this).direction === "rtl";
      const x = rtl ? right - width : left;
      popup.style.left = `${Math.max(8, Math.min(x, innerWidth - width - 8))}px`;
      // Over the field where there is no room under it; it stays joined to it as it gets shorter.
      if (bottom + height + 8 > innerHeight && top > innerHeight - bottom)
        popup.style.bottom = `${innerHeight - top + 4}px`;
      else popup.style.top = `${bottom + 4}px`;
    }
    popup.querySelector(".active")?.scrollIntoView({ block: "nearest" });
  }

  override render() {
    const { name, label, value, mode } = this;
    const given = this.without;
    const spoken = mode ? `${label}, ${mode}` : label;
    const forMode = mode ? ` for ${mode}` : "";
    const shown = value || given;
    const color = isColorVariable(name);
    const scale = scaleOf(name);
    const at = scale?.at(shown);
    const without = given || (this.modes?.join(" / ") ?? this.usual);
    // Of two colours, half of each.
    const [light, dark] = this.modes ?? [];
    const dot =
      shown || (this.modes ? `linear-gradient(135deg, ${light} 50%, ${dark} 50%)` : undefined);
    const text = this.typing ?? (value || without);
    const swatches = this.offered?.some((one) => one.swatch);
    if (this.fixed)
      return html`${
          color
            ? html`<i
                class="dot ${dot ? "" : "unset"}"
                style=${styleMap(dot ? { background: dot } : {})}
              ></i>`
            : GUTTER
        }
        <span class="read" title=${value || without}>${value || without}</span>
        ${mode ? html`<span class="mode dim">${mode}</span>` : nothing}`;
    // As wide as its text where something stands after it, else as the line.
    const beside = Boolean(mode || scale);
    return html`${
        color
          ? html`<span class="dot ${dot ? "" : "unset"}">
              <i style=${styleMap({ background: dot ?? "none" })}></i>
              <input
                type="color"
                title=${shown || "Pick a colour"}
                aria-label="Pick ${spoken}"
                @pointerdown=${this.ready}
                @focus=${this.ready}
                @input=${(event: Event) =>
                  this.set(writtenAs(shown, (event.target as HTMLInputElement).value))}
              />
            </span>`
          : GUTTER
      }
      <input
        class="text ${this.invalid ? "invalid" : ""} ${beside ? "" : "wide"}"
        style=${styleMap({ width: beside ? `calc(${Math.max(2, text.length)}ch + 8px)` : "0" })}
        type="text"
        role="combobox"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        aria-label=${spoken}
        aria-autocomplete="list"
        aria-expanded=${this.offered?.length ? "true" : "false"}
        aria-controls="list"
        aria-activedescendant=${this.active >= 0 ? `option-${this.active}` : nothing}
        aria-invalid=${this.invalid ? "true" : "false"}
        placeholder=${without}
        .value=${typed(value)}
        @click=${this.pressed}
        @input=${(event: Event) => {
          this.filled = false;
          this.typing = (event.target as HTMLInputElement).value;
          this.offer(true);
        }}
        @keydown=${this.key}
        @focus=${this.fill}
        @blur=${this.left}
        @change=${(event: Event) => {
          if (this.typing !== undefined) this.set((event.target as HTMLInputElement).value);
        }}
      />
      ${
        this.offered
          ? html`<div
              class="popup"
              popover="manual"
              @focusout=${this.outOfPopup}
              @pointerdown=${this.pressedPopup}
              @mousedown=${this.pressedPopup}
            >
              ${this.fader(this.typing?.trim() || shown, spoken)}
              <div id="list" role="listbox" aria-label="Values for ${spoken}">
                ${this.offered.map(
                  (one, index) =>
                    html`<div
                      id="option-${index}"
                      role="option"
                      class=${index === this.active ? "active" : ""}
                      aria-selected=${one.text === value ? "true" : "false"}
                      @pointermove=${() => (this.active = index)}
                      @click=${() => this.take(one)}
                    >
                      ${
                        one.swatch
                          ? html`<i class="dot" style=${styleMap({ background: one.value })}></i>`
                          : swatches
                            ? GUTTER
                            : nothing
                      }
                      <span>${one.label}</span>
                      ${
                        one.label === one.value || one.value === `var(${one.label})`
                          ? nothing
                          : html`<span class="dim">${one.value}</span>`
                      }
                    </div>`,
                )}
              </div>
            </div>`
          : nothing
      }
      ${mode ? html`<span class="mode dim">${mode}</span>` : nothing}
      ${
        scale
          ? html`<input
              type="range"
              class=${at === undefined ? "unset" : ""}
              style=${styleMap({ "--at": `${((at ?? 0) / scale.max) * 100}%` })}
              min="0"
              max=${scale.max}
              step=${scale.step}
              aria-label="${spoken}, slider"
              aria-valuetext=${shown || without}
              .value=${String(at ?? 0)}
              @input=${(event: Event) =>
                this.set(scale.text(Number((event.target as HTMLInputElement).value)))}
            />`
          : nothing
      }
      <span class="button ${scale ? "" : "end"}">
        ${
          value
            ? iconButton(
                "mdi:close",
                `Clear${forMode}`,
                () => this.replace(""),
                false,
                `Clear ${label}${forMode}`,
              )
            : iconButton(
                "mdi:arrow-collapse-left",
                "Use this value",
                () => this.replace(given),
                !given,
                `Use this value for ${spoken}`,
              )
        }
      </span>`;
  }

  /** The slider for how opaque the colour is, in the open list. */
  private fader(text: string, spoken: string) {
    const opacity = this.opacity(text);
    if (opacity === undefined) return nothing;
    return html`<label class="opacity">
      <span>Opacity</span>
      <input
        type="range"
        style=${styleMap({ "--at": `${opacity}%` })}
        min="0"
        max="100"
        aria-label="Opacity of ${spoken}"
        aria-valuetext="${opacity}%"
        .value=${String(opacity)}
        @input=${(event: Event) =>
          this.set(
            withOpacity(
              this.value || this.without,
              Number((event.target as HTMLInputElement).value),
            ),
          )}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          this.focus();
          this.close();
        }}
      />
      <span class="dim">${opacity}%</span>
    </label>`;
  }

  /** The browser's picker starts from the colour as it is drawn, a variable's too. */
  private ready = (event: Event): void => {
    const input = event.target as HTMLInputElement;
    const drawn = getComputedStyle(input.previousElementSibling!).backgroundColor;
    input.value = asHex(this.value) ?? hexOf(drawn) ?? "#000000";
  };

  /** By the button: the field is ready for the next change, with the list closed. */
  private replace(text: string): void {
    this.field.value = text;
    this.set(text);
    this.focus();
  }
}
define("tgs-css-value", CssValue);
