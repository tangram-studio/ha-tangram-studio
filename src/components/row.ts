import { define } from "../define";
import { css, html, nothing, type PropertyValues } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { fireAction } from "../ha/adapters/actions";
import { doesSomething, withDefaults } from "../ha/actions";
import { describeActions } from "../ha/action-words";
import { Gestures } from "../ha/gestures";
import { availability } from "../ha/types";
import type { ListConfig, RowConfig } from "../schema/components";
import { Part, shared } from "./base";
import { heldCard, heldCardIn, unframed } from "./held-card";
import { placeSubDividers } from "./divider";
import "./icon";
import { inputOf, inputProblem, pressCall, setValueCall, type InputSpec } from "./input-model";
import { cssColor } from "./style";
import "./sub-button";
import { keysOf } from "./made";
import { entityName, spokenDisabled } from "./text";

/** A readout: icon, name, a line under it, and a value. */
export class TangramRow extends Part<Omit<RowConfig, "type">> {
  static override properties = { ...Part.properties, typed: { state: true } };
  /** What is wrong with what was typed in the box, until it is right or the state changes. */
  declare typed: string | undefined;
  static override styles = [
    shared,
    heldCard,
    css`
      :host {
        display: block;
        min-width: 0;
      }
      .row {
        position: relative;
        display: flex;
        align-items: center;
        gap: 12px;
        /* As Home Assistant's entities card: 40px for one line, taller as the text needs. */
        box-sizing: border-box;
        min-height: var(--tangram-row-height, 40px);
        min-width: 0;
        padding: 0 8px;
        border-radius: 10px;
      }
      .surface {
        position: absolute;
        inset: 0;
        border-radius: inherit;
        cursor: pointer;
        touch-action: manipulation;
      }
      .surface:hover {
        background: var(--tgs-surface);
      }
      .row > :not(.surface) {
        position: relative;
        pointer-events: none;
      }
      /* As Home Assistant's entities card: the icon centred in a 40px slot, the text 16px after it
         (the row's own 12px gap, and the rest here). */
      .icon {
        display: inline-flex;
        flex: none;
        justify-content: center;
        width: var(--tangram-row-icon-width, 40px);
        margin-inline-end: calc(var(--tangram-row-icon-gap, 16px) - 12px);
      }
      /* As Home Assistant's markdown list: the text 40px in, as its list's padding, the bullet in
         that gutter ending 11px before it, and lines that wrap under the text, not under the bullet. */
      .text.bulleted {
        position: relative;
        padding-inline-start: var(--tangram-bullet-indent, 40px);
      }
      .bullet {
        position: absolute;
        inset-inline-start: 0;
        top: 0;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        width: var(--tangram-bullet-indent, 40px);
        padding-inline-end: var(--tangram-bullet-gap, 11px);
        /* The title's first line, whatever its size. */
        height: 1lh;
        font-size: var(--tangram-title-size, 14px);
        color: var(--tgs-bullet-color, var(--tangram-bullet-color, currentColor));
      }
      /* bullet: true, the disc of a markdown list. */
      .bullet > .disc {
        flex: none;
        width: var(--tangram-bullet-size, 4px);
        height: var(--tangram-bullet-size, 4px);
        border-radius: 50%;
        background: currentColor;
      }
      .bullet > span {
        font-size: var(--tangram-bullet-size, inherit);
        line-height: 1;
      }
      .bullet > ha-icon {
        --mdc-icon-size: var(--tangram-bullet-size, 16px);
      }
      .text {
        flex: 1 1 0;
        min-width: 0;
      }
      /* Home Assistant's rows by default; template-entity-row's are 14px on 22.4px lines. */
      .text {
        line-height: var(--tangram-row-line-height, normal);
      }
      .title {
        font-size: var(--tangram-title-size, 14px);
        font-weight: var(--tangram-title-weight, normal);
        font-style: var(--tangram-title-style, normal);
        color: var(--tangram-title-color, inherit);
      }
      .subtitle {
        font-size: var(--tangram-row-subtitle-size, var(--tangram-subtitle-size, 12px));
        font-weight: var(--tangram-subtitle-weight, normal);
        font-style: var(--tangram-subtitle-style, normal);
        color: var(--tangram-subtitle-color, var(--secondary-text-color));
      }
      .value {
        flex: 0 1 auto;
        max-width: 50%;
        font-size: var(--tangram-title-size, 14px);
        text-align: end;
      }
      .wrap {
        --tgs-wrap: normal;
      }
      .row > input.box {
        pointer-events: auto;
        flex: 0 1 12em;
        min-width: 4em;
        box-sizing: border-box;
        height: 36px;
        padding: 0 10px;
        border: 1px solid var(--tangram-input-border-color, var(--divider-color));
        border-radius: var(--tangram-input-radius, 10px);
        background: var(--tangram-input-background, var(--tgs-surface));
        color: var(--primary-text-color);
        font: inherit;
        font-size: var(--tangram-title-size, 14px);
      }
      /* Home Assistant's plain small button (ha-button), as its entities card draws Press, measured
         on 2026.12.0: a 62x32 pill, 14px text, its right edge 6px into the card's padding. */
      .row > button.press {
        pointer-events: auto;
        flex: none;
        height: 32px;
        margin-inline-end: -15px;
        padding: 0 12px;
        border: 1px solid transparent;
        border-radius: var(--tangram-press-radius, 9999px);
        background: transparent;
        color: var(--tangram-press-color, var(--ha-color-on-primary-normal, var(--primary-color)));
        font: inherit;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
      }
      .row > button.press:hover {
        background: color-mix(in srgb, currentColor 8%, transparent);
      }
      .row > button.press:disabled {
        color: var(--disabled-text-color);
        cursor: default;
      }
      .row > button.press:focus-visible,
      .row > input.box:focus-visible {
        outline: 2px solid var(--tangram-focus-color, var(--primary-color));
        outline-offset: 1px;
      }
      .row > input.box[aria-invalid="true"] {
        border-color: var(--tgs-error-text);
      }
      .subs {
        display: flex;
        flex: none;
        align-items: center;
        gap: 6px;
      }
      .subs > :not(tgs-divider) {
        pointer-events: auto;
      }
      /* Unavailable: the icon and the controls fade, the words stay readable. */
      .off[inert],
      .off:not([inert]) > .icon,
      .off:not([inert]) > .press {
        opacity: var(--tgs-off-opacity);
      }
      .problems {
        padding: 0 8px;
        font-size: 12px;
        color: var(--tgs-error-text);
        overflow-wrap: anywhere;
      }
    `,
  ];

