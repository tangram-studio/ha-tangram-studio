import { css, html, nothing, type PropertyValues } from "lit";
import { isNode, type Node } from "../schema/check";
import { isMaker } from "../schema/found";
import { COMPONENT_LEVEL } from "../schema/components";
import { CHILDREN, nounOf, partLabel, typeOfPart, type Children } from "./parts-model";
import { starter } from "../studio/draft";
import {
  TABS,
  TAB_LABELS,
  fieldValue,
  isPseudo,
  optionGroups,
  withField,
  type OptionGroup,
  type Tab,
} from "./component-form";
import { dropped, moved, replaced } from "./conditions-model";
import "./conditions-editor";
import "./features-editor";
import { transfer, type DropDetail } from "./drag";
import { FormElement } from "./form-element";
import { asYaml, type Field } from "./forms";
import "./menu-editor";
import "./rows-from-editor";
import { mapSwitch } from "./map-editor";
import { mappable } from "./map-model";
import { isMap } from "../ha/maps";
import { registry } from "../tangram/registry-client";
import { themeChoices, type ThemeChoice } from "../tangram/themes";
import { MENU_ENTRIES } from "./menu-editor";

// The options of one component, and of the components in it, without the Studio: for the card
// editors on a dashboard. The Studio shows the same groups and tabs, with parameters beside them.

type Change = CustomEvent<{ value: unknown }>;

const styles = css`
  [role="tablist"] {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 4px 0 12px;
  }
  [role="tab"][aria-selected="true"] {
    border-color: var(--primary-color);
    background: color-mix(in srgb, var(--primary-color) 14%, transparent);
    font-weight: 600;
  }
  details {
    margin: 8px 0;
  }
  summary {
    padding: 8px 0;
    cursor: pointer;
    font-weight: 500;
  }
  h3 {
    font-size: 14px;
    margin: 16px 0 4px;
  }
  .option {
    margin: 4px 0;
  }
  .add {
    display: flex;
    gap: 4px;
  }
  .add select {
    flex: 1;
  }
`;

