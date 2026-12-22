// Simple clones of Home Assistant's tile card, graph, and brightness and area controls features,
// for the documentation site only, where Home Assistant's own do not exist. They are defined under
// Home Assistant's names, and `window.loadCardHelpers` makes the tile, so the components draw them
// through the same adapters as in Home Assistant. Their sizes and colours are Home Assistant's
// (frontend 2026.12); what they work out is in clones-model.ts. Presses call services on the page's
// made-up hass, as Home Assistant's own would.
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import type { Hass, HassEntity } from "../ha/types";
import {
  areaControls,
  brightnessOf,
  clonedCard,
  controlCall,
  tileColor,
  tileState,
  type Control,
} from "./clones-model";
import { namedIconPath, stateIconPath, type Snapshot } from "./model";

const moreInfo = (from: HTMLElement, entityId: string) =>
  from.dispatchEvent(
    new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }),
  );

const pressed = (event: KeyboardEvent) => event.key === "Enter" || event.key === " ";

export function defineClones(ha: Snapshot): void {
  // --- the brightness slider (hui-light-brightness-card-feature, ha-control-slider) -------------

  class Brightness extends LitElement {
    static override properties = {
      hass: { attribute: false },
      entity: {},
      held: { state: true },
    };
    declare hass: Hass | undefined;
    declare entity: string;
    /** The value while it is dragged or keyed, before it is sent. */
    declare held: number | undefined;
    private pointer?: number;

    static override styles = css`
      :host {
        display: block;
        height: var(--feature-height, 42px);
      }
      .slider {
        --handle-size: 4px;
        --handle-margin: calc(var(--feature-height, 42px) / 8);
        position: relative;
        width: 100%;
        height: 100%;
        overflow: hidden;
        border-radius: var(--feature-border-radius, 12px);
        cursor: pointer;
        outline: none;
        pointer-events: auto;
        touch-action: pan-y;
        transform: translateZ(0);
        transition: box-shadow 0.18s ease-in-out;
      }
      .slider:focus-visible {
        box-shadow: 0 0 0 2px var(--feature-color);
      }
      .slider[aria-disabled="true"] {
        cursor: not-allowed;
      }
      .background {
        position: absolute;
        inset: 0;
        background: var(--feature-color);
        opacity: 0.2;
      }
      .bar {
        --size: calc(100% - 2 * var(--handle-margin) - var(--handle-size));
        position: absolute;
        inset: 0;
        border-radius: min(var(--feature-border-radius, 12px), var(--ha-border-radius-md, 8px));
        background: var(--feature-color);
        transform: translate3d(calc((var(--value, 0) - 1) * var(--size)), 0, 0);
        transition:
          transform 0.18s ease-in-out,
          background-color 0.18s ease-in-out;
      }
      .bar:dir(rtl) {
        transform: translate3d(calc((1 - var(--value, 0)) * var(--size)), 0, 0);
      }
      .bar::after {
        content: "";
        position: absolute;
        inset-block: 0;
        inset-inline-end: var(--handle-margin);
        width: var(--handle-size);
        height: 50%;
        margin: auto;
        border-radius: var(--handle-size);
        background: #fff;
      }
      .off {
        visibility: hidden;
      }
      @media (prefers-reduced-motion: reduce) {
        .slider,
        .bar {
          transition: none;
        }
      }
    `;

    private get state(): HassEntity | undefined {
      return this.hass?.states[this.entity];
    }

    private get disabled(): boolean {
      return !this.state || ["unavailable", "unknown"].includes(this.state.state);
    }

    private valueAt(event: PointerEvent): number {
      const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
      const rtl = getComputedStyle(this).direction === "rtl";
      const share = (event.clientX - box.left) / box.width;
      return Math.min(100, Math.max(1, Math.round((rtl ? 1 - share : share) * 100)));
    }

    private send(value: number): void {
      this.held = undefined;
      void this.hass?.callService("light", "turn_on", {
        entity_id: this.entity,
        brightness_pct: value,
      });
    }

    private down = (event: PointerEvent) => {
      if (this.disabled) return;
      this.pointer = event.pointerId;
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      this.held = this.valueAt(event);
    };
    private move = (event: PointerEvent) => {
      if (event.pointerId === this.pointer) this.held = this.valueAt(event);
    };
    private up = (event: PointerEvent) => {
      if (event.pointerId !== this.pointer) return;
      this.pointer = undefined;
      this.send(this.valueAt(event));
    };
    private cancel = () => {
      this.pointer = undefined;
      this.held = undefined;
    };

    private key = (event: KeyboardEvent) => {
      if (this.disabled) return;
      const now = this.held ?? brightnessOf(this.state);
      const rtl = getComputedStyle(this).direction === "rtl";
      const step: Record<string, number> = {
        ArrowRight: rtl ? -1 : 1,
        ArrowLeft: rtl ? 1 : -1,
        ArrowUp: 1,
        ArrowDown: -1,
        PageUp: 10,
        PageDown: -10,
      };
      let next: number | undefined;
      if (event.key === "Home") next = 1;
      else if (event.key === "End") next = 100;
      else if (event.key in step) next = now + step[event.key]!;
      if (next === undefined) return;
      event.preventDefault();
      this.held = Math.min(100, Math.max(1, next));
    };
    private keyUp = (event: KeyboardEvent) => {
      if (this.held !== undefined && this.pointer === undefined) {
        event.preventDefault();
        this.send(this.held);
      }
    };

    override render() {
      const value = this.held ?? brightnessOf(this.state);
      return html`<div
        class="slider"
        role="slider"
        aria-label="Brightness"
        aria-valuemin="1"
        aria-valuemax="100"
        aria-valuenow=${value || 1}
        aria-valuetext=${`${value}%`}
        aria-disabled=${this.disabled ? "true" : "false"}
        tabindex=${this.disabled ? -1 : 0}
        style=${`--value:${value / 100}`}
        @pointerdown=${this.down}
        @pointermove=${this.move}
        @pointerup=${this.up}
        @pointercancel=${this.cancel}
        @lostpointercapture=${this.cancel}
        @keydown=${this.key}
        @keyup=${this.keyUp}
      >
        <div class="background"></div>
        <div class="bar ${value ? "" : "off"}"></div>
      </div>`;
    }
  }

  // --- the area controls (hui-area-controls-card-feature, ha-control-button) ---------------------

  class AreaControls extends LitElement {
    static override properties = { hass: { attribute: false }, area: {} };
    declare hass: Hass | undefined;
    declare area: string;

    static override styles = css`
      :host {
        display: flex;
      }
      /* As Home Assistant's own: a card may turn presses off around its features. */
      .group {
        pointer-events: auto;
        display: flex;
        width: 100%;
        height: var(--feature-height, 42px);
        gap: var(--feature-button-spacing, 12px);
      }
      button {
        --active-color: var(--state-active-color);
        --background: var(--disabled-color);
        --icon: var(--primary-text-color);
        position: relative;
        display: flex;
        flex: 1 1 0;
        align-items: center;
        justify-content: center;
        min-width: 0;
        height: 100%;
        margin: 0;
        padding: 0;
        overflow: hidden;
        border: none;
        border-radius: var(--feature-border-radius, 12px);
        background: none;
        color: var(--icon);
        font: inherit;
        cursor: pointer;
        outline: none;
        -webkit-tap-highlight-color: transparent;
        transition:
          box-shadow 0.18s ease-in-out,
          color 0.18s ease-in-out;
        --mdc-icon-size: 20px;
      }
      button::before {
        content: "";
        position: absolute;
        inset: 0;
        background: var(--background);
        opacity: 0.2;
        transition: background-color 0.18s ease-in-out;
      }
      button.active {
        --background: var(--active-color);
        --icon: var(--active-color);
      }
      button:focus-visible {
        box-shadow: 0 0 0 2px var(--state-active-color);
      }
      ha-svg-icon {
        position: relative;
        opacity: 0.95;
      }
      @media (prefers-reduced-motion: reduce) {
        button,
        button::before {
          transition: none;
        }
      }
    `;

    private controls(): Control[] {
      const ids = ha.areas?.[this.area]?.entities ?? [];
      const states = ids
        .map((id) => this.hass?.states[id])
        .filter((entity): entity is HassEntity => entity !== undefined);
      return areaControls(states);
    }

    private press(shown: Control): void {
      const call = controlCall(shown);
      void this.hass?.callService(call.domain, call.service, call.data);
    }

    override render() {
      const shown = this.controls();
      if (!shown.length) return nothing;
      return html`<div class="group">
        ${shown.map((one) => {
          const label = ha.controlLabels?.[`${one.control}|${one.active ? "off" : "on"}`] ?? "";
          const icon = ha.controls?.[`${one.control}|${one.state}`];
          const domain = one.control.split("-")[0];
          const active = `var(--state-${domain}-active-color, var(--state-active-color))`;
          return html`<button
            type="button"
            class=${one.active ? "active" : ""}
            style=${`--active-color:${active}`}
            aria-label=${label}
            title=${label}
            @click=${(event: Event) => {
              event.stopPropagation();
              this.press(one);
            }}
          >
            <ha-svg-icon .path=${icon === undefined ? undefined : ha.paths[icon]}></ha-svg-icon>
          </button>`;
        })}
      </div>`;
    }
  }

  // --- the features' container (hui-card-features) ----------------------------------------------

  class CardFeatures extends LitElement {
    static override properties = {
      hass: { attribute: false },
      context: { attribute: false },
      features: { attribute: false },
      position: {},
      columns: { type: Number },
      color: {},
    };
    declare hass: Hass | undefined;
    declare context: { entity_id?: string; area_id?: string } | undefined;
    declare features: { type?: string }[] | undefined;
    declare position: string | undefined;
    declare columns: number | undefined;
    declare color: string | undefined;

    static override styles = css`
      :host {
        --feature-height: 42px;
        --feature-border-radius: var(
          --ha-card-features-border-radius,
          var(--ha-border-radius-lg, 12px)
        );
        --feature-button-spacing: 12px;
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--ha-card-feature-gap, 12px);
        width: 100%;
        box-sizing: border-box;
      }
    `;

    override render() {
      return (this.features ?? []).map((feature) => {
        if (feature.type === "light-brightness" && this.context?.entity_id)
          return html`<tgs-clone-brightness
            .hass=${this.hass}
            entity=${this.context.entity_id}
          ></tgs-clone-brightness>`;
        if (feature.type === "area-controls" && this.context?.area_id)
          return html`<tgs-clone-area-controls
            .hass=${this.hass}
            area=${this.context.area_id}
          ></tgs-clone-area-controls>`;
        return nothing;
      });
    }
  }

  // --- the tile card (hui-tile-card) ------------------------------------------------------------

  class TileCard extends LitElement {
    static override properties = { hass: { attribute: false }, config: { attribute: false } };
    declare hass: Hass | undefined;
    declare config: {
      entity: string;
      name?: string;
      icon?: string;
      features?: { type?: string }[];
    };

    static override styles = css`
      :host {
        display: block;
        height: 100%;
      }
      ha-card {
        height: 100%;
      }
      .container {
        display: flex;
        flex-direction: column;
        height: 100%;
        margin: calc(-1 * var(--ha-card-border-width, 1px));
      }
      .content {
        position: relative;
        display: flex;
        flex: 1 1 0;
        align-items: center;
        gap: 10px;
        min-width: 0;
        min-height: var(--row-height, 56px);
        padding: 0 10px;
        box-sizing: border-box;
        border-radius: var(--ha-card-border-radius, 12px);
        cursor: pointer;
        outline: none;
        -webkit-tap-highlight-color: transparent;
      }
      .content:focus-visible {
        box-shadow: inset 0 0 0 2px var(--tile-color);
      }
      .icon {
        position: relative;
        margin: -6px;
        padding: 6px;
        cursor: pointer;
        outline: none;
        user-select: none;
        transition: transform 0.18s ease-in-out;
      }
      .icon:active {
        transform: scale(1.2);
      }
      .circle {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        overflow: hidden;
        border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
        color: var(--tile-color);
        --mdc-icon-size: 24px;
        transition: box-shadow 0.18s ease-in-out;
      }
      .icon:focus-visible .circle {
        box-shadow: 0 0 0 2px var(--tile-color);
      }
      .circle::before {
        content: "";
        position: absolute;
        inset: 0;
        background: var(--tile-color);
        opacity: 0.2;
      }
      .circle ha-svg-icon {
        position: relative;
      }
      .badge {
        position: absolute;
        top: 3px;
        inset-inline-end: 3px;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: var(--orange-color);
        color: var(--white-color, #fff);
        --mdc-icon-size: 12px;
      }
      .info {
        display: flex;
        flex-direction: column;
        justify-content: center;
        min-width: 0;
        width: 100%;
      }
      .primary,
      .secondary {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        color: var(--primary-text-color);
      }
      .primary {
        font-size: var(--ha-font-size-m, 14px);
        font-weight: var(--ha-font-weight-medium, 500);
        line-height: var(--ha-line-height-normal, 1.6);
        letter-spacing: 0.1px;
      }
      .secondary {
        font-size: var(--ha-font-size-s, 12px);
        line-height: var(--ha-line-height-condensed, 1.2);
        letter-spacing: 0.4px;
      }
      hui-card-features {
        --feature-color: var(--tile-color);
        padding: 0 12px 12px;
      }
      @media (prefers-reduced-motion: reduce) {
        .icon,
        .circle {
          transition: none;
        }
      }
    `;

    protected override willUpdate(changed: PropertyValues): void {
      if (changed.has("hass") || changed.has("config"))
        this.style.setProperty("--tile-color", tileColor(this.state));
    }

    private get state(): HassEntity | undefined {
      return this.hass?.states[this.config.entity];
    }

    private open = () => moreInfo(this, this.config.entity);
    private toggle = (event: Event) => {
      event.stopPropagation();
      // As Home Assistant toggles an entity: off (closed) when on (open), otherwise on.
      const domain = this.config.entity.split(".")[0]!;
      const cover = domain === "cover";
      const on = cover ? this.state?.state !== "closed" : this.state?.state === "on";
      const service = cover ? (on ? "close_cover" : "open_cover") : on ? "turn_off" : "turn_on";
      void this.hass?.callService(domain, service, {
        entity_id: this.config.entity,
      });
    };

    override render() {
      const { config, hass } = this;
      const state = this.state;
      const name = config.name ?? String(state?.attributes.friendly_name ?? config.entity);
      const off = !state || ["unavailable", "unknown"].includes(state.state);
      const line = state && hass ? tileState(state, hass.formatEntityState(state)) : "";
      const icon = config.icon
        ? namedIconPath(ha, config.icon)
        : state
          ? stateIconPath(ha, state)
          : undefined;
      const features = config.features ?? [];
      return html`<ha-card>
        <div class="container">
          <div
            class="content"
            role="button"
            tabindex="0"
            aria-label=${name}
            @click=${this.open}
            @keydown=${(event: KeyboardEvent) => {
              if (!pressed(event)) return;
              event.preventDefault();
              this.open();
            }}
          >
            <div
              class="icon"
              role="button"
              tabindex=${off ? -1 : 0}
              aria-label=${`${name}: toggle`}
              @click=${off ? this.open : this.toggle}
              @keydown=${(event: KeyboardEvent) => {
                if (!pressed(event) || off) return;
                event.preventDefault();
                this.toggle(event);
              }}
            >
              <div class="circle"><ha-svg-icon .path=${icon}></ha-svg-icon></div>
              ${
                state?.state === "unavailable"
                  ? html`<div class="badge" aria-hidden="true">
                      <ha-svg-icon
                        .path=${namedIconPath(ha, "mdi:exclamation-thick")}
                      ></ha-svg-icon>
                    </div>`
                  : nothing
              }
            </div>
            <div class="info">
              <span class="primary">${name}</span>
              <span class="secondary">${line}</span>
            </div>
          </div>
          ${
            features.length
              ? html`<hui-card-features
                  .hass=${hass}
                  .context=${{ entity_id: config.entity }}
                  .features=${features}
                  position="bottom"
                  columns="1"
                ></hui-card-features>`
              : nothing
          }
        </div>
      </ha-card>`;
    }
  }

  for (const [tag, element] of [
    ["tgs-clone-brightness", Brightness],
    ["tgs-clone-area-controls", AreaControls],
    ["hui-card-features", CardFeatures],
    ["hui-tile-card", TileCard],
  ] as const)
    if (!customElements.get(tag)) customElements.define(tag, element);

  // --- the graph (hui-graph-header-footer, hui-graph-base) --------------------------------------

  /** A day's made-up line round the entity's value: there is no history on the page. */
  const LINE = [62, 70, 78, 80, 74, 60, 44, 30, 22, 20, 28, 40, 50];
  class Graph extends LitElement {
    static override properties = { hass: { attribute: false }, entity: {} };
    declare hass: Hass | undefined;
    declare entity: string;

    static override styles = css`
      :host {
        display: block;
        cursor: pointer;
      }
      svg {
        display: block;
        width: 100%;
      }
      .fill {
        fill: var(--accent-color);
        opacity: 0.1;
      }
      .line {
        fill: none;
        stroke: var(--accent-color);
        stroke-width: 5;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    `;

    override connectedCallback(): void {
      super.connectedCallback();
      this.addEventListener("click", this.open);
    }

    private readonly open = (): void => void moreInfo(this, this.entity);

    override render() {
      const step = 500 / (LINE.length - 1);
      const half = step / 2;
      // Smooth: through the middle of each pair of points, each point bending the line.
      const line = LINE.slice(1).reduce(
        (path, y, index) =>
          `${path} S ${(index + 1) * step - half},${y} ${(index + 1) * step},${y}`,
        `M 0,${LINE[0]}`,
      );
      return html`<svg viewBox="0 0 500 100" aria-hidden="true">
        <path class="fill" d=${`${line} L 500,100 L 0,100 z`}></path>
        <path class="line" d=${line}></path>
      </svg>`;
    }
  }
  if (!customElements.get("hui-graph-header-footer"))
    customElements.define("hui-graph-header-footer", Graph);

  // Home Assistant's card helpers, as far as the clones go: a tile and a graph, and nothing else, so that a
  // picture falls back to its own image (picture.ts).
  window.loadCardHelpers ??= () =>
    Promise.resolve({
      createCardElement: (config: Record<string, unknown>) => {
        if (!clonedCard(config)) return undefined as unknown as HTMLElement;
        const tile = document.createElement("hui-tile-card") as TileCard;
        tile.config = config as TileCard["config"];
        return tile;
      },
      createHeaderFooterElement: (config: Record<string, unknown>) =>
        Object.assign(document.createElement("hui-graph-header-footer") as Graph, {
          entity: String(config.entity),
        }),
    });
}
