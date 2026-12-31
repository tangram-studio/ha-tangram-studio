import { define } from "../define";
import { css, html, nothing, type PropertyValues } from "lit";
import { isNode, isTemplate, type Node } from "../schema/check";
import { COMPONENT_LEVEL, liveSourceSchema } from "../schema/components";
import { helpText } from "../schema/help";
import { entitiesThatFit } from "../ha/entity-filter";
import { FOUND, isLive, takesEntity } from "../schema/found";
import { repeatWords } from "./filter-model";
import {
  CHILDREN,
  ICONS,
  kindName,
  nounOf,
  partRow,
  typeOfPart,
  type Children,
} from "./parts-model";
import * as d from "../studio/draft";
import { filterFor, liveKind, starter, type Path } from "../studio/draft";
import {
  PLACE,
  SPOT,
  TABS,
  TAB_LABELS,
  fieldValue,
  isPseudo,
  optionGroups,
  paramFor,
  withField,
  type OptionGroup,
  type Tab,
} from "./component-form";
import { dropped, moved, replaced } from "./conditions-model";
import "./conditions-editor";
import "./features-editor";
import { transfer, type DropDetail } from "./drag";
import { FormElement } from "./form-element";
import { addMenu, listHead, panel, segments, type Listed } from "../studio/ui";
import type { Field } from "./forms";
import { amongSubs, CONTROLS, JOINED } from "./option-layout";
import { cssBox, optionsPanel, type Added, type Box, type Extra, type Host } from "./options-panel";
import { listControl, optionRow } from "./rows";
import "./menu-editor";
import "./part-look";
import { hasPlace } from "./place-editor";
import "./repeat-editor";
import { kindsOf } from "./kinds";
import "./value-editors";
import { isMap } from "../ha/maps";
import { registry } from "../tangram/registry-client";
import { themeChoices, type ThemeChoice } from "../tangram/themes";

// The options of one component, and of the components in it, without the Studio: for the card
// editors on a dashboard. The Studio shows the same groups and tabs, with parameters beside them.

type Change = CustomEvent<{ value: unknown }>;

