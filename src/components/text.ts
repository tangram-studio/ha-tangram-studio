import { css, html, nothing } from "lit";
import { availability, type Hass } from "../ha/types";
import type { TextItem, TextLine } from "../schema/components";
import { Part, shared } from "./base";
import { TemplateSubscriptions } from "./templates";

export interface TextLineConfig {
  entity?: string | undefined;
  name?: string | undefined;
  line: TextLine;
}

const items = (line: TextLine): TextItem[] => (Array.isArray(line) ? line : [line]);

export function entityName(hass: Hass, entity?: string, name?: string): string {
  const friendly = entity ? hass.states[entity]?.attributes.friendly_name : undefined;
  return name ?? (typeof friendly === "string" ? friendly : (entity ?? ""));
}

function relativeTime(hass: Hass, iso: string): string {
  const seconds = (Date.parse(iso) - Date.now()) / 1000;
  const format = new Intl.RelativeTimeFormat(hass.locale?.language, { numeric: "auto" });
  for (const [unit, size] of [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ] as const) {
    if (Math.abs(seconds) >= size) return format.format(Math.trunc(seconds / size), unit);
  }
  return format.format(Math.trunc(Math.min(0, seconds)), "second");
}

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
        white-space: nowrap;
        color: inherit;
      }
    `,
  ];

  private readonly templates = new TemplateSubscriptions(this);

  override render() {
    if (!this.hass || !this.config) return nothing;
    const text = items(this.config.line)
      .map((item) => this.text(item))
      .filter(Boolean)
      .join(" · ");
    return html`<span title=${text}>${text}</span>`;
  }

  override updated(): void {
    if (!this.hass || !this.config) return;
    const templates = items(this.config.line).flatMap((item) =>
      typeof item === "object" && "template" in item ? [item.template] : [],
    );
    this.templates.sync(this.hass, templates, this.config.entity);
  }

  private text(item: TextItem): string {
    const { hass } = this;
    const { entity, name } = this.config;
    if (item === "name") return entityName(hass, entity, name);
    if (typeof item === "object" && "text" in item) return item.text;
    if (typeof item === "object" && "template" in item) return this.templates.value(item.template);

    const stateObj = entity ? hass.states[entity] : undefined;
    if (!stateObj) return availability(hass, entity) === "missing" ? "Entity not found" : "";
    if (item === "state") return hass.formatEntityState(stateObj);
    if (item === "last_changed") return relativeTime(hass, stateObj.last_changed);
    if (item === "last_updated") return relativeTime(hass, stateObj.last_updated);
    return stateObj.attributes[item.attribute] == null
      ? ""
      : hass.formatEntityAttributeValue(stateObj, item.attribute);
  }
}
customElements.define("tgs-line", TangramLine);