/** The options of one component, in tabs. `value-changed` has the component as it now is. */
export class PartEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    type: { attribute: false },
    top: { attribute: false },
    given: { attribute: false },
    tab: { state: true },
  };
  /** When the value says none. */
  declare type: string | undefined;
  /** A card of its own: where it is shown is Home Assistant's, in the card's Visibility tab. */
  declare top: boolean | undefined;
  /** Its entity is chosen for it, as the rows of a filter's: there is none to set. */
  declare given: boolean | undefined;
  declare tab: Tab;

  static override styles = [...FormElement.styles, styles];

  constructor() {
    super();
    this.tab = "general";
    // A card of its own holds every list inside it, so a part can move from one to another.
    this.addEventListener("tgs-drop", (event) => {
      if (!this.top) return;
      const { from, to } = (event as CustomEvent<DropDetail>).detail;
      event.stopPropagation();
      this.emit(transfer(this.value, from, to));
    });
  }

  /** Drags inside it end here, when it is a card of its own. */
  get dragRoot(): boolean {
    return this.top === true;
  }

  protected override reset(): void {
    this.tab = "general";
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has("type") && changed.get("type") !== undefined) this.tab = "general";
  }

  private get node(): Node {
    return isNode(this.value) ? this.value : {};
  }

  /** Its own entity, or the one it shows by default, its holder's. */
  private get own(): string | undefined {
    const { entity } = this.node;
    return typeof entity === "string" && entity ? entity : this.entity;
  }

  /** The themes its `theme` can name. */
  private get themes(): ThemeChoice[] {
    return themeChoices(this.hass, registry.current);
  }

  private groups(type: string): OptionGroup[] {
    return optionGroups(type, this.own, this.themes).map((group) =>
      this.top && group.tab === "conditions"
        ? { ...group, fields: group.fields.filter(({ name }) => name !== "visibility") }
        : this.given
          ? { ...group, fields: group.fields.filter(({ name }) => name !== "entity") }
          : group,
    );
  }

  override render() {
    const type = typeof this.node.type === "string" ? this.node.type : this.type;
    if (!type || !Object.hasOwn(COMPONENT_LEVEL, type)) {
      return this.yaml(this.value, (next) => this.emit(next));
    }
    const groups = this.groups(type);
    const children = CHILDREN[type] ?? [];
    const tabs = TABS.filter(
      (tab) => groups.some((g) => g.tab === tab) || (tab === "general" && children.length),
    );
    const tab = tabs.includes(this.tab) ? this.tab : tabs[0]!;
    const shown = groups.filter((group) => group.tab === tab);
    return html`<div role="tablist" aria-label="Options">
        ${tabs.map(
          (one) =>
            html`<button role="tab" aria-selected=${one === tab} @click=${() => (this.tab = one)}>
              ${TAB_LABELS[one]}
            </button>`,
        )}
      </div>
      ${shown.map((group, index) =>
        index === 0
          ? this.group(type, group)
          : html`<details>
              <summary>${group.title}</summary>
              ${this.group(type, group)}
            </details>`,
      )}
      ${tab === "general" ? children.map((list) => this.partsOf(list)) : nothing}`;
  }

  private group(type: string, group: OptionGroup) {
    const { node } = this;
    const { block } = group;
    const holder = block ? node[block] : node;
    const toggled = block !== undefined && group.fields.some((field) => isPseudo(field, block));
    const off = toggled && !isNode(holder);
    const entries = block === "menu" ? (MENU_ENTRIES as readonly string[]) : [];
    const fields = (off ? group.fields.filter((f) => isPseudo(f, block)) : group.fields).filter(
      ({ name }) => !entries.includes(name),
    );
    return html`${fields.map((field) => this.option(type, field, block))}
    ${block === "menu" && !off ? this.menu() : nothing}`;
  }

  private option(type: string, field: Field, block: string | undefined) {
    const { node } = this;
    if (!block && field.name === "visibility") return this.visibility();
    if (!block && field.name === "when") return this.when(type);
    const holder = block ? node[block] : node;
    const raw = isPseudo(field, block) || !isNode(holder) ? undefined : holder[field.name];
    const set = (value: unknown) => this.emit(withField(node, plain, value, block));
    const plain: Field = { ...field, selector: { object: {} } };
    if (!block && field.name === "features") {
      return html`<tgs-features-editor
        .hass=${this.hass}
        .value=${raw}
        .entity=${this.own}
        .area=${typeof node.area === "string" && node.area ? node.area : undefined}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          set(event.detail.value);
        }}
      ></tgs-features-editor>`;
    }
    if (!block && isMaker(field.name)) {
      return html`<tgs-rows-from-editor
        .hass=${this.hass}
        .maker=${field.name}
        .value=${raw}
        .path=${[...this.path, field.name]}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          set(event.detail.value);
        }}
      ></tgs-rows-from-editor>`;
    }
    if (isMap(raw) && mappable(field)) {
      return html`<tgs-map-editor
        .hass=${this.hass}
        .value=${raw}
        .field=${field}
        .entity=${this.own}
        .path=${[...this.path, ...(block ? [block] : []), field.name]}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          set(event.detail.value);
        }}
      ></tgs-map-editor>`;
    }
    const special = asYaml(field, raw);
    const shown: Field = special ? plain : field;
    return html`<div class="option">
      ${this.form(shown, special ? raw : fieldValue(node, field, block), (value) =>
        this.emit(withField(node, shown, value, block)),
      )}
      ${isPseudo(field, block) ? nothing : mapSwitch(field, raw, set)}
    </div>`;
  }

  private put(key: string, value: unknown): void {
    const next: Node = { ...this.node, [key]: value };
    if (value == null || (Array.isArray(value) && value.length === 0)) delete next[key];
    this.emit(next);
  }

  private visibility() {
    return html`<h3>Shown only while</h3>
      <tgs-conditions-editor
        .hass=${this.hass}
        .value=${this.node.visibility}
        .entity=${this.own}
        .path=${[...this.path, "visibility"]}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          this.put("visibility", event.detail.value);
        }}
      ></tgs-conditions-editor>`;
  }

  private when(type: string) {
    return html`<h3>Options that change while conditions hold</h3>
      <tgs-when-editor
        .hass=${this.hass}
        .value=${this.node.when}
        .entity=${this.own}
        .path=${[...this.path, "when"]}
        .node=${{ ...this.node, type }}
        .groups=${optionGroups(type, this.own, this.themes)}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          this.put("when", event.detail.value);
        }}
      ></tgs-when-editor>`;
  }

  private menu() {
    return html`<tgs-menu-editor
      .hass=${this.hass}
      .value=${this.node.menu}
      .entity=${this.own}
      .path=${[...this.path, "menu"]}
      @value-changed=${(event: Change) => {
        event.stopPropagation();
        this.put("menu", event.detail.value);
      }}
    ></tgs-menu-editor>`;
  }

  private partsOf(list: Children) {
    return html`<h3>${list.title}</h3>
      <tgs-parts-editor
        .hass=${this.hass}
        .value=${this.node[list.key]}
        .entity=${this.own}
        .accepts=${list.accepts}
        .implied=${list.implied}
        .path=${[...this.path, list.key]}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          this.put(list.key, event.detail.value);
        }}
      ></tgs-parts-editor>`;
  }
}
customElements.define("tgs-part-editor", PartEditor);

