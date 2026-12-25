import { choiceControl, optionRow } from "./rows";
import { html, nothing } from "lit";
import { entitiesThatFit } from "../ha/entity-filter";
import { domainOf } from "../ha/types";
import { isNode, isTemplate, type Node } from "../schema/check";
import { rowsFromSchema } from "../schema/components";
import { takesEntity } from "../schema/found";
import { NOTHING } from "../components/made";
import { hasReference, isGiven, starter, type Path } from "../studio/draft";
import { choose, iconButton, panel, toggle } from "../studio/ui";
import { FormElement } from "./form-element";
import { choice, labelFor, type Field } from "./forms";
import "./part-editor";
import { CHILDREN, nounOf } from "./parts-model";
import {
  WORDS,
  asked,
  attributesOf,
  fewest,
  offered,
  put,
  several,
  sourceOf,
  withSource,
  type Maker,
} from "./rows-from-model";

type Change = CustomEvent<{ value: unknown }>;

const NUMBER = { number: { mode: "box", step: "any" } };
const CARDS = CHILDREN.group![0]!.accepts;
const COUNT = { number: { mode: "box", min: 1 } };
const anyOf = (options: { value: string; label: string }[]) => ({
  select: { multiple: true, custom_value: true, mode: "dropdown", options },
});
const plain = (values: string[]) => values.map((value) => ({ value, label: value }));

/**
 * A list's `rows_from`: the entities that fit a filter, or the items of an attribute. Badges' and
 * groups' `badges_from` and `cards_from`: the entities that fit.
 */
class RowsFromEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    maker: { attribute: false },
    naming: { state: true },
  };
  declare maker: Maker;
  /** The attribute about to be added to the filter. */
  declare naming: string;

  constructor() {
    super();
    this.maker = "rows_from";
    this.naming = "";
  }

  protected override reset(): void {
    this.naming = "";
  }

  override render() {
    const { value } = this;
    const source = sourceOf(value);
    const from = isNode(value) ? value : {};
    const choices = [
      { value: "filter", label: "Entities that fit" },
      ...(this.maker === "rows_from" ? [{ value: "attribute", label: "An attribute's list" }] : []),
    ];
    const title = `More ${WORDS[this.maker].many} from`;
    const { links } = this;
    const filter = isNode(value) ? value.filter : undefined;
    // An attribute's range that a parameter gives whole.
    const odd =
      value !== undefined &&
      (source === undefined ||
        (source === "filter" &&
          !isGiven(filter) &&
          (!isNode(filter) || (filter.attributes !== undefined && !isNode(filter.attributes)))));
    if (odd) return this.yaml(value, (next) => this.emit(next));
    return html`${optionRow({
      name: title,
      control: choiceControl(
        title,
        choices,
        source,
        (kind) => {
          if (kind !== source) this.emit(withSource(value, kind as typeof source));
        },
        { words: "None" },
      ),
    })}
    ${
      source === "filter"
        ? links && isGiven(filter)
          ? html`<div class="option">
              ${links.bound(filter, "Filter")}
              ${links.link([...this.path, "filter"], { type: "string" }, filter)}
            </div>`
          : this.filter(from, filter as Node)
        : source === "attribute"
          ? this.attribute(from)
          : nothing
    }
    ${source ? this.rows(from, source) : nothing}`;
  }

  /** A field that a parameter can set instead, except while it holds several values. */
  private field(
    node: Node,
    at: Path,
    field: Field,
    kind: Node | undefined,
    set: (node: Node) => void,
    helper?: string,
  ) {
    const raw = node[field.name];
    const many = Object.values(field.selector ?? {}).some(
      (options) => isNode(options) && options.multiple === true,
    );
    const shown = many && !hasReference(raw) ? several(raw) : raw;
    return this.linked(
      [...at, field.name],
      many && Array.isArray(raw) ? undefined : kind,
      field,
      shown,
      (next) => set(put(node, field.name, many ? fewest(next) : next)),
      helper,
      raw,
    );
  }

  private filter(from: Node, filter: Node) {
    const { hass } = this;
    const given = this.links ? this.links.resolve(filter.domain) : filter.domain;
    const domains = several(given);
    const all = [...new Set(Object.keys(hass.states).map(domainOf))].sort();
    const set = (next: Node) => this.emit({ ...from, filter: next });
    const text = { type: "string" };
    const field = (name: string, selector: Record<string, unknown>, kind?: Node, help?: string) =>
      this.field(filter, ["filter"], { name, selector }, kind, set, help);
    const states = offered(hass, domains, (entity) => entity.state);
    const classes = offered(hass, domains, (entity) => entity.attributes.device_class);
    return html`${field(
      "domain",
      anyOf(
        all.map((value) => ({
          value,
          label: hass.localize?.(`component.${value}.title`) || labelFor(value),
        })),
      ),
      text,
    )}
    ${field("device_class", anyOf(plain(classes)), text)}
    ${field("area", { area: { multiple: true } }, { type: "area" })}
    ${field("floor", { floor: { multiple: true } }, text)}
    ${field("label", { label: { multiple: true } }, text)}
    ${field("state", anyOf(plain(states)), text)}
    ${field("above", NUMBER, { type: "number" }, "The state is a number above this")}
    ${field("below", NUMBER, { type: "number" }, "The state is a number below this")}
    ${this.byAttribute(filter, domains, set)}
    ${field("exclude", { entity: { multiple: true } }, { type: "entity" }, "Never these")}
    ${this.count(from, filter)}
    ${this.field(
      from,
      [],
      { name: "sort", selector: choice(["name", "state", "last_changed"]) },
      { type: "enum", options: ["name", "state", "last_changed"] },
      (next) => this.emit(next),
    )}`;
  }

  /** How many entities fit now, so that a filter that finds none is seen at once. */
  private count(from: Node, filter: Node) {
    const given = this.links ? this.links.resolve(filter) : filter;
    const parsed = rowsFromSchema.safeParse({ filter: given });
    if (!parsed.success || !parsed.data.filter) return nothing;
    const count = entitiesThatFit(this.hass, parsed.data.filter).length;
    const max = typeof from.max === "number" && from.max < count ? `, ${from.max} shown` : "";
    return html`<p class="dim" role="status">
      ${count === 1 ? "1 entity fits" : `${count} entities fit`} now${max}
    </p>`;
  }

  /** The attributes asked about, each one of some values, or above and below. */
  private byAttribute(filter: Node, domains: string[], set: (filter: Node) => void) {
    const all = isNode(filter.attributes) ? filter.attributes : {};
    const change = (name: string, value: unknown) =>
      set(put(filter, "attributes", { ...all, [name]: value }));
    const names = attributesOf(this.hass, domains).filter((name) => !(name in all));
    const add = () => {
      const name = this.naming.trim();
      if (!name || name in all) return;
      this.naming = "";
      const now = Object.values(this.hass.states).find(
        (entity) =>
          entity &&
          entity.attributes[name] != null &&
          (!domains.length || domains.includes(domainOf(entity.entity_id))),
      )?.attributes[name];
      change(name, typeof now === "number" ? { above: 0 } : String([now ?? ""].flat()[0] ?? ""));
    };
    return html`${Object.entries(all).map(([name, value]) => {
        const at: Path = ["filter", "attributes", name];
        const whole = isGiven(value);
        const now = asked(whole ? undefined : value);
        const range = (key: "above" | "below") =>
          this.linked(
            [...at, key],
            // One of some values has no range yet for a parameter to set.
            now[key] === undefined && !isNode(value) ? undefined : { type: "number" },
            { name: key, selector: NUMBER },
            now[key],
            (next) => {
              const other = key === "above" ? "below" : "above";
              const both = put(put({}, other, now[other]), key, next);
              change(name, Object.keys(both).length ? both : "");
            },
          );
        return html`<div class="card">
          <div class="head">
            <span class="grow">${labelFor(name)}</span>
            ${iconButton("mdi:delete-outline", `Remove ${name}`, () =>
              set(
                put(
                  filter,
                  "attributes",
                  Object.fromEntries(Object.entries(all).filter(([key]) => key !== name)),
                ),
              ),
            )}
          </div>
          <div class="body">
            ${this.linked(
              at,
              isNode(value) && !whole ? undefined : { type: "string" },
              {
                name: "is",
                selector: anyOf(
                  plain(offered(this.hass, domains, (entity) => entity.attributes[name])),
                ),
              },
              now.values.filter((one) => one !== ""),
              (next) => change(name, fewest(next) ?? ""),
              undefined,
              value,
            )}
            ${whole ? nothing : html`${range("above")} ${range("below")}`}
          </div>
        </div>`;
      })}
      <div class="bar">
        <div class="grow">
          ${this.form(
            {
              name: "attribute",
              title: "Attribute",
              selector: { select: { mode: "dropdown", custom_value: true, options: names } },
            },
            this.naming || undefined,
            (next) => (this.naming = typeof next === "string" ? next : ""),
          )}
        </div>
        <ha-button appearance="plain" ?disabled=${!this.naming.trim()} @click=${add}>
          <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add an attribute
        </ha-button>
      </div>`;
  }

  private attribute(from: Node) {
    const set = (next: Node) =>
      // Both stay while the form is filled in: without them it would be no source at all.
      this.emit({ ...next, entity: next.entity ?? "", attribute: next.attribute ?? "" });
    const given = this.links ? this.links.resolve(from.entity) : from.entity;
    const text = { text: {} };
    const field = (name: string, selector: Record<string, unknown>, kind: Node, help?: string) =>
      this.field(from, [], { name, selector }, kind, set, help);
    return html`${field("entity", { entity: {} }, { type: "entity" })}
    ${field(
      "attribute",
      typeof given === "string" && given ? { attribute: { entity_id: given } } : text,
      { type: "string" },
    )}
    ${field("title", text, { type: "string" }, "For items with fields: the one the title shows")}
    ${field("subtitle", text, { type: "string" }, "And the one under it")}`;
  }

  /** What both sources take: how many, what stands there while there are none, and every row. */
  private rows(from: Node, source: "filter" | "attribute") {
    const set = (next: Node) => this.emit(next);
    const { empty } = from;
    const own = isNode(empty) && !isGiven(empty) && !isTemplate(empty);
    const words = WORDS[this.maker];
    const part = (name: "row" | "badge" | "card" | "empty", inherits: boolean) => {
      const change = (value: unknown) =>
        // An empty part of its own is still one, until it is made a text again.
        set(name === "empty" ? { ...from, empty: value ?? {} } : put(from, name, value));
      if (this.maker === "cards_from") return this.card(from, name, inherits, change);
      return html`<tgs-part-editor
        .hass=${this.hass}
        .type=${words.item}
        .value=${from[name]}
        .given=${inherits}
        .entity=${inherits ? this.sample(from) : undefined}
        .links=${this.links}
        .path=${[...this.path, name]}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          change(event.detail.value);
        }}
      ></tgs-part-editor>`;
    };
    return html`${this.field(
        from,
        [],
        { name: "max", title: "At most", selector: COUNT },
        { type: "number", min: 1 },
        set,
      )}
      <div class="bar" role="group" aria-label="While there are none">
        <span class="grow">While there are none</span>
        ${toggle("A text", !own, () => {
          if (own) set(put(from, "empty", undefined));
        })}
        ${toggle(`A ${words.one}`, own, () => {
          if (!own)
            set({
              ...from,
              empty: {
                ...(this.maker === "cards_from" && { type: "button" }),
                title: { text: typeof empty === "string" ? empty : NOTHING },
              },
            });
        })}
      </div>
      ${
        own
          ? html`<div class="card">${part("empty", false)}</div>`
          : this.field(
              from,
              [],
              { name: "empty", title: "Text", selector: { text: {} } },
              { type: "string" },
              set,
              `Left empty: "${NOTHING}", unless ${words.holder} has ${words.many} of its own`,
            )
      }
      ${panel(`Every ${words.one}`, part(words.item, source === "filter"))}`;
  }

  /** A card of any type a group takes, or a tangram's. */
  private card(from: Node, name: string, inherits: boolean, change: (value: unknown) => void) {
    const card = isNode(from[name]) ? from[name] : { type: "button" };
    const types = [...CARDS, "tangram"];
    const type = String(card.type);
    if (!types.includes(type)) return this.yaml(card, change);
    const pick = (next: string) => {
      if (next === "tangram") return change({ type: next, tangram: "" });
      // With the entity found, a button needs no made-up title.
      const bare = inherits && (next === "button" || next === "slider");
      change(bare ? { type: next } : starter(next));
    };
    return html`${choose(
      "Card type",
      type,
      types.map((one) => ({ value: one, label: nounOf(one) })),
      pick,
    )}
    ${
      type === "tangram"
        ? html`<tangram-card-editor
            .hass=${this.hass}
            .config=${card}
            .finds=${inherits}
            .links=${this.links}
            .path=${[...this.path, name]}
            @config-changed=${(event: CustomEvent<{ config: unknown }>) => {
              event.stopPropagation();
              change(event.detail.config);
            }}
          ></tangram-card-editor>`
        : html`<tgs-part-editor
            .hass=${this.hass}
            .type=${type}
            .value=${card}
            .given=${inherits && takesEntity(type)}
            .entity=${inherits ? this.sample(from) : undefined}
            .links=${this.links}
            .path=${[...this.path, name]}
            @value-changed=${(event: Change) => {
              event.stopPropagation();
              change(event.detail.value);
            }}
          ></tgs-part-editor>`
    }`;
  }

  /** An entity the filter finds, for the options that depend on one. */
  private sample(from: Node): string | undefined {
    const given = this.links ? this.links.resolve(from.filter) : from.filter;
    const parsed = rowsFromSchema.safeParse({ filter: given });
    return parsed.success && parsed.data.filter
      ? entitiesThatFit(this.hass, parsed.data.filter)[0]?.entity_id
      : undefined;
  }
}
customElements.define("tgs-rows-from-editor", RowsFromEditor);
