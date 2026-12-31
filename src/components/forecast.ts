// The coming days or hours of a weather entity, side by side. Home Assistant keeps forecasts out of
// the entity's state: it sends them to whoever subscribes (`weather/subscribe_forecast`).
import { define } from "../define";
import { css, html, nothing, type PropertyValues } from "lit";
import { doesSomething, withDefaults } from "../ha/actions";
import { describeActions } from "../ha/action-words";
import { Gestures } from "../ha/gestures";
import { stateColor, type HassConnection } from "../ha/types";
import type { ForecastConfig } from "../schema/components";
import { Part, shared } from "./base";
import {
  forecastType,
  ownForecast,
  slots,
  type ForecastItem,
  type ForecastType,
} from "./forecast-model";
import { entityName } from "./text";

/** As many as Home Assistant's weather card shows. */
const SLOTS = 5;

export class TangramForecast extends Part<Omit<ForecastConfig, "type">> {
  static override properties = { ...Part.properties, items: { state: true } };
  /** What Home Assistant sent; undefined until it has. */
  declare items: ForecastItem[] | undefined;
  private readonly gestures = new Gestures(this, () => this.now);
  /** What is subscribed to now. */
  private key = "";
  private source: HassConnection | undefined;
  private stop: (() => void) | undefined;

  static override styles = [
    shared,
    css`
      :host {
        display: block;
      }
      .slots {
        display: flex;
        box-sizing: border-box;
        width: 100%;
        padding: 0;
        overflow-x: auto;
        scrollbar-width: none;
        border-radius: 8px;
        font-size: 14px;
        line-height: 18px;
        text-align: center;
      }
      /* Held while the forecast is on its way, so that what is below moves little or not at all. */
      .waiting {
        min-height: 82px;
      }
      .slots[role="button"] {
        cursor: pointer;
        touch-action: manipulation;
        -webkit-tap-highlight-color: transparent;
      }
      .slot {
        /* Five days fit a card half as wide as a section. */
        flex: 1 0 32px;
        min-width: 0;
      }
      .hourly .slot {
        flex-basis: 40px;
      }
      .when,
      .part {
        overflow: hidden;
        font-size: 12px;
        line-height: 16px;
        white-space: nowrap;
        color: var(--tangram-subtitle-color, var(--secondary-text-color));
      }
      ha-icon {
        display: flex;
        justify-content: center;
        margin: 3px 0;
        --mdc-icon-size: 24px;
      }
      .low {
        color: var(--tangram-subtitle-color, var(--secondary-text-color));
      }
    `,
  ];

  private get type(): ForecastType | undefined {
    const stateObj = this.hass.states[this.now.entity];
    return ownForecast(stateObj)
      ? (this.now.forecast_type ?? "daily")
      : forecastType(stateObj, this.now.forecast_type);
  }

  /** Hidden when the entity has no such forecast, as a sub-button whose menu has nothing. */
  protected override offers(): boolean {
    const stateObj = this.hass.states[this.now.entity];
    // Unavailable keeps its place, empty, so the card does not change size.
    if (stateObj?.state === "unavailable") return this.type !== undefined;
    return (ownForecast(stateObj) ?? this.items)?.length !== 0 && this.type !== undefined;
  }

  protected override willUpdate(changed: PropertyValues): void {
    // Before the part decides whether it shows.
    super.willUpdate(changed);
    if (this.hass && this.now) this.follow();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.leave();
  }

  private leave(): void {
    this.stop?.();
    this.stop = undefined;
    this.key = "";
  }

  private follow(): void {
    const { entity } = this.now;
    const { connection } = this.hass;
    const type = ownForecast(this.hass.states[entity]) ? undefined : this.type;
    // One that comes back is asked again: what was refused or stopped while it was away starts then.
    const away = !this.hass.states[entity] || this.hass.states[entity]?.state === "unavailable";
    const key = type && this.isConnected ? `${entity}|${type}|${away}` : "";
    if (key === this.key && (!key || connection === this.source)) return;
    this.leave();
    this.items = undefined;
    if (!key) return;
    this.key = key;
    this.source = connection;
    let over = false;
    let end: (() => Promise<void> | void) | undefined;
    const unsubscribe = () => void Promise.resolve(end?.()).catch(() => undefined);
    this.stop = () => {
      over = true;
      unsubscribe();
    };
    connection
      .subscribeMessage<{ forecast: ForecastItem[] | null }>(
        ({ forecast }) => {
          if (!over) this.items = forecast ?? [];
        },
        { type: "weather/subscribe_forecast", forecast_type: type, entity_id: entity },
      )
      .then(
        (done) => {
          end = done;
          if (over) unsubscribe();
        },
        () => {
          // Not an entity Home Assistant has, such as one made up in the Studio, or not one yet.
          if (over) return;
          this.items = [];
          const again = () => {
            this.key = "";
            this.requestUpdate();
          };
          connection.addEventListener?.("ready", again);
          end = () => connection.removeEventListener?.("ready", again);
        },
      );
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { hass, now } = this;
    const stateObj = hass.states[now.entity];
    const { type } = this;
    if (!stateObj || !type) return nothing;
    // Home Assistant may still hold a forecast; an unavailable entity shows none of it.
    const items =
      stateObj.state === "unavailable" ? [] : (ownForecast(stateObj) ?? this.items ?? []);
    const shown = slots(hass, stateObj, type, items, now.forecast_slots ?? SLOTS);
    const actions = withDefaults(now);
    const usable = [actions.tap_action, actions.hold_action, actions.double_tap_action].some(
      doesSomething,
    );
    const name = entityName(hass, now.entity);
    const said = shown
      .map(({ when, part, words, high, low }) =>
        [[when, part].filter(Boolean).join(" "), words, high, low].filter(Boolean).join(", "),
      )
      .join("; ");
    return html`<div
        class="slots ${type} ${shown.length ? "" : "waiting"}"
        role=${usable ? "button" : "img"}
        tabindex=${usable ? "0" : nothing}
        aria-label="${name}: ${said}"
        aria-describedby="actions"
        @pointerdown=${this.gestures.down}
        @pointermove=${this.gestures.move}
        @pointerup=${this.gestures.up}
        @pointercancel=${this.gestures.cancel}
        @pointerleave=${this.gestures.cancel}
        @keydown=${this.gestures.key}
        @click=${this.gestures.click}
        @contextmenu=${(event: Event) => event.preventDefault()}
      >
        ${shown.map(
          (slot) =>
            html`<div class="slot" title=${slot.words}>
              <div class="when">${slot.when}</div>
              ${slot.part ? html`<div class="part">${slot.part}</div>` : nothing}
              <ha-icon
                .icon=${slot.icon}
                style="color: ${stateColor({ ...stateObj, state: slot.condition, attributes: {} }, "own")}"
              ></ha-icon>
              <div>${slot.high ?? "–"}</div>
              ${slot.low ? html`<div class="low">${slot.low}</div>` : nothing}
            </div>`,
        )}
      </div>
      <span id="actions" hidden>${describeActions(now, this.hass)}</span>`;
  }
}
define("tgs-forecast", TangramForecast);