/** A list of parts, such as sub-buttons, rows or badges: add, open, move and remove each. */
export class PartsEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    accepts: { attribute: false },
    implied: { attribute: false },
    open: { state: true },
  };
  declare accepts: readonly string[];
  /** The type its items need not write. */
  declare implied: string | undefined;
  declare open: number | undefined;

  static override styles = [...FormElement.styles, styles];

  constructor() {
    super();
    this.accepts = [];
  }

  protected override reset(): void {
    this.open = undefined;
  }

  override render() {
    const { value } = this;
    if (value !== undefined && !Array.isArray(value)) {
      return this.yaml(value, (next) => this.emit(next));
    }
    const items = (value ?? []) as unknown[];
    // Where cards go, an instance of a card tangram can go too.
    const offered = this.accepts.includes("button") ? [...this.accepts, "tangram"] : this.accepts;
    const kind = JSON.stringify([this.accepts, this.implied ?? null]);
    return html`<div .dragList=${{ path: this.path, kind }}>
        ${items.map((item, index) => this.item(items, item, index))}
      </div>
      <div class="add">
        ${
          offered.length > 1
            ? html`<select
                aria-label="Add"
                @change=${(event: Event) => {
                  const select = event.target as HTMLSelectElement;
                  if (select.value) this.add(items, select.value);
                  select.value = "";
                }}
              >
                <option value="" selected>Add…</option>
                ${offered.map((type) => html`<option value=${type}>${nounOf(type)}</option>`)}
              </select>`
            : html`<button class="wide" @click=${() => this.add(items, this.accepts[0]!)}>
                <ha-icon icon="mdi:plus"></ha-icon>Add ${nounOf(this.accepts[0] ?? "")}
              </button>`
        }
      </div>`;
  }

  private add(items: unknown[], type: string): void {
    if (type === "tangram") {
      this.open = items.length;
      this.emit([...items, { type: "tangram", tangram: "" }]);
      return;
    }
    const part = starter(type, this.entity);
    // A sub-button takes its holder's entity unless it names one.
    if (type === "sub_button") delete part.entity;
    if (type === this.implied) delete part.type;
    this.open = items.length;
    this.emit([...items, part]);
  }

  private item(items: unknown[], item: unknown, index: number) {
    const open = this.open === index;
    const type = typeOfPart(item, this.implied);
    return html`<div class="card" data-drag-item>
      <div class="head">
        ${this.dragHandle()}
        <button
          class="toggle"
          aria-expanded=${open}
          @click=${() => (this.open = open ? undefined : index)}
        >
          ${partLabel(item, this.hass, this.implied)}
        </button>
        ${this.arrows(
          index,
          items.length,
          (by) => {
            this.open = open ? index + by : this.open;
            this.emit(moved(items, index, by));
          },
          () => {
            this.open = undefined;
            this.emit(dropped(items, index));
          },
        )}
      </div>
      ${
        open
          ? html`<div class="body">
              ${
                isNode(item) && item.type === "tangram"
                  ? html`<tangram-card-editor
                      .hass=${this.hass}
                      .config=${item}
                      @config-changed=${(event: CustomEvent<{ config: unknown }>) => {
                        event.stopPropagation();
                        this.emit(replaced(items, index, event.detail.config));
                      }}
                    ></tangram-card-editor>`
                  : type
                    ? html`<tgs-part-editor
                        .hass=${this.hass}
                        .value=${item}
                        .type=${type}
                        .entity=${this.entity}
                        .path=${[...this.path, index]}
                        @value-changed=${(event: Change) => {
                          event.stopPropagation();
                          this.emit(replaced(items, index, event.detail.value));
                        }}
                      ></tgs-part-editor>`
                    : this.yaml(item, (next) => this.emit(replaced(items, index, next)))
              }
              ${type || (isNode(item) && item.type === "tangram") ? this.yamlOf(items, item, index) : nothing}
            </div>`
          : nothing
      }
    </div>`;
  }

  /** Everything at once, as YAML, for what the form does not cover. */
  private yamlOf(items: unknown[], item: unknown, index: number) {
    return html`<details>
      <summary>YAML</summary>
      ${this.yaml(item, (next) => this.emit(replaced(items, index, next)))}
    </details>`;
  }
}
customElements.define("tgs-parts-editor", PartsEditor);
