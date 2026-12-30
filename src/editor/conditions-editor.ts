import { define } from "../define";
import { css, html, nothing } from "lit";
import { holds } from "../ha/conditions";
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { hasReference, isAround, isGiven, paramOf, type Path } from "../studio/draft";
import { fieldValue, paramFor, withField, type OptionGroup } from "./component-form";
import {
  CONDITION_KINDS,
  KIND_ICONS,
  KIND_LABELS,
  WEEKDAY_LABELS,
  asWeek,
  kindIn,
  placeName,
  SCREENS,
  asKind,
  bound,
  dropped,
  editable,
  isGroup,
  isSet,
  knowable,
  moved,
  newCondition,
  oneOrMore,
  problemOf,
  replaced,
  restOf,
  setTarget,
  startOf,
  changesText,
  joined,
  summary,
  targetsOf,
  unsetTarget,
  withRest,
  without,
  type ConditionKind,
  type Target,
} from "./conditions-model";
import { addMenu, iconButton, note } from "../studio/ui";
import { FormElement } from "./form-element";
import type { Field } from "./forms";
import { loadWords } from "../ha/adapters/ha-editors";
import { listControl, optionRow } from "./rows";
import "./several";
import { kindsOf } from "./kinds";

export interface User {
  id: string;
  name: string;
  system_generated?: boolean;
  is_active?: boolean;
}
let users: Promise<User[]> | undefined;
/** Only admins may ask; for anyone else the ids stay as they are. */
export const loadUsers = (hass: Hass): Promise<User[]> =>
  (users ??= hass.connection
    .sendMessagePromise<User[]>({ type: "config/auth/list" })
    .catch(() => []));

const text: Field["selector"] = { text: {} };
const nameOf = (hass: Hass) => (entity: string) =>
  String(hass.states[entity]?.attributes.friendly_name ?? entity);