/** The options of one component, in tabs. `value-changed` has the component as it now is. */
export class PartEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    type: { attribute: false },
    top: { attribute: false },
    given: { attribute: false },
    last: { attribute: false },
    tab: { state: true },
    unfolded: { state: true },
    boxes: { state: true },
  };
  /** When the value says none. */
  declare type: string | undefined;
  /** A card of its own: where it is shown is Home Assistant's, in the card's Visibility tab. */
  declare top: boolean | undefined;
  /** Its entity is chosen for it, as the rows of a filter's: there is none to set. */
  declare given: boolean | undefined;
  /** The last box of its first tab: what repeats it. */
  declare last: Box | undefined;
  declare tab: Tab;
  /** The blocks that are open. */
  declare unfolded: readonly string[];
  /** Which lines a box lists, where that is not the usual ones. */
  declare boxes: Readonly<Record<string, Listed>>;

  static override styles = [
    ...FormElement.styles,
    css`
      .room {
        container-type: inline-size;
      }
    `,
  ];

  constructor() {
    super();
    this.tab = "general";
    this.unfolded = [];
    this.boxes = {};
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
    this.unfolded = [];
    this.boxes = {};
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
    const entity = this.links ? this.links.resolve(this.node.entity, this.path) : this.node.entity;
    return typeof entity === "string" && entity ? entity : this.entity;
  }

  /** The themes its `theme` can name. */
  private get themes(): ThemeChoice[] {
    return themeChoices(this.hass, registry.current);
  }

  private groups(type: string): OptionGroup[] {
    return optionGroups(type, this.own, this.themes).map((group) =>
      this.top && group.title === "Conditions"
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
    // What a card is made of has a box each, first; the small parts of a button are among its controls.
    const small = groups.some(({ block }) => block === "slider");
    const lists = tab === "general" ? children : [];
    return html`${segments(
        "Options",
        tabs.map((one) => ({ value: one, label: TAB_LABELS[one] })),
        tab,
        (one) => (this.tab = one),
      )}
      <div class="room">
        ${optionsPanel(this.host(type), tab, shown, {
          before: small ? [] : lists.map((list) => this.boxOf(list)),
          ...(small && { added: { [CONTROLS]: lists.map((list) => this.lineOf(list)) } }),
          ...(this.last && tab === tabs[0] && { after: [this.last] }),
        })}
        ${
          tab === "look"
            ? html`<tgs-part-look
                  .hass=${this.hass}
                  .links=${this.links}
                  .value=${this.node}
                  .type=${type}
                  .path=${this.path}
                  @value-changed=${(event: Change) => {
                    event.stopPropagation();
                    this.emit(event.detail.value);
                  }}
                ></tgs-part-look>
                ${cssBox(this.host(type), shown)}`
            : nothing
        }
      </div>`;
  }

  private host(type: string): Host {
    const { node } = this;
    return {
      listedIn: (title) => this.boxes[title],
      list: (title, listed) => (this.boxes = { ...this.boxes, [title]: listed }),
      kept: new Set(),
      type,
      node,
      resolved: { ...node, type },
      around: { entity: this.own, stacked: false, small: amongSubs(this.path) },
      row: (field, block, extra) => this.option(type, field, block, extra),
      clear: (field, block) => this.leaveOut(field, block),
      switch: (field, block, on) => this.emit(withField(node, field, on, block)),
      isOpen: (key) => this.unfolded.includes(key),
      setOpen: (key, open) => {
        const others = this.unfolded.filter((one) => one !== key);
        this.unfolded = open ? [...others, key] : others;
      },
      entries: () => this.menu(),
    };
  }

  private leaveOut(field: Field, block: string | undefined): void {
    const { node } = this;
    if (block) return this.emit(withField(node, field, undefined, block));
    const next = { ...node };
    for (const name of JOINED[field.name]?.parts ?? [field.name]) delete next[name];
    this.emit(next);
  }

  private option(type: string, field: Field, block: string | undefined, extra: Extra) {
    const { node } = this;
    const { set: own, ...line } = extra;
    const shown = { ...line, classes: own ? "set" : "" };
    if (!block && field.name === "visibility") return this.visibility();
    if (!block && field.name === "when") return this.when(type);
    const joined = block ? undefined : JOINED[field.name];
    if (joined) {
      return this.linked(
        [field.name],
        undefined,
        field,
        joined.read(node),
        (value) => this.emit(joined.write(node, String(value ?? extra.usual?.value))),
        joined.about,
        undefined,
        undefined,
        shown,
      );
    }
    const holder = block ? node[block] : node;
    const raw = isPseudo(field, block) || !isNode(holder) ? undefined : holder[field.name];
    const set = (value: unknown) => this.emit(withField(node, field, value, block));
    const pseudo = isPseudo(field, block);
    const path: Path = block ? [block, field.name] : [field.name];
    return this.linked(
      path,
      pseudo ? undefined : paramFor(field, raw),
      field,
      raw !== undefined && (isTemplate(raw) || isMap(raw) || isNode(raw))
        ? raw
        : fieldValue(node, field, block),
      set,
      helpText(type, field.name, block),
      raw,
      pseudo ? undefined : kindsOf(field, raw, set),
      shown,
    );
  }

  protected override get ownArea(): string | undefined {
    const { area } = this.node;
    return typeof area === "string" && area ? area : undefined;
  }

  private put(key: string, value: unknown): void {
    const next: Node = { ...this.node, [key]: value };
    if (value == null || (Array.isArray(value) && value.length === 0)) delete next[key];
    this.emit(next);
  }

  private visibility() {
    return html`${listHead("Conditions", undefined, nothing)}
      <tgs-conditions-editor
        .hass=${this.hass}
        .links=${this.links}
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
    return html`<p class="dim">
        Other options while something holds, such as on a narrow card or while it is on.
      </p>
      <tgs-when-editor
        .hass=${this.hass}
        .links=${this.links}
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
      .links=${this.links}
      .value=${this.node.menu}
      .entity=${this.own}
      .path=${[...this.path, "menu"]}
      @value-changed=${(event: Change) => {
        event.stopPropagation();
        this.put("menu", event.detail.value);
      }}
    ></tgs-menu-editor>`;
  }

  /** A list of the parts in it, as a box. */
  private boxOf(list: Children): Box {
    const now = this.node[list.key];
    const count = Array.isArray(now) ? now.length : 0;
    return {
      title: list.title,
      said: count ? String(count) : "None",
      open: true,
      content: () => this.partsOf(list),
    };
  }

  /** The same as a line, where they are small beside the rest. */
  private lineOf(list: Children): Added {
    const now = this.node[list.key];
    const count = Array.isArray(now) ? now.length : 0;
    const key = `list:${list.key}`;
    const content = html`<div class="option row whole on-card ${count ? "set" : ""}">
      <div class="control" role="group" aria-label=${list.title}>
        <tgs-fold-row
          .name=${list.title}
          .said=${count ? String(count) : "None"}
          .open=${this.unfolded.includes(key)}
          .content=${() => this.partsOf(list)}
          @fold-toggled=${(event: CustomEvent<boolean>) => {
            event.stopPropagation();
            const others = this.unfolded.filter((one) => one !== key);
            this.unfolded = event.detail ? [...others, key] : others;
          }}
        ></tgs-fold-row>
      </div>
      <span class="end"></span>
    </div>`;
    return { content, set: count > 0 };
  }

  private partsOf(list: Children) {
    return html`<tgs-parts-editor
      .hass=${this.hass}
      .links=${this.links}
      .value=${this.node[list.key]}
      .entity=${this.own}
      .accepts=${list.accepts}
      .implied=${list.implied}
      .stands=${list.key === "elements" ? ((this.node.type ?? this.type) === "picture" ? "picture" : "canvas") : undefined}
      .path=${[...this.path, list.key]}
      @value-changed=${(event: Change) => {
        event.stopPropagation();
        this.put(list.key, event.detail.value);
      }}
    ></tgs-parts-editor>`;
  }
}
define("tgs-part-editor", PartEditor);

/** A list of parts, such as sub-buttons, rows or badges: add, open, move and remove each. */
export class PartsEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    accepts: { attribute: false },
    implied: { attribute: false },
    heading: { attribute: false },
    about: { attribute: false },
    sized: { attribute: false },
    stands: { attribute: false },
    alone: { attribute: false },
    fixed: { attribute: false },
    open: { state: true },
  };
  declare accepts: readonly string[];
  /** The type its items need not write. */
  declare implied: string | undefined;
  /** Its title, and what it is for. */
  declare heading: string | undefined;
  declare about: string | undefined;
  /** One part in place of another: there is none to add, and it is at `path` itself. */
  declare alone: boolean | undefined;
  /** What is around the list repeats already: its parts cannot. */
  declare fixed: boolean | undefined;
  /** They are the cards of a section, so each says how much room it takes. */
  declare sized: boolean | undefined;
  /** They stand where they are put: on a canvas, or over a picture. */
  declare stands: "canvas" | "picture" | undefined;
  declare open: number | undefined;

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
    const heading = this.heading ?? "Parts";
    const add = this.alone
      ? nothing
      : offered.length > 1
        ? addMenu(
            `Add to ${heading.toLowerCase()}`,
            offered.map((type) => ({ value: type, label: kindName(type), icon: ICONS[type] })),
            (type) => this.add(items, type),
          )
        : html`<ha-button
            size="s"
            appearance="plain"
            aria-label=${`Add ${nounOf(this.accepts[0] ?? "")}`}
            @click=${() => this.add(items, this.accepts[0]!)}
          >
            <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add
          </ha-button>`;
    // In a box, whose title it has, what adds to it is at its end.
    const boxed = this.heading === undefined;
    return html`${boxed ? nothing : listHead(heading, this.about, add)}
      <div .dragList=${{ path: this.path, kind }}>
        ${items.map((item, index) => this.item(items, item, index))}
      </div>
      ${boxed && !this.alone ? html`<div class="add">${add}</div>` : nothing}`;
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
    const at: Path = this.alone ? this.path : [...this.path, index];
    const open = this.open === index;
    const live = isLive(item);
    // The part a filter repeats is what is edited; what repeats it is its last line.
    const part: unknown = live ? item.render : item;
    const set = (next: unknown) =>
      this.emit(replaced(items, index, live ? { ...item, render: next } : next));
    const inside: Path = live ? [...at, "render"] : at;
    const found = live && item.$each.filter !== undefined;
    const finds = found ? (typeof item.as === "string" ? item.as : FOUND) : undefined;
    const entity = found ? this.sample(item.$each.filter) : this.entity;
    const type = typeOfPart(part, this.implied);
    const row = partRow(Array.isArray(part) ? part[0] : part, this.hass, this.implied);
    if (live)
      row.about = [row.about, `for ${repeatWords(item.$each, this.hass)}`]
        .filter(Boolean)
        .join(" · ");
    const repeats = this.alone || !isNode(item) ? nothing : this.repeat(items, item, index);
    const said = live ? `For ${repeatWords(item.$each, this.hass)}` : "Drawn once";
    const last = repeats === nothing ? nothing : panel("Repeat", repeats, { said });
    return html`<div class="card" ?data-drag-item=${!this.alone}>
      <div class="head">
        ${this.alone ? nothing : this.dragHandle()}
        <button
          class="toggle"
          aria-expanded=${open}
          @click=${() => (this.open = open ? undefined : index)}
        >
          ${this.words(html`<ha-icon icon=${row.icon}></ha-icon>`, row.title, row.about)}
        </button>
        ${
          this.alone
            ? nothing
            : this.rowMenu(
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
                () => {
                  this.open = undefined;
                  this.emit(items.toSpliced(index, 0, item));
                },
              )
        }
      </div>
      ${
        open
          ? html`<div class="body">
              ${
                Array.isArray(part)
                  ? html`<tgs-parts-editor
                        .hass=${this.hass}
                        .links=${this.links}
                        .value=${part}
                        .heading=${"Each time"}
                        .entity=${entity}
                        .accepts=${this.accepts}
                        .implied=${this.implied}
                        .path=${inside}
                        .fixed=${true}
                        .stands=${this.stands}
                        @value-changed=${(event: Change) => {
                          event.stopPropagation();
                          set(event.detail.value);
                        }}
                      ></tgs-parts-editor>
                      ${last}`
                  : isNode(part) && part.type === "tangram"
                    ? html`<tangram-card-editor
                          .hass=${this.hass}
                          .config=${part}
                          .nested=${true}
                          .finds=${finds}
                          .entity=${entity}
                          .links=${this.links}
                          .path=${inside}
                          .accepts=${this.accepts}
                          @config-changed=${(event: CustomEvent<{ config: unknown }>) => {
                            event.stopPropagation();
                            set(event.detail.config);
                          }}
                        ></tangram-card-editor>
                        ${last}`
                    : type
                      ? html`<tgs-part-editor
                          .hass=${this.hass}
                          .links=${this.links}
                          .value=${part}
                          .type=${type}
                          .given=${found && takesEntity(type)}
                          .last=${
                            repeats === nothing
                              ? undefined
                              : {
                                  title: "Repeat",
                                  said,
                                  own: live ? 1 : 0,
                                  content: () => repeats,
                                }
                          }
                          .entity=${entity}
                          .path=${inside}
                          @value-changed=${(event: Change) => {
                            event.stopPropagation();
                            set(event.detail.value);
                          }}
                        ></tgs-part-editor>`
                      : this.yaml(item, (next) => this.emit(replaced(items, index, next)))
              }
              ${this.sized && isNode(part) ? this.size(part, inside, set) : nothing}
              ${this.stands && isNode(part) ? this.spot(part, inside, set) : nothing}
            </div>`
          : nothing
      }
    </div>`;
  }

  /** An entity the filter finds, for the options that depend on one. */
  private sample(filter: unknown): string | undefined {
    const parsed = liveSourceSchema.safeParse({
      filter: this.links ? this.links.resolve(filter) : filter,
    });
    return parsed.success && parsed.data.filter
      ? entitiesThatFit(this.hass, parsed.data.filter)[0]?.entity_id
      : undefined;
  }

  /** The part a filter repeated, with the entity it found first in the place of the item. */
  private once(item: Node): unknown {
    const at = [String(this.path.at(-1) ?? "cards"), 0];
    const draft = d.unwrap(
      { render: { [at[0]!]: [item] } },
      at,
      isLive(item) && item.$each.filter !== undefined ? this.sample(item.$each.filter) : undefined,
    );
    return d.getAt(draft.render, at);
  }

  /** How often a part is drawn: once, or for each entity that fits a filter, area or floor. */
  private repeat(items: unknown[], item: Node, index: number) {
    if (this.fixed) return nothing;
    const kind = liveKind(item);
    const at = [...this.path, index];
    const put = (next: unknown) => this.emit(replaced(items, index, next));
    return html`${optionRow({
      name: "Drawn",
      about: "Draws it once for each entity that fits a filter, each area or each floor.",
      control: listControl(
        "Drawn",
        [
          { value: "filter", label: "For each entity that fits" },
          { value: "areas", label: "For each area" },
          { value: "floors", label: "For each floor" },
          ...((this.path.at(-1) === "rows" &&
            ((kind ? (item.render as Node) : item).type ?? this.implied) === "row") ||
          kind === "attribute"
            ? [{ value: "attribute", label: "For each item of an attribute" }]
            : []),
        ],
        kind,
        (to) => {
          const part = kind ? (item.render as Node) : item;
          if (to === undefined) return put(this.once(item));
          const source =
            to === "filter"
              ? filterFor(part)
              : to === "attribute"
                ? { entity: "", attribute: "" }
                : { [to as string]: {} };
          const takes = to === "filter" && takesEntity(part.type ?? this.implied);
          put({ $each: source, render: takes ? d.setAt(part, ["entity"], undefined) : part });
        },
        "Once",
      ),
    })}
    ${
      kind
        ? html`<tgs-repeat-editor
            .hass=${this.hass}
            .value=${item}
            .implied=${this.implied}
            .links=${this.links}
            .path=${at}
            @value-changed=${(event: Change) => {
              event.stopPropagation();
              put(event.detail.value);
            }}
          ></tgs-repeat-editor>`
        : nothing
    }`;
  }

  private spot(item: Node, path: Path, set: (item: unknown) => void) {
    return panel(
      SPOT.title,
      html`<tgs-place-editor
        .hass=${this.hass}
        .value=${item}
        .links=${this.links}
        .over=${this.stands === "picture"}
        .path=${path}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          set(event.detail.value);
        }}
      ></tgs-place-editor>`,
      { icon: "mdi:arrow-all", said: hasPlace(item) ? "Set" : undefined },
    );
  }

  private size(item: Node, path: Path, set: (item: unknown) => void) {
    return panel(
      PLACE.title,
      html`<tgs-size-editor
        .hass=${this.hass}
        .value=${item}
        .path=${path}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          set(event.detail.value);
        }}
      ></tgs-size-editor>`,
      { icon: "mdi:resize", said: isNode(item.grid_options) ? "Set" : undefined },
    );
  }
}
define("tgs-parts-editor", PartsEditor);