  private readonly gestures = new Gestures(this, () => this.now);

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now, hass } = this;
    const state = availability(hass, now.entity);
    const disabled = now.disabled === true;
    const usable =
      state !== "missing" &&
      Object.values(withDefaults(now)).some((a) => typeof a === "object" && doesSomething(a));
    const name = entityName(hass, now.entity, now.name);
    // A text of its own is what people see, and what they say to a voice control.
    const worded = now.title !== undefined && now.title !== "name" && now.title !== false;
    const line = (value: RowConfig["title"]) => ({
      entity: now.entity,
      name: now.name,
      line: value,
      scroll: now.overflow === "scroll",
    });
    const value = now.value ?? (now.entity ? "state" : false);
    const bullet = now.bullet || undefined;
    const stateObj = now.entity ? hass.states[now.entity] : undefined;
    const box = now.input !== false && state === "ok" ? inputOf(stateObj) : undefined;
    const press = now.input !== false && stateObj ? pressCall(now.entity) : undefined;
    return html`<div
        class="row ${now.overflow === "wrap" ? "wrap" : ""} ${disabled || (state !== "ok" && state !== "none") ? "off" : ""}"
        ?inert=${disabled}
      >
        ${
          usable
            ? html`<div
                  class="surface"
                  role="button"
                  tabindex="0"
                  aria-label=${worded ? nothing : name || "Row"}
                  aria-labelledby=${worded ? (name ? "title name" : "title") : nothing}
                  aria-describedby="subtitle value actions"
                  @pointerdown=${this.gestures.down}
                  @pointermove=${this.gestures.move}
                  @pointerup=${this.gestures.up}
                  @pointercancel=${this.gestures.cancel}
                  @pointerleave=${this.gestures.cancel}
                  @keydown=${this.gestures.key}
                  @click=${this.gestures.click}
                  @contextmenu=${(event: Event) => event.preventDefault()}
                ></div>
                ${worded && name ? html`<span id="name" hidden>${name}</span>` : nothing}
                <span id="actions" hidden>${describeActions(now, this.hass)}</span>`
            : nothing
        }
        ${
          (now.show_icon ?? true) && (now.entity || now.icon || typeof now.picture === "string")
            ? html`<span class="icon"
                ><tgs-icon
                  .hass=${hass}
                  .config=${{
                    entity: now.entity,
                    icon: now.icon,
                    color: now.color,
                    picture: now.picture,
                    // Off unless asked for, as on Home Assistant's entities card.
                    state_color: now.state_color ?? false,
                    animation: now.icon_animation,
                  }}
                ></tgs-icon
              ></span>`
            : nothing
        }
        <div class="text ${bullet ? "bulleted" : ""}">
          ${
            bullet
              ? html`<span
                  class="bullet"
                  aria-hidden="true"
                  style=${now.bullet_color ? `--tgs-bullet-color: ${cssColor(now.bullet_color)}` : nothing}
                  >${
                    bullet === true
                      ? html`<i class="disc"></i>`
                      : /^[a-z]+:[a-z0-9-]+$/.test(bullet)
                        ? html`<ha-icon .icon=${bullet}></ha-icon>`
                        : html`<span>${bullet}</span>`
                  }</span
                >`
              : nothing
          }
          ${
            now.title === false
              ? nothing
              : html`<tgs-line
                  id="title"
                  class="title"
                  .hass=${hass}
                  .config=${line(now.title ?? "name")}
                ></tgs-line>`
          }
          ${
            now.subtitle === undefined || now.subtitle === false
              ? nothing
              : html`<tgs-line
                  id="subtitle"
                  class="subtitle"
                  .hass=${hass}
                  .config=${line(now.subtitle)}
                ></tgs-line>`
          }
        </div>
        ${
          box && stateObj
            ? this.box(box, stateObj.state)
            : press
              ? html`<button
                  class="press"
                  ?disabled=${stateObj?.state === "unavailable"}
                  @click=${() => this.press(press)}
                >
                  Press
                </button>`
              : value === false
                ? nothing
                : html`<tgs-line
                    id="value"
                    class="value"
                    style=${now.value_color ? `color: ${cssColor(now.value_color)}` : nothing}
                    .hass=${hass}
                    .config=${line(value)}
                  ></tgs-line>`
        }
        ${
          now.sub_buttons?.length
            ? html`<div class="subs" @tgs-hidden=${() => placeSubDividers(this.renderRoot)}>
                ${now.sub_buttons.map((item) =>
                  item.type === "divider"
                    ? html`<tgs-divider divider .hass=${hass} .config=${item}></tgs-divider>`
                    : item.type === "ha_card"
                      ? heldCardIn(hass, item)
                      : html`<tgs-sub-button .hass=${hass} .config=${item}></tgs-sub-button>`,
                )}
              </div>`
            : nothing
        }
      </div>
      ${disabled ? spokenDisabled(hass, now.entity, now.name) : nothing}
      ${
        this.problems.length || this.typed
          ? html`<div class="problems" id="typed" role="alert">
              ${[...this.problems, ...(this.typed ? [this.typed] : [])].join("; ")}
            </div>`
          : nothing
      }`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    placeSubDividers(this.renderRoot);
  }

  /** The box for typing a value; sent on Enter, or when it loses focus, once it is right. */
  /**
   * Presses the entity. With `confirmation`, through Home Assistant's own action, which asks
   * first, as its cards do for an action's `confirmation`.
   */
  private press(call: NonNullable<ReturnType<typeof pressCall>>) {
    const confirmation = this.now.confirmation;
    if (!confirmation) {
      this.hass.callService(call.domain, call.service, call.data).catch(() => {});
      return;
    }
    fireAction(
      this,
      {
        entity: this.now.entity,
        tap_action: {
          action: "perform-action",
          perform_action: `${call.domain}.${call.service}`,
          target: { entity_id: call.data.entity_id },
          confirmation,
        },
      },
      "tap",
    );
  }

  private box(spec: InputSpec, current: string) {
    const name = entityName(this.hass, this.now.entity, this.now.name) || "Value";
    const send = (event: Event) => {
      const input = event.target as HTMLInputElement;
      const text = input.value;
      if (text === current) {
        this.typed = undefined;
        return;
      }
      const problem = inputProblem(spec, text);
      this.typed = problem && `${name}: ${problem}`;
      if (problem) return;
      const call = setValueCall(this.now.entity!, spec, text);
      this.hass.callService(call.domain, call.service, call.data).catch((error: unknown) => {
        this.typed = `${name}: ${error instanceof Error ? error.message : String(error)}`;
      });
    };
    // `change` comes on Enter and when it loses focus.
    return html`<input
      class="box"
      type=${spec.password ? "password" : spec.kind === "number" ? "number" : "text"}
      .value=${current}
      aria-label=${name}
      aria-invalid=${this.typed ? "true" : "false"}
      aria-describedby=${this.typed ? "typed" : nothing}
      min=${(spec.kind === "number" ? spec.min : undefined) ?? nothing}
      max=${(spec.kind === "number" ? spec.max : undefined) ?? nothing}
      step=${spec.step ?? (spec.kind === "number" ? "any" : nothing)}
      minlength=${(spec.kind === "text" ? spec.min : undefined) ?? nothing}
      maxlength=${(spec.kind === "text" ? spec.max : undefined) ?? nothing}
      placeholder=${spec.unit ?? nothing}
      @change=${send}
    />`;
  }
}
define("tgs-row", TangramRow);