/** A list of conditions, all of which must hold. */
class ConditionsEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    single: { attribute: false },
    unfolded: { attribute: false },
    open: { state: true },
    users: { state: true },
  };
  static override styles = [
    ...FormElement.styles,
    css`
      /* It starts a line, so its words stand where the line starts. */
      :host > ha-dropdown > ha-button {
        margin-inline-start: -12px;
      }
    `,
  ];
  /** The one condition is not in a list. */
  declare single: boolean | undefined;
  /** The first one starts open. */
  declare unfolded: boolean | undefined;
  declare open: number | undefined;
  declare users: User[] | undefined;

  protected override reset(): void {
    this.open = this.unfolded ? 0 : undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.unfolded) this.open ??= 0;
  }

  override render() {
    const { value } = this;
    const list = value === undefined ? [] : value;
    if (!Array.isArray(list)) return this.yaml(value, (next) => this.emit(next));
    const items = list as unknown[];
    return html`${items.map((item, index) => this.item(items, item, index))}
    ${addMenu(
      "Add a condition",
      CONDITION_KINDS.map((kind) => ({
        value: kind,
        label: KIND_LABELS[kind],
        icon: KIND_ICONS[kind],
      })),
      (kind) => {
        this.open = items.length;
        this.emit([...items, newCondition(kind as ConditionKind, this.stateNow())]);
      },
      "Add a condition",
    )}`;
  }

  private at(index: number, name: string): Path {
    return this.single ? [name] : [index, name];
  }

  private stateNow(): string {
    return (this.entity === undefined ? undefined : this.hass.states[this.entity]?.state) ?? "on";
  }

  private item(items: unknown[], item: unknown, index: number) {
    const open = this.open === index;
    const set = (next: unknown) =>
      this.emit(next === undefined ? dropped(items, index) : replaced(items, index, next));
    const at: Path = [...this.path, ...(this.single ? [] : [index])];
    const resolved = this.links ? this.links.resolve(item, at) : item;
    const now = this.holds(resolved);
    const state = now === undefined ? "Not known" : now ? "True now" : "Not true now";
    return html`<div class="card">
      <div class="head">
        <span
          class="dot ${now === undefined ? "unknown" : now ? "yes" : "no"}"
          role="img"
          title=${state}
          aria-label=${state}
        ></span>
        <button
          class="toggle"
          aria-expanded=${open}
          @click=${() => (this.open = open ? undefined : index)}
        >
          <span
            >${this.links && (isAround(item) || isGiven(item)) ? this.links.words(item) : summary(item, nameOf(this.hass))}</span
          >
        </button>
        ${this.rowMenu(
          index,
          items.length,
          (by) => {
            if (this.open === index) this.open = index + by;
            else this.open = undefined;
            this.emit(moved(items, index, by));
          },
          () => {
            this.open = undefined;
            this.emit(dropped(items, index));
          },
          () => {
            this.open = undefined;
            this.emit(items.toSpliced(index, 0, item));
          },
        )}
      </div>
      ${open ? html`<div class="body">${this.body(item, index, set, at)}</div>` : nothing}
    </div>`;
  }

  private holds(condition: unknown): boolean | undefined {
    if (condition === undefined || !knowable(condition)) return undefined;
    return holds(condition, {
      hass: this.hass,
      entity: this.entity,
      template: () => undefined,
      screen: (query) => window.matchMedia(query).matches,
    });
  }

  private body(item: unknown, index: number, set: (next: unknown) => void, at: Path) {
    const { links } = this;
    if (links && isGiven(item)) {
      return html`<div class="option">
        ${links.bound(item, "Condition")} ${links.link(at, { type: "conditions" }, item)}
      </div>`;
    }
    if (links && isAround(item)) {
      const { render } = item;
      const single = !Array.isArray(render);
      return html`${links.around(at)}
        <h4>${"$if" in item ? "It is then" : "Each one is"}</h4>
        <tgs-conditions-editor
          .hass=${this.hass}
          .value=${single ? [render] : render}
          .entity=${this.entity}
          .links=${links}
          .path=${[...at, "render"]}
          .single=${single}
          @value-changed=${(event: CustomEvent<{ value: unknown[] }>) => {
            event.stopPropagation();
            const { value } = event.detail;
            if (!value.length) set(undefined);
            else set({ ...item, render: value.length === 1 ? value[0] : value });
          }}
        ></tgs-conditions-editor>`;
    }
    if (!editable(item)) return this.yaml(item, set);
    const problem = problemOf(item);
    return html`${optionRow({
      name: "Kind",
      control: listControl(
        "Kind",
        CONDITION_KINDS.map((kind) => ({ value: kind, label: KIND_LABELS[kind] })),
        kindIn(item),
        (kind) => set(asKind(item, kind as ConditionKind)),
      ),
    })}
    ${this.fields(item, index, set)} ${problem ? note("error", problem) : nothing}
    ${links && !this.single ? links.wrap(at) : nothing}`;
  }

  private fields(item: Node, index: number, set: (next: Node) => void) {
    const kind = kindIn(item);
    const put = (key: string) => (value: unknown) =>
      set(
        value === undefined || value === null || value === ""
          ? without(item, key)
          : { ...item, [key]: value },
      );
    const field = (name: string, selector: Field["selector"], param?: Node, helper?: string) =>
      this.linked(
        this.at(index, name),
        param,
        { name, selector: selector! },
        item[name],
        put(name),
        helper,
      );
    if (!kind) return nothing;
    if (isGroup(kind)) {
      return html`<tgs-conditions-editor
        .hass=${this.hass}
        .value=${item.conditions}
        .entity=${this.entity}
        .links=${this.links}
        .path=${[...this.path, ...this.at(index, "conditions")] as Path}
        @value-changed=${(event: CustomEvent<{ value: unknown }>) => {
          event.stopPropagation();
          set({ ...item, conditions: event.detail.value ?? [] });
        }}
      ></tgs-conditions-editor>`;
    }
    const entity = html`${field(
      "entity",
      { entity: {} },
      { type: "entity" },
      "Left empty, the component's own",
    )}`;
    const given = this.links ? this.links.resolve(item.entity) : item.entity;
    const id = given === undefined ? this.entity : typeof given === "string" ? given : undefined;
    const attribute = field("attribute", id ? { attribute: { entity_id: id } } : text);
    switch (kind) {
      case "state":
        return html`${entity} ${attribute} ${this.states(item, index, "state", "Is", id, set)}
        ${this.states(item, index, "state_not", "Is not", id, set)}`;
      case "numeric_state":
        return html`${entity} ${attribute}
        ${["above", "below"].map((name) =>
          this.linked(
            this.at(index, name),
            typeof item[name] === "string" ? undefined : { type: "number" },
            { name, selector: text! },
            item[name] === undefined || hasReference(item[name]) ? item[name] : String(item[name]),
            (value) => put(name)(bound(value)),
            "A number, or an entity whose state is one",
            item[name],
          ),
        )}`;
      case "available":
        return entity;
      case "count":
        return html`<tgs-repeat-editor
            .hass=${this.hass}
            .bare=${true}
            .value=${item.filter}
            .links=${this.links}
            .path=${[...this.path, ...this.at(index, "filter")]}
            @value-changed=${(event: CustomEvent<{ value: unknown }>) => {
              event.stopPropagation();
              set({ ...item, filter: event.detail.value });
            }}
          ></tgs-repeat-editor>
          ${field(
            "above",
            { number: { mode: "box", min: 0 } },
            { type: "number" },
            "Holds while more than this fit; with both left empty, while any does",
          )}
          ${field(
            "below",
            { number: { mode: "box", min: 1 } },
            { type: "number" },
            "Holds while fewer than this fit; 1 for none",
          )}`;
      case "template":
        return field("template", { template: {} }, undefined, "Holds when it gives true");
      case "width":
        return html`${field(
          "above",
          { number: { mode: "box", min: 0, unit_of_measurement: "px" } },
          { type: "number" },
          "Holds while the card is wider than this",
        )}
        ${field(
          "below",
          { number: { mode: "box", min: 0, unit_of_measurement: "px" } },
          { type: "number" },
          "Holds while the card is narrower than this",
        )}`;
      case "time":
        return html`${field("after", { time: {} }, { type: "string" }, "Holds from this time")}
        ${field(
          "before",
          { time: {} },
          { type: "string" },
          "Holds until this time; with an earlier one than after, past midnight",
        )}
        ${this.several(
          item,
          index,
          "weekdays",
          "On",
          Object.entries(WEEKDAY_LABELS).map(([value, label]) => ({ value, label: label! })),
          (value) => WEEKDAY_LABELS[value] ?? value,
          (days) => put("weekdays")(days.length ? asWeek(days) : undefined),
          "Every day",
        )}`;
      case "location":
        return this.location(item, index, set);
      case "server":
        return this.server(item, index);
      case "screen":
        return field("media_query", {
          select: { mode: "dropdown", custom_value: true, options: SCREENS },
        });
      default: {
        if (!this.users) void loadUsers(this.hass).then((all) => (this.users = all));
        const options = (this.users ?? [])
          .filter((user) => user.system_generated !== true)
          .map((user) => ({ value: user.id, label: user.name }));
        return this.several(
          item,
          index,
          "users",
          "Users",
          options,
          (id) => options.find(({ value }) => value === id)?.label ?? id,
          (users) => set({ ...item, users }),
        );
      }
    }
  }

  /** One or several of these, in a list. */
  private several(
    item: Node,
    index: number,
    name: string,
    title: string,
    options: readonly { value: string; label: string }[],
    label: (value: string) => string,
    set: (values: string[]) => void,
    words = "Pick one",
  ) {
    const selector = { select: { custom_value: true, mode: "dropdown", options } };
    const values = [item[name] ?? []].flat().map(String);
    return this.linked(
      this.at(index, name),
      undefined,
      { name, title, selector },
      item[name],
      (value) => set([value ?? []].flat().map(String)),
      undefined,
      item[name],
      undefined,
      {
        control: html`<tgs-several
          .hass=${this.hass}
          .name=${title}
          .selector=${selector}
          .label=${label}
          .none=${words}
          .value=${values}
          @value-changed=${(event: CustomEvent<{ value: string[] }>) => {
            event.stopPropagation();
            set(event.detail.value);
          }}
        ></tgs-several>`,
      },
    );
  }

  /** Where the person looking is: by the name of a place, or in zones. */
  private location(item: Node, index: number, set: (next: Node) => void) {
    const zones = Object.values(this.hass.states).flatMap((entity) =>
      entity?.entity_id.startsWith("zone.") ? [entity] : [],
    );
    const { target, match_mode: mode } = item;
    if (target === undefined && item.locations !== undefined) {
      const options = [
        ...["home", "not_home"].map((value) => ({ value, label: placeName(value) })),
        ...zones
          .filter(({ entity_id }) => entity_id !== "zone.home")
          .map((zone) => String(zone.attributes.friendly_name ?? zone.entity_id))
          .map((name) => ({ value: name, label: name })),
      ];
      return this.several(item, index, "locations", "You are", options, placeName, (locations) =>
        set({ ...item, locations }),
      );
    }
    const inside = isNode(target) ? target : {};
    return html`${this.several(
      { ...item, zones: inside.entity_id },
      index,
      "zones",
      "In one of",
      zones.map((zone) => ({
        value: zone.entity_id,
        label: String(zone.attributes.friendly_name ?? zone.entity_id),
      })),
      nameOf(this.hass),
      (ids) => set(ids.length ? { ...item, target: { entity_id: ids } } : without(item, "target")),
    )}
    ${this.linked(
      this.at(index, "away"),
      { type: "boolean" },
      { name: "away", title: "Or away", selector: { boolean: {} } },
      item.away,
      (on) => set(on === true ? { ...item, away: true } : without(item, "away")),
    )}
    ${this.linked(
      this.at(index, "match_mode"),
      undefined,
      {
        name: "match_mode",
        title: "Zones that overlap",
        selector: {
          select: {
            options: [
              { value: "any_zone", label: "Any" },
              { value: "active_zone", label: "The smallest" },
            ],
          },
        },
      },
      mode,
      (value) => set(value ? { ...item, match_mode: value } : without(item, "match_mode")),
    )}`;
  }

  /** One that Home Assistant checks: its own form for it, as in an automation. */
  private server(item: Node, index: number) {
    loadWords(this.hass, "config");
    return html`<ha-selector
      class="server"
      .hass=${this.hass}
      .selector=${{ condition: {} }}
      .value=${[item]}
      @value-changed=${(event: CustomEvent<{ value: unknown }>) => {
        event.stopPropagation();
        const next = [event.detail.value ?? []].flat() as unknown[];
        const items = (Array.isArray(this.value) ? this.value : []) as unknown[];
        this.emit(items.toSpliced(index, 1, ...next));
      }}
    ></ha-selector>`;
  }

  private states(
    item: Node,
    index: number,
    name: "state" | "state_not",
    title: string,
    entity: string | undefined,
    set: (next: Node) => void,
  ) {
    const value = item[name];
    const attribute = typeof item.attribute === "string" ? item.attribute : undefined;
    const one = entity
      ? { state: { entity_id: entity, ...(attribute && { attribute }) } }
      : { text: {} };
    const selector = entity
      ? { state: { ...one.state, multiple: true } }
      : { text: { multiple: true } };
    const shown = value === undefined ? [] : hasReference(value) ? value : [value].flat();
    const put = (next: unknown) => {
      const given = hasReference(next) ? next : oneOrMore(next);
      set(given === undefined ? without(item, name) : { ...item, [name]: given });
    };
    return this.linked(
      this.at(index, name),
      Array.isArray(value) ? undefined : { type: "string" },
      { name, title, selector },
      shown,
      put,
      undefined,
      value,
      undefined,
      {
        control: html`<tgs-several
          .hass=${this.hass}
          .name=${title}
          .selector=${one}
          .none=${"Not set"}
          .value=${[shown].flat()}
          @value-changed=${(event: CustomEvent<{ value: string[] }>) => {
            event.stopPropagation();
            put(event.detail.value);
          }}
        ></tgs-several>`,
      },
    );
  }
}
define("tgs-conditions-editor", ConditionsEditor);

