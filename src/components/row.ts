import { css, html, nothing } from "lit";
import { doesSomething, withDefaults } from "../ha/actions";
import { describeActions } from "../ha/action-words";
import { Gestures } from "../ha/gestures";
import { availability } from "../ha/types";
import type { ListConfig, RowConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./icon";
import { cssColor } from "./style";
import "./sub-button";
import { entityName } from "./text";

/** A readout: icon, name, a line under it, and a value. */
export class TangramRow extends Part<Omit<RowConfig, "type">> {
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
        min-height: var(--tangram-row-height, 44px);
        min-width: 0;
        padding: 2px 8px;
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
      .text {
        flex: 1 1 0;
        min-width: 0;
      }
      .title {
        font-size: var(--tangram-title-size, 14px);
        color: var(--tangram-title-color, inherit);
      }
      .secondary {
        font-size: var(--tangram-subtitle-size, 12px);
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
                    animation: now.icon_animation,
                  }}
                ></tgs-icon
              ></span>`
            : nothing
        }
        <div class="text">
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
          value === false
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
        this.problems.length
          ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>`
          : nothing
      }`;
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
      .head {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        padding: 6px 8px 8px;
        font-size: 16px;
        font-weight: 500;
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
      ${now.rows.map((row) => html`<tgs-row .hass=${hass} .config=${row}></tgs-row>`)}
      ${
        this.problems.length
          ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>`
          : nothing
      }
    </div>`;
  }
}
customElements.define("tgs-list", TangramList);
