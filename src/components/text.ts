import { said } from "../ha/said";
import { define } from "../define";
import { css, html, nothing } from "lit";
import { isMap, mapValue } from "../ha/maps";
import { areaTemperature, combined, howManyFit } from "../ha/entity-filter";
import { availability, isStateless, type Hass, type HassEntity } from "../ha/types";
import type { TextItem, TextLine } from "../schema/components";
import { registry } from "../tangram/registry-client";
import { Part, shared } from "./base";
import { move, rolling, rolls } from "./motion";
import { TemplateSubscriptions } from "./templates";
import { asDate, changesIn, formatTime, type TimeFormat } from "./time";

export interface TextLineConfig {
  entity?: string | undefined;
  name?: string | undefined;
  line: TextLine;
  /** Slide a line that does not fit back and forth, unless the user prefers less motion. */
  scroll?: boolean | undefined;
}

const items = (line: TextLine): TextItem[] => (Array.isArray(line) ? line : [line]);

/** Whether an item shows something of the component's own entity's state. */
const readsOwnState = (item: TextItem): boolean =>
  item === "state" ||
  (typeof item === "object" &&
    (("attribute" in item && !("combine" in item) && item.entity === undefined) ||
      ("state" in item && item.state === true) ||
      ("map" in item && item.entity === undefined)));

export function entityName(hass: Hass, entity?: string, name?: string): string {
  const friendly = entity ? hass.states[entity]?.attributes.friendly_name : undefined;
  return name ?? (typeof friendly === "string" ? friendly : (entity ?? ""));
}

/** The name of the device an entity belongs to; the entity's own where it has none. */
export function deviceName(hass: Hass, entity: string): string {
  const id = hass.entities?.[entity]?.device_id;
  const device = id ? hass.devices?.[id] : undefined;
  return device?.name_by_user || device?.name || entityName(hass, entity);
}

/** Entities still get their first state for so long after Home Assistant has started. */
const SETTLES_MS = 60_000;

/**
 * Whether the time an entity has had its state is no more than the time since Home Assistant started,
 * when every state counts as new: how long it has really been so is not known.
 */
function sinceStart(hass: Hass, entity: HassEntity, when: string): boolean {
  const started = Date.parse(registry.current?.started ?? "");
  return Date.parse(when) < started + SETTLES_MS && !hass.madeUp?.(entity.entity_id);
}

/** An entity's state in words, for a part that shows it by its colour alone; none if it has none. */
export function stateWords(hass: Hass, entity?: string): string {
  const stateObj = entity ? hass.states[entity] : undefined;
  if (!stateObj) return entity ? notFound(hass) : "";
  if (isStateless(stateObj) && stateObj.state !== "unavailable") return "";
  return hass.formatEntityState?.(stateObj) ?? stateObj.state;
}

/** A disabled part, for screen readers: what it is and how it stands, though nothing presses it. */
export const spokenDisabled = (hass: Hass, entity?: string, name?: string) =>
  html`<div class="spoken" role="button" aria-disabled="true">
    ${[entityName(hass, entity, name), stateWords(hass, entity)].filter(Boolean).join(", ")}
  </div>`;

/** Whether the first letter of a text is of a script written left to right. */
export const startsLeftToRight = (text: string): boolean => {
  const [letter] = /\p{L}/u.exec(text) ?? [];
  return letter !== undefined && !/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(letter);
};

/** What is said of more than one: `{count}` is their number, which comes first where it is not in it. */
export const withCount = (text: string, number: string): string =>
  text.includes("{count}") ? text.replaceAll("{count}", number) : `${number} ${text}`.trim();

const OFFLINE = new Set(["unavailable", "unknown"]);
const notFound = (hass: Hass) => said(hass, "Entity not found", "ui.card.common.entity_not_found");

/** One line of text made of names, states, attributes, times and templates. */
export class TangramLine extends Part<TextLineConfig> {
  static override styles = [
    shared,
    css`
      :host {
        display: block;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: var(--tgs-wrap, nowrap);
        color: inherit;
      }
      :host([dir]) {
        text-align: -webkit-match-parent;
        text-align: match-parent;
      }
      .track {
        display: inline-block;
      }
      :host([scrolling]) {
        text-overflow: clip;
      }
      :host([scrolling]) .track {
        animation: tgs-scroll var(--tgs-scroll-time) ease-in-out infinite;
      }
      @keyframes tgs-scroll {
        0%,
        15% {
          transform: translateX(0);
        }
        50%,
        65% {
          transform: translateX(var(--tgs-shift));
        }
        100% {
          transform: translateX(0);
        }
      }
    `,
  ];

