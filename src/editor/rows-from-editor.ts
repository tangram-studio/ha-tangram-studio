import { html, nothing } from "lit";
import { entitiesThatFit } from "../ha/entity-filter";
import { domainOf } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { rowsFromSchema } from "../schema/components";
import { hasReference, type Path } from "../studio/draft";
import { iconButton } from "../studio/ui";
import { FormElement } from "./form-element";
import { choice, labelFor, type Field } from "./forms";
import "./part-editor";
import {
  asked,
  attributesOf,
  fewest,
  offered,
  put,
  several,
  sourceOf,
  withSource,
} from "./rows-from-model";

type Change = CustomEvent<{ value: unknown }>;

const NUMBER = { number: { mode: "box", step: "any" } };
const COUNT = { number: { mode: "box", min: 1 } };
const anyOf = (options: { value: string; label: string }[]) => ({
  select: { multiple: true, custom_value: true, mode: "dropdown", options },
});
const plain = (values: string[]) => values.map((value) => ({ value, label: value }));

/** A list's `rows_from`: the entities that fit a filter, or the items of an attribute. */
class RowsFromEditor extends FormElement {
  static override properties = { ...FormElement.properties, naming: { state: true } };
  /** The attribute about to be added to the filter. */
  declare naming: string;

  constructor() {
    super();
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
      [undefined, "None"],
      ["filter", "Entities that fit"],
      ["attribute", "An attribute's list"],
    ] as const;
    // What the form has no field for: a filter or an attribute's range given whole by a parameter.
    const odd =
      value !== undefined &&
      (source === undefined ||
        (source === "filter" &&
          (!isNode(from.filter) ||
            "$param" in from.filter ||
            (from.filter.attributes !== undefined &&
              (!isNode(from.filter.attributes) || hasReference(from.filter.attributes))))));
    return html`<div class="bar" role="group" aria-label="More rows from">
        <span class="grow">More rows from</span>
        ${this.yamlSwitch()}
      </div>
      ${
        this.asYaml || odd
          ? this.yaml(value, (next) => this.emit(next))
          : html`<div class="bar">
                ${choices.map(
                  ([kind, text]) =>
                    html`<button
                      aria-pressed=${kind === source}
                      @click=${() => kind !== source && this.emit(withSource(value, kind))}
                    >
                      ${text}
                    </button>`,
                )}
              </div>
              ${
                source === "filter"
                  ? this.filter(from, from.filter as Node)
                  : source === "attribute"
                    ? this.attribute(from)
                    : nothing
              }
              ${source ? this.rows(from, source) : nothing}`
      }`;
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
    ${field("area", { area: { multiple: true } }, text)}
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
        const now = asked(value);
        const range = (key: "above" | "below") =>
          this.form({ name: key, selector: NUMBER }, now[key], (next) => {
            const other = key === "above" ? "below" : "above";
            const both = put(put({}, other, now[other]), key, next);
            change(name, Object.keys(both).length ? both : "");
          });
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
            ${this.form(
              {
                name: "is",
                selector: anyOf(
                  plain(offered(this.hass, domains, (entity) => entity.attributes[name])),
                ),
              },
              now.values.filter((one) => one !== ""),
              (next) => change(name, fewest(next) ?? ""),
            )}
            ${range("above")} ${range("below")}
          </div>
        </div>`;
      })}
      <div class="bar">
        <input
          class="grow"
          aria-label="Attribute"
          placeholder="Attribute"
          list="attributes"
          .value=${this.naming}
          @input=${(event: Event) => (this.naming = (event.target as HTMLInputElement).value)}
          @keydown=${(event: KeyboardEvent) => event.key === "Enter" && add()}
        />
        <datalist id="attributes">
          ${names.map((name) => html`<option value=${name}></option>`)}
        </datalist>
        <button ?disabled=${!this.naming.trim()} @click=${add}>
          <ha-icon icon="mdi:plus"></ha-icon>Add an attribute
        </button>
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
    const own = isNode(empty) && !("$param" in empty);
    const part = (name: "row" | "empty", inherits: boolean) =>
      html`<tgs-part-editor
        .hass=${this.hass}
        .type=${"row"}
        .value=${from[name]}
        .given=${inherits}
        .entity=${inherits ? this.sample(from) : undefined}
        .path=${[...this.path, name]}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          // An empty row of its own is still a row, until it is made a text again.
          set(
            name === "empty"
              ? { ...from, empty: event.detail.value ?? {} }
              : put(from, name, event.detail.value),
          );
        }}
      ></tgs-part-editor>`;
    return html`${this.field(
        from,
        [],
        { name: "max", title: "At most", selector: COUNT },
        { type: "number", min: 1 },
        set,
      )}
      <div class="bar" role="group" aria-label="While there are none">
        <span class="grow">While there are none</span>
        <button aria-pressed=${!own} @click=${() => own && set(put(from, "empty", undefined))}>
          A text</button
        ><button
          aria-pressed=${own}
          @click=${() =>
            !own &&
            set({
              ...from,
              empty: { title: { text: typeof empty === "string" ? empty : "Nothing to show" } },
            })}
        >
          A row
        </button>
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
              'Left empty: "Nothing to show", unless the list has rows of its own',
            )
      }
      <details>
        <summary>Every row</summary>
        ${part("row", source === "filter")}
      </details>`;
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
