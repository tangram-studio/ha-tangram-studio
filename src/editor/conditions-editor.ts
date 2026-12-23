import { html, nothing } from "lit";
import { holds } from "../ha/conditions";
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { hasReference, paramOf, type Path } from "../studio/draft";
import { fieldValue, paramFor, withField, type OptionGroup } from "./component-form";
import {
  CONDITION_KINDS,
  KIND_LABELS,
  SCREENS,
  asKind,
  bound,
  dropped,
  editable,
  isGroup,
  isKind,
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
  summary,
  targetsOf,
  unsetTarget,
  withRest,
  without,
  type ConditionKind,
  type Target,
} from "./conditions-model";
import { addMenu, choose, iconButton, note } from "../studio/ui";
import { FormElement } from "./form-element";
import { LINE_SELECTOR, type Field } from "./forms";
import { loadHaConditions, notForHa, toHa } from "./ha-conditions";
import { toRows } from "./lines";

export interface User {
  id: string;
  name: string;
  system_generated?: boolean;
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
    open: { state: true },
    users: { state: true },
    ha: { state: true },
    ours: { state: true },
  };
  /** The one condition is not in a list. */
  declare single: boolean | undefined;
  declare open: number | undefined;
  declare users: User[] | undefined;
  /** Whether Home Assistant's own editor is there to use. */
  declare ha: boolean | undefined;
  /** This library's editor was asked for. */
  declare ours: boolean | undefined;
  /** Conditions being edited as YAML. */
  private readonly raw = new Set<number>();
  /** The last list given to Home Assistant's editor, so it is not handed a new one each time. */
  private given: { json: string; list: unknown[] } | undefined;

  protected override reset(): void {
    this.open = undefined;
    this.raw.clear();
    this.ours = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.ha === undefined) void loadHaConditions(this.hass).then((ok) => (this.ha = ok));
  }

  override render() {
    const { value } = this;
    const list = value === undefined ? [] : value;
    if (!Array.isArray(list)) return this.yaml(value, (next) => this.emit(next));
    const items = list as unknown[];
    if (!this.ha || this.single) return this.own(items);
    const why = notForHa(items);
    if (why || this.ours) {
      return html`${this.own(items)}
        <div class="bar">
          <span class="grow dim">
            ${why ? `Home Assistant's editor is not used here: ${why}.` : nothing}
          </span>
          ${
            why
              ? nothing
              : html`<ha-button size="s" appearance="plain" @click=${() => (this.ours = false)}
                  >Use Home Assistant's editor</ha-button
                >`
          }
        </div>`;
    }
    return html`<ha-card-conditions-editor
        .hass=${this.hass}
        .conditions=${this.forHa(items)}
        @value-changed=${(event: CustomEvent<{ value: unknown }>) => {
          event.stopPropagation();
          this.emit(event.detail.value);
        }}
      ></ha-card-conditions-editor>
      <div class="bar">
        <span class="grow dim">
          ${this.links ? "For a parameter, or the part's own entity:" : "For the part's own entity:"}
        </span>
        <ha-button size="s" appearance="plain" @click=${() => (this.ours = true)}
          >Use Tangram Studio's editor</ha-button
        >
      </div>`;
  }

  private forHa(items: unknown[]): unknown[] {
    const json = JSON.stringify(items);
    if (this.given?.json !== json) this.given = { json, list: toHa(items) };
    return this.given.list;
  }

  /** This library's own editor. */
  private own(items: unknown[]) {
    return html`${items.map((item, index) => this.item(items, item, index))}
    ${addMenu(
      "Add a condition",
      CONDITION_KINDS.map((kind) => ({ value: kind, label: KIND_LABELS[kind] })),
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
    const resolved = this.links ? this.links.resolve(item) : item;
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
          ${summary(item, nameOf(this.hass))}
        </button>
        ${this.arrows(
          index,
          items.length,
          (by) => {
            if (this.open === index) this.open = index + by;
            else this.open = undefined;
            this.raw.clear();
            this.emit(moved(items, index, by));
          },
          () => {
            this.open = undefined;
            this.raw.clear();
            this.emit(dropped(items, index));
          },
        )}
      </div>
      ${open ? html`<div class="body">${this.body(item, index, set)}</div>` : nothing}
    </div>`;
  }

  private holds(condition: unknown): boolean | undefined {
    if (!knowable(condition)) return undefined;
    return holds(condition, {
      hass: this.hass,
      entity: this.entity,
      template: () => undefined,
      screen: (query) => window.matchMedia(query).matches,
    });
  }

  private body(item: unknown, index: number, set: (next: unknown) => void) {
    const raw = this.raw.has(index) || !editable(item);
    const problem = problemOf(item);
    return html`<div class="bar">
        ${
          editable(item)
            ? html`<span class="grow">
                ${choose(
                  "Kind",
                  String(item.condition),
                  CONDITION_KINDS.map((kind) => ({ value: kind, label: KIND_LABELS[kind] })),
                  (kind) => set(asKind(item, kind as ConditionKind)),
                )}
              </span>`
            : html`<span class="grow"></span>`
        }
        ${
          editable(item)
            ? html`<ha-button
                size="s"
                appearance="plain"
                @click=${() => {
                  if (this.raw.has(index)) this.raw.delete(index);
                  else this.raw.add(index);
                  this.requestUpdate();
                }}
              >
                ${raw ? "Form" : "YAML"}
              </ha-button>`
            : nothing
        }
      </div>
      ${raw ? this.yaml(item, set) : this.fields(item as Node, index, set)}
      ${problem ? note("error", problem) : nothing}`;
  }

  private fields(item: Node, index: number, set: (next: Node) => void) {
    const kind = item.condition;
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
    if (!isKind(kind)) return nothing;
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
      case "screen":
        return field("media_query", {
          select: { mode: "dropdown", custom_value: true, options: SCREENS },
        });
      default: {
        if (!this.users) void loadUsers(this.hass).then((all) => (this.users = all));
        const options = (this.users ?? [])
          .filter((user) => user.system_generated !== true)
          .map((user) => ({ value: user.id, label: user.name }));
        return this.form(
          {
            name: "users",
            selector: { select: { multiple: true, custom_value: true, mode: "dropdown", options } },
          },
          item.users,
          (value) => set({ ...item, users: value ?? [] }),
        );
      }
    }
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
    const selector = entity
      ? { state: { entity_id: entity, multiple: true, ...(attribute && { attribute }) } }
      : { text: { multiple: true } };
    const shown = value === undefined ? [] : hasReference(value) ? value : [value].flat();
    return this.linked(
      this.at(index, name),
      Array.isArray(value) ? undefined : { type: "string" },
      { name, title, selector },
      shown,
      (next) => {
        const given = hasReference(next) ? next : oneOrMore(next);
        set(given === undefined ? without(item, name) : { ...item, [name]: given });
      },
      undefined,
      value,
    );
  }
}
customElements.define("tgs-conditions-editor", ConditionsEditor);

/** Options that change while conditions hold. */
class WhenEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    node: { attribute: false },
    groups: { attribute: false },
    open: { state: true },
  };
  /** The component. */
  declare node: Node;
  /** Its options. */
  declare groups: OptionGroup[];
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
    if (!Array.isArray(list) || this.asYaml) {
      return html`<div class="bar">
          <span class="grow dim">When</span>${Array.isArray(list) ? this.yamlSwitch() : nothing}
        </div>
        ${this.yaml(value, (next) => this.emit(next))}`;
    }
    const items = list as unknown[];
    const targets = targetsOf(this.groups);
    return html`<div class="bar">
        <span class="grow dim">The last one that holds wins</span
        >${items.length ? this.yamlSwitch() : nothing}
      </div>
      ${items.map((item, index) => this.item(items, item, index, targets))}
      <ha-button
        size="s"
        appearance="plain"
        @click=${() => {
          this.open = items.length;
          this.emit([...items, { if: [], set: {} }]);
        }}
      >
        <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add
      </ha-button>`;
  }

  private item(items: unknown[], item: unknown, index: number, targets: Target[]) {
    const open = this.open === index;
    const fits = isNode(item) && isNode(item.set);
    const conditions = isNode(item) ? this.conditions(item.if) : [];
    const words = conditions?.map((condition) => summary(condition, nameOf(this.hass)));
    return html`<div class="card">
      <div class="head">
        <button
          class="toggle"
          aria-expanded=${open}
          @click=${() => (this.open = open ? undefined : index)}
        >
          ${words === undefined ? "Conditions" : words.length ? words.join(", and ") : "Always"}
        </button>
        ${this.arrows(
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
        )}
      </div>
      ${
        open
          ? html`<div class="body">
              ${
                fits && conditions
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
    conditions: unknown[],
    targets: Target[],
  ) {
    const set = item.set as Node;
    const put = (next: Node) => this.emit(replaced(items, index, next));
    const single = !Array.isArray(item.if);
    const key = (target: Target) => `${index}:${target.key}`;
    const shown = targets.filter((target) => isSet(set, target) || this.pending.has(key(target)));
    const rest = restOf(set, targets);
    const other = `${index}:`;
    return html`<h3>While</h3>
      <tgs-conditions-editor
        .hass=${this.hass}
        .value=${conditions}
        .entity=${this.entity}
        .links=${this.links}
        .path=${[...this.path, index, "if"] as Path}
        .single=${single}
        @value-changed=${(event: CustomEvent<{ value: unknown[] }>) => {
          event.stopPropagation();
          const { value } = event.detail;
          put({ ...item, if: single && value.length === 1 ? value[0] : value });
        }}
      ></tgs-conditions-editor>
      <h3>Change</h3>
      ${shown.map((target) => this.target(item, set, index, target, put, key(target)))}
      ${
        Object.keys(rest).length || this.pending.has(other)
          ? this.form(
              { name: "rest", title: "Other options", selector: { object: {} } },
              Object.keys(rest).length ? rest : undefined,
              (value) => put({ ...item, set: withRest(set, targets, isNode(value) ? value : {}) }),
            )
          : nothing
      }
      ${addMenu(
        "Add an option",
        [
          ...targets
            .filter((target) => !shown.includes(target))
            .map((target) => ({ value: target.key, label: target.title })),
          { value: "*", label: "Other options (YAML)" },
        ],
        (picked) => {
          const target = targets.find((t) => t.key === picked);
          this.pending.add(target ? key(target) : other);
          const start = target && startOf(this.node, target);
          if (target && start !== undefined) {
            put({ ...item, set: setTarget(set, target, start) });
          }
          this.requestUpdate();
        },
        "Add an option",
      )}`;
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
    const given = field.selector === LINE_SELECTOR && !hasReference(own) ? toRows(own) : own;
    // A toggle such as "Show subtitle" has no value of its own.
    const theme = field.addOns && !hasReference(own);
    const value =
      theme || ("boolean" in (field.selector ?? {}) && own === undefined)
        ? fieldValue(set, field, block)
        : given;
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
customElements.define("tgs-when-editor", WhenEditor);
