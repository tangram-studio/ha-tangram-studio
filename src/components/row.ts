import { css, html, nothing } from "lit";
import { fireAction } from "../ha/adapters/actions";
import { doesSomething, withDefaults } from "../ha/actions";
import { describeActions } from "../ha/action-words";
import { Gestures } from "../ha/gestures";
import { availability } from "../ha/types";
import type { ListConfig, RowConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./icon";
import "./graph";
import { inputOf, inputProblem, pressCall, setValueCall, type InputSpec } from "./input-model";
import { cssColor } from "./style";
import "./sub-button";
import { rowsFrom } from "./rows-from";
import { entityName } from "./text";

/** A readout: icon, name, a line under it, and a value. */
export class TangramRow extends Part<Omit<RowConfig, "type">> {
  static override properties = { ...Part.properties, typed: { state: true } };
  /** What is wrong with what was typed in the box, until it is right or the state changes. */
  declare typed: string | undefined;
  static override styles = [
    shared,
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
      .icon {
        display: inline-flex;
        flex: none;
        justify-content: center;
        width: 32px;
      }
      /* As Home Assistant's markdown list: the text 40px in, as its list's padding, the marker
         ending a space before it, and lines that wrap under the text, not under the bullet. */
      .text.bulleted {
        position: relative;
        padding-inline-start: 40px;
      }
      .bullet {
        position: absolute;
        inset-inline-start: 0;
        top: 0;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        width: 40px;
        /* The title's first line, whatever its size. */
        height: 1lh;
        font-size: var(--tangram-title-size, 14px);
        color: var(--tgs-bullet-color, var(--tangram-bullet-color, currentColor));
      }
      /* A character and a space, as the marker Home Assistant's list draws. */
      .bullet > span {
        font-size: var(--tangram-bullet-size, inherit);
        line-height: 1;
        white-space: pre;
      }
      .bullet > ha-icon {
        --mdc-icon-size: var(--tangram-bullet-size, 16px);
        margin-inline-end: 4px;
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
      .secondary {
        font-size: var(--tangram-row-secondary-size, var(--tangram-subtitle-size, 12px));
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
        outline: 2px solid var(--primary-color);
        outline-offset: 1px;
      }
      .row > input.box[aria-invalid="true"] {
        border-color: var(--tgs-error-text);
      }
      .subs {
        display: flex;
        flex: none;
        gap: 6px;
      }
      .subs > * {
        pointer-events: auto;
      }
      .off {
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
    const line = (value: RowConfig["title"]) => ({
      entity: now.entity,
      name: now.name,
      line: value,
    });
    const value = now.value ?? (now.entity ? "state" : false);
    const bullet = now.bullet === true ? "•" : now.bullet || undefined;
    const stateObj = now.entity ? hass.states[now.entity] : undefined;
    const box = now.input !== false && state === "ok" ? inputOf(stateObj) : undefined;
    const press = now.input !== false && stateObj ? pressCall(now.entity) : undefined;
    return html`<div
        class="row ${now.wrap ? "wrap" : ""} ${disabled || (state !== "ok" && state !== "none") ? "off" : ""}"
        ?inert=${disabled}
      >
        ${
          usable
            ? html`<div
                  class="surface"
                  role="button"
                  tabindex="0"
                  aria-label=${entityName(hass, now.entity, now.name) || "Row"}
                  aria-describedby="secondary value actions"
                  @pointerdown=${this.gestures.down}
                  @pointermove=${this.gestures.move}
                  @pointerup=${this.gestures.up}
                  @pointercancel=${this.gestures.cancel}
                  @pointerleave=${this.gestures.cancel}
                  @keydown=${this.gestures.key}
                  @contextmenu=${(event: Event) => event.preventDefault()}
                ></div>
                <span id="actions" hidden>${describeActions(now)}</span>`
            : nothing
        }
        ${
          (now.show_icon ?? true) && (now.entity || now.icon)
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
                    /^[a-z]+:[a-z0-9-]+$/.test(bullet)
                      ? html`<ha-icon .icon=${bullet}></ha-icon>`
                      : html`<span>${bullet} </span>`
                  }</span
                >`
              : nothing
          }
          <tgs-line class="title" .hass=${hass} .config=${line(now.title ?? "name")}></tgs-line>
          ${
            now.secondary === undefined
              ? nothing
              : html`<tgs-line
                  id="secondary"
                  class="secondary"
                  .hass=${hass}
                  .config=${line(now.secondary)}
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
            ? html`<div class="subs">
                ${now.sub_buttons.map(
                  (item) => html`<tgs-sub-button .hass=${hass} .config=${item}></tgs-sub-button>`,
                )}
              </div>`
            : nothing
        }
      </div>
      ${
        this.problems.length || this.typed
          ? html`<div class="problems" id="typed" role="alert">
              ${[...this.problems, ...(this.typed ? [this.typed] : [])].join("; ")}
            </div>`
          : nothing
      }`;
  }

  /** The box for typing a value; sent on Enter, or when it loses focus, once it is right. */
  /**
   * Presses the entity. With `press_confirmation`, through Home Assistant's own action, which asks
   * first, as its cards do for an action's `confirmation`.
   */
  private press(call: NonNullable<ReturnType<typeof pressCall>>) {
    const confirmation = this.now.press_confirmation;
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
customElements.define("tgs-row", TangramRow);

/** Rows under an optional heading. */
export class TangramList extends Part<Omit<ListConfig, "type">> {
  static override styles = [
    shared,
    css`
      :host {
        display: block;
      }
      .list {
        padding: var(--tangram-padding, 8px);
      }
      /* As Home Assistant's entities card: 8px between rows, the graph right after the last. */
      tgs-row + tgs-row {
        margin-top: var(--tangram-row-gap, 8px);
      }
      .list > tgs-graph {
        margin-top: 0;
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
      /* As Home Assistant's card header, measured on 2026.12.0: the title 20px from the card's top
         on a 1.2 line, the first row 16.2px under it (its header's 24px, less the 7.8px its rows
         start inside it). A 24px title puts the first row at 66px, as there. */
      .head {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        padding: max(0px, calc(20px - var(--tgs-padding-top, var(--tangram-padding, 8px)))) 8px
          16.2px;
        font-size: var(--tangram-list-title-size, 16px);
        font-weight: var(--tangram-list-title-weight, 500);
        line-height: 1.2;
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
    const title = now.title ?? (now.name ? ("name" as const) : undefined);
    // The list's bullet for every row that gives none of its own.
    const bullets = {
      ...(now.bullet !== undefined && { bullet: now.bullet }),
      ...(now.bullet_color !== undefined && { bullet_color: now.bullet_color }),
    };
    const rows = [...now.rows, ...(now.rows_from ? rowsFrom(hass, now.rows_from) : [])].map(
      (row) => ({ ...bullets, ...row }),
    );
    const scrolls = now.visible_rows !== undefined && rows.length > now.visible_rows;
    return html`<div class="list" ?inert=${now.disabled === true}>
      ${
        title === undefined
          ? nothing
          : html`<div class="head" role="heading" aria-level="3">
              ${
                now.icon
                  ? html`<tgs-icon
                      .hass=${hass}
                      .config=${{ icon: now.icon, color: now.color }}
                    ></tgs-icon>`
                  : nothing
              }
              <tgs-line
                .hass=${hass}
                .config=${{ entity: now.entity, name: now.name, line: title }}
              ></tgs-line>
            </div>`
      }
      <div class="rows ${scrolls ? "scrolls" : ""}">
        ${rows.map((row) => html`<tgs-row .hass=${hass} .config=${row}></tgs-row>`)}
      </div>
      ${
        now.graph
          ? html`<tgs-graph .hass=${hass} .options=${now.graph} .entity=${now.entity}></tgs-graph>`
          : nothing
      }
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
customElements.define("tgs-list", TangramList);