/** Rows, one under another; a heading over them is a part of a stack. */
export class TangramList extends Part<Omit<ListConfig, "type">> {
  static override styles = [
    shared,
    unframed,
    css`
      :host {
        display: block;
      }
      .list {
        padding: var(--tangram-padding, 8px);
      }
      /* As Home Assistant's entities card: 8px between rows. */
      tgs-frame[inert] {
        opacity: var(--tgs-off-opacity);
      }
      .rows > * + * {
        margin-top: var(--tangram-row-gap, 8px);
      }
      .rows {
        position: relative;
      }
      /* Beyond visible_rows, the rest scroll; the height is the first rows', measured. */
      .rows.scrolls {
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-width: thin;
      }
      .problems {
        padding: 0 8px;
        font-size: 12px;
        color: var(--tgs-error-text);
      }
    `,
  ];

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now, hass } = this;
    // The list's bullet for every row that gives none of its own.
    const bullets = {
      ...(now.bullet !== undefined && { bullet: now.bullet }),
      ...(now.bullet_color !== undefined && { bullet_color: now.bullet_color }),
    };
    // A repeated row stays its entity's when others come, go or change places.
    const keys = keysOf(now.rows);
    const rows = now.rows.map((row) =>
      row.type === "ha_card"
        ? row
        : {
            ...bullets,
            ...row,
            // Each says so itself, and can still be read.
            ...(now.disabled === true && { disabled: true }),
          },
    );
    const scrolls = now.visible_rows !== undefined && rows.length > now.visible_rows;
    return html`<div class="list">
      <div class="rows ${scrolls ? "scrolls" : ""}">
        ${repeat(
          rows,
          (_, index) => keys[index],
          (row) =>
            row.type === "ha_card"
              ? html`<tgs-frame
                  class="unframed"
                  ?inert=${now.disabled === true}
                  .hass=${hass}
                  .config=${row}
                ></tgs-frame>`
              : html`<tgs-row .hass=${hass} .config=${row}></tgs-row>`,
        )}
      </div>
      ${
        this.problems.length
          ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>`
          : nothing
      }
    </div>`;
  }

  /** Measures the rows again whenever one changes size, such as a second line coming. */
  private readonly sized = new ResizeObserver(() => this.fit());

  protected override updated(): void {
    this.sized.disconnect();
    const box = this.renderRoot.querySelector<HTMLElement>(".rows");
    if (!box) return;
    for (const row of box.children) this.sized.observe(row);
    this.fit();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sized.disconnect();
  }

  /** As tall as the first `visible_rows` rows, when there are more. */
  private fit(): void {
    const box = this.renderRoot.querySelector<HTMLElement>(".rows");
    if (!box) return;
    const rows = [...box.children] as HTMLElement[];
    const shown = this.now?.visible_rows;
    const last = shown !== undefined && rows.length > shown ? rows[shown - 1] : undefined;
    const height = last ? `${last.offsetTop + last.offsetHeight}px` : "";
    if (box.style.maxHeight !== height) box.style.maxHeight = height;
  }
}
define("tgs-list", TangramList);