/** Options that change while conditions hold. */
class WhenEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    node: { attribute: false },
    groups: { attribute: false },
    fixed: { attribute: false },
    open: { state: true },
  };
  /** The component. */
  declare node: Node;
  /** Its options. */
  declare groups: OptionGroup[];
  /** Another is added elsewhere, with its condition. */
  declare fixed: boolean | undefined;
  declare open: number | undefined;
  /** Chosen, but without a value yet. */
  private readonly pending = new Set<string>();

  protected override reset(): void {
    this.open = undefined;
    this.pending.clear();
  }

  override render() {
    const { value } = this;
    const list = value === undefined ? [] : value;
    if (!Array.isArray(list)) return this.yaml(value, (next) => this.emit(next));
    const items = list as unknown[];
    const targets = targetsOf(this.groups);
    return html`<p class="dim">The last one that holds wins.</p>
      ${items.map((item, index) => this.item(items, item, index, targets))}
      ${
        this.fixed
          ? nothing
          : html`<ha-button
              size="s"
              appearance="plain"
              @click=${() => {
                this.open = items.length;
                this.emit([...items, { if: [], set: {} }]);
              }}
            >
              <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add
            </ha-button>`
      }`;
  }

  private item(items: unknown[], item: unknown, index: number, targets: Target[]) {
    const open = this.open === index;
    const fits = isNode(item) && isNode(item.set);
    const conditions = isNode(item) ? this.conditions(item.if) : [];
    const bound = this.links && isNode(item) && isGiven(item.if);
    const words = conditions?.map((condition) => summary(condition, nameOf(this.hass)));
    return html`<div class="card">
      <div class="head">
        <button
          class="toggle"
          aria-expanded=${open}
          @click=${() => (this.open = open ? undefined : index)}
        >
          <span
            >${words === undefined ? (bound ? this.links!.words((item as Node).if) : "Conditions") : words.length ? joined(words) : "Always"}${
              fits && !open
                ? html`<br /><span class="dim">${changesText(item.set as Node, targets)}</span>`
                : nothing
            }</span
          >
        </button>
        ${this.rowMenu(
          index,
          items.length,
          (by) => {
            this.open = this.open === index ? index + by : undefined;
            this.pending.clear();
            this.emit(moved(items, index, by));
          },
          () => {
            this.open = undefined;
            this.pending.clear();
            this.emit(dropped(items, index));
          },
          () => {
            this.open = undefined;
            this.pending.clear();
            this.emit(items.toSpliced(index, 0, item));
          },
        )}
      </div>
      ${
        open
          ? html`<div class="body">
              ${
                fits && (conditions || bound)
                  ? this.branch(items, item, index, conditions, targets)
                  : this.yaml(item, (next) => this.emit(replaced(items, index, next)))
              }
            </div>`
          : nothing
      }
    </div>`;
  }

  /** One condition need not be in a list. */
  private conditions(value: unknown): unknown[] | undefined {
    if (Array.isArray(value)) return value as unknown[];
    return isNode(value) && paramOf(value) === undefined ? [value] : undefined;
  }

  private branch(
    items: unknown[],
    item: Node,
    index: number,
    conditions: unknown[] | undefined,
    targets: Target[],
  ) {
    const set = item.set as Node;
    const put = (next: Node) => this.emit(replaced(items, index, next));
    const single = !Array.isArray(item.if);
    const key = (target: Target) => `${index}:${target.key}`;
    const shown = targets.filter((target) => isSet(set, target) || this.pending.has(key(target)));
    const rest = restOf(set, targets);
    return html`<h3>While</h3>
      ${conditions ? this.conditionsOf(item, index, conditions, single, put) : this.given(item, index)}
      <h3>Change</h3>
      ${shown.map((target) => this.target(item, set, index, target, put, key(target)))}
      ${
        Object.keys(rest).length
          ? this.form(
              { name: "rest", title: "Other options", selector: { object: {} } },
              rest,
              (value) => put({ ...item, set: withRest(set, targets, isNode(value) ? value : {}) }),
            )
          : nothing
      }
      ${addMenu(
        "Add an option",
        targets
          .filter((target) => !shown.includes(target))
          .map((target) => ({ value: target.key, label: target.title })),
        (picked) => {
          const target = targets.find((t) => t.key === picked);
          if (!target) return;
          this.pending.add(key(target));
          const start = startOf(this.node, target);
          if (start !== undefined) {
            put({ ...item, set: setTarget(set, target, start) });
          }
          this.requestUpdate();
        },
        "Add an option",
      )}`;
  }

  /** Conditions that a parameter gives whole. */
  private given(item: Node, index: number) {
    const { links } = this;
    if (!links) return nothing;
    return html`<div class="option">
      ${links.bound(item.if, "Conditions")}
      ${links.link([...this.path, index, "if"], { type: "conditions" }, item.if)}
    </div>`;
  }

  private conditionsOf(
    item: Node,
    index: number,
    conditions: unknown[],
    single: boolean,
    put: (next: Node) => void,
  ) {
    const at: Path = [...this.path, index, "if"];
    return html`<div class="option whole-editor">
      <tgs-conditions-editor
        class="value"
        .hass=${this.hass}
        .value=${conditions}
        .entity=${this.entity}
        .links=${this.links}
        .path=${at}
        .single=${single}
        @value-changed=${(event: CustomEvent<{ value: unknown[] }>) => {
          event.stopPropagation();
          const { value } = event.detail;
          put({ ...item, if: single && value.length === 1 ? value[0] : value });
        }}
      ></tgs-conditions-editor>
      ${this.links ? this.links.link(at, { type: "conditions" }, item.if) : nothing}
    </div>`;
  }

  protected override get ownArea(): string | undefined {
    const { area } = this.node ?? {};
    return typeof area === "string" ? area : undefined;
  }

  private target(
    item: Node,
    set: Node,
    index: number,
    target: Target,
    put: (next: Node) => void,
    pending: string,
  ) {
    const { field, block, title } = target;
    const holder = block ? set[block] : set;
    const own = isNode(holder) ? holder[field.name] : undefined;
    // A toggle such as "Show subtitle" has no value of its own.
    const theme = field.addOns && !hasReference(own);
    const value =
      theme || ("boolean" in (field.selector ?? {}) && own === undefined)
        ? fieldValue(set, field, block)
        : own;
    const addOns =
      field.addOns &&
      this.groups.flatMap(({ fields }) => fields).find(({ name }) => name === "add_ons");
    const at: Path = [index, "set", ...(block ? [block] : []), field.name];
    const kind =
      own === undefined && field.name.startsWith("show_") ? undefined : paramFor(field, own);
    return html`<div class="bar">
      <div class="grow">
        ${this.linked(
          at,
          kind,
          { ...field, title },
          value,
          (next) =>
            put({
              ...item,
              set: theme ? withField(set, field, next) : setTarget(set, target, next),
            }),
          undefined,
          own,
          field.name.startsWith("show_") && own === undefined
            ? undefined
            : kindsOf({ ...field, title }, own, (next) =>
                put({ ...item, set: setTarget(set, target, next) }),
              ),
        )}
        ${
          addOns
            ? this.form(addOns, fieldValue(set, addOns), (next) =>
                put({ ...item, set: withField(set, addOns, next) }),
              )
            : nothing
        }
      </div>
      ${iconButton("mdi:close", `Do not change: ${title}`, () => {
        this.pending.delete(pending);
        put({ ...item, set: unsetTarget(set, target) });
        this.requestUpdate();
      })}
    </div>`;
  }
}
define("tgs-when-editor", WhenEditor);