  private resizes?: ResizeObserver;
  /** In how many ms a time in the line will read differently. */
  private changes: number | undefined;
  private clock: ReturnType<typeof setTimeout> | undefined;

  override connectedCallback(): void {
    super.connectedCallback();
    // Its times stood still while it was away.
    if (this.changes !== undefined) this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.clock);
    this.clock = undefined;
    this.resizes?.disconnect();
    this.resizes = undefined;
  }

  /** How far a scrolling line must move to show its end; it starts when that is more than 0. */
  private measure(): void {
    const track = this.renderRoot.querySelector<HTMLElement>(".track");
    const over = track ? Math.ceil(track.scrollWidth - this.clientWidth) : 0;
    this.toggleAttribute("scrolling", over > 1);
    if (over <= 1) return;
    // Right to left, the text runs out on the left, so it moves the other way.
    const rtl = getComputedStyle(this).direction === "rtl";
    this.style.setProperty("--tgs-shift", `${rtl ? over : -over}px`);
    // About 40 pixels a second while it moves, with a pause at each end.
    this.style.setProperty("--tgs-scroll-time", `${Math.max(4, over / 15).toFixed(1)}s`);
  }

  private readonly templates = new TemplateSubscriptions(this);

  override render() {
    if (!this.hass || !this.now) return nothing;
    const line = items(this.now.line);
    this.changes = undefined;
    // A missing entity is said once, however many items read from it.
    let parts = line
      .map((item) => ({
        text: this.text(item),
        italic: typeof item === "object" && "italic" in item && item.italic === true,
      }))
      .filter(
        ({ text }, at, all) =>
          text &&
          (text !== notFound(this.hass) || all.findIndex((part) => part.text === text) === at),
      );
    // An entity without a value says so, rather than leaving a line that reads from it empty.
    const own = this.now.entity ? this.hass.states[this.now.entity] : undefined;
    if (!parts.length && own && OFFLINE.has(own.state) && line.some(readsOwnState))
      parts = [{ text: this.hass.formatEntityState(own), italic: false }];
    const text = parts.map((part) => part.text).join(" · ");
    // Each item keeps its own direction, so "21.5 °C" reads the same in a right-to-left language.
    const content = parts.map(
      (part, at) =>
        html`${at ? " · " : ""}${part.italic ? html`<i><bdi>${part.text}</bdi></i>` : html`<bdi>${part.text}</bdi>`}`,
    );
    const scroll =
      this.now.scroll === true && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    return scroll
      ? html`<span class="track" title=${text}>${content}</span>`
      : html`<span title=${text}>${content}</span>`;
  }

  /**
   * In a right-to-left page, a line of one text in another direction is cut at its own end, not at
   * its beginning. It stays aligned as the lines around it.
   */
  private direct(): void {
    const text =
      this.renderRoot.querySelectorAll("bdi").length === 1 ? this.renderRoot.textContent : "";
    const around = this.parentElement ?? (this.getRootNode() as ShadowRoot).host;
    const other = startsLeftToRight(text ?? "") && around?.matches(":dir(rtl)") === true;
    if (other) this.dir = "ltr";
    else if (this.dir) this.removeAttribute("dir");
  }

  /** What it said, to roll in what it says now. */
  private said: string | undefined;

  private roll(): void {
    const said = this.renderRoot.textContent?.trim() ?? "";
    const before = this.said;
    this.said = said;
    if (!before || !said || before === said || !rolls(this)) return;
    const text = this.renderRoot.querySelector<HTMLElement>("span");
    if (!text) return;
    // Only what is on a line of its own can be moved, and only for so long is it one.
    text.style.display = "inline-block";
    const motion = move(text, rolling(before, said, this.hass.locale));
    const end = () => (text.style.display = "");
    if (motion) motion.onfinish = motion.oncancel = end;
    else end();
  }

  override updated(): void {
    this.direct();
    this.roll();
    this.tick();
    if (this.now?.scroll === true) {
      this.resizes ??= new ResizeObserver(() => this.measure());
      this.resizes.observe(this);
      this.measure();
    } else if (this.hasAttribute("scrolling")) {
      this.removeAttribute("scrolling");
    }
    if (!this.hass || !this.now) return;
    const templates = items(this.now.line).flatMap((item) =>
      typeof item === "object" && "template" in item ? [item.template] : [],
    );
    this.templates.sync(this.hass, templates, this.now.entity);
  }

  private text(item: TextItem): string {
    const { hass } = this;
    const { entity, name } = this.now;
    if (item === "name") return entityName(hass, entity, name);
    if (typeof item === "object") {
      if ("text" in item) return item.text;
      if ("template" in item) return this.templates.value(item.template);
      const text = this.objectText(item);
      // Their own words, for one and for none, stand alone.
      if ("count" in item || "combine" in item) return text;
      return text && text !== notFound(hass)
        ? `${item.prefix ?? ""}${text}${item.suffix ?? ""}`
        : text;
    }
    const stateObj = entity ? hass.states[entity] : undefined;
    if (!stateObj) return availability(hass, entity) === "missing" ? notFound(hass) : "";
    if (item === "state") return hass.formatEntityState(stateObj);
    if (item === "device") return deviceName(hass, stateObj.entity_id);
    if (sinceStart(hass, stateObj, stateObj[item])) return "";
    return this.moment(new Date(stateObj[item]), "relative");
  }

  /** A moment as text, noting when that text will next be another. */
  private moment(when: Date, format: TimeFormat): string {
    const wait = changesIn(when, format);
    if (wait !== undefined) this.changes = Math.min(wait, this.changes ?? wait);
    return formatTime(this.hass, when, format);
  }

  /** Draws the line again when a time in it reads differently, though no entity has changed. */
  private tick(): void {
    clearTimeout(this.clock);
    this.clock = undefined;
    if (this.changes === undefined || !this.isConnected) return;
    this.clock = setTimeout(() => this.requestUpdate(), this.changes + 20);
  }

  private objectText(
    item: Exclude<TextItem, string | { text: string } | { template: string }>,
  ): string {
    const { hass } = this;
    const own = this.now.entity;
    if (isMap(item)) {
      const value = mapValue(hass, item, own);
      return value === undefined || value === null ? "" : String(value);
    }
    if ("count" in item) {
      const count = howManyFit(hass, item.count);
      if (count === 0 && item.none !== undefined) return item.none;
      if (count === 1 && item.one !== undefined) return item.one;
      const number = new Intl.NumberFormat(hass.locale?.language).format(count);
      if (item.many !== undefined) return withCount(item.many, number);
      return `${item.prefix ?? ""}${number}${item.suffix ?? ""}`;
    }
    if ("combine" in item) {
      const value = combined(hass, item.combine, item.to, item.attribute);
      if (value === undefined) return item.none ?? "";
      return `${item.prefix ?? ""}${value}${item.suffix ?? ""}`;
    }
    if ("area" in item) return hass.areas?.[item.area]?.name ?? item.area;
    if ("floor" in item) return hass.floors?.[item.floor]?.name ?? item.floor;
    if ("temperature" in item) return areaTemperature(hass, item.temperature) ?? "";
    const id = (target: string | true | undefined) =>
      target === true || target === undefined ? own : target;
    const pick = (target: string | true | undefined): HassEntity | undefined => {
      const at = id(target);
      return at ? hass.states[at] : undefined;
    };
    const missing = (target: string | true | undefined) =>
      availability(hass, id(target)) === "missing" ? notFound(hass) : "";
    const time = (value: unknown, format: TimeFormat | undefined, fallback: () => string) => {
      if (!format) return fallback();
      const date = asDate(value);
      return date ? this.moment(date, format) : fallback();
    };
    if ("name" in item) {
      const at = id(item.name);
      return at && !hass.states[at] ? missing(item.name) : entityName(hass, at);
    }
    if ("device" in item) {
      const at = id(item.device);
      return at && hass.states[at] ? deviceName(hass, at) : missing(item.device);
    }
    if ("attribute" in item) {
      const stateObj = pick(item.entity);
      if (!stateObj) return missing(item.entity);
      const value = stateObj.attributes[item.attribute];
      if (value == null) return "";
      return time(value, item.format, () =>
        hass.formatEntityAttributeValue(stateObj, item.attribute),
      );
    }
    if ("state" in item) {
      const stateObj = pick(item.state);
      if (!stateObj) return missing(item.state);
      if (OFFLINE.has(stateObj.state)) return hass.formatEntityState(stateObj);
      return time(stateObj.state, item.format, () => hass.formatEntityState(stateObj));
    }
    const key = "last_changed" in item ? "last_changed" : "last_updated";
    const target = "last_changed" in item ? item.last_changed : item.last_updated;
    const stateObj = pick(target);
    if (!stateObj) return missing(target);
    if (sinceStart(hass, stateObj, stateObj[key])) return "";
    return this.moment(new Date(stateObj[key]), item.format ?? "relative");
  }
}
define("tgs-line", TangramLine);
