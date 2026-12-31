import { NEW_CARD } from "./parts-model";
import { define } from "../define";
import { css, html, nothing } from "lit";
import { isNode, type Node } from "../schema/check";
import { helpText } from "../schema/help";
import { hasReference, isAround, isGiven, type Path } from "../studio/draft";
import { loadHaEditor } from "../ha/adapters/ha-editors";
import { addMenu, iconButton, listHead, optionClass, panel, setCount } from "../studio/ui";
import { PLACE, paramFor, withField } from "./component-form";
import { dropped, moved, replaced } from "./conditions-model";
import { transfer, type DropDetail } from "./drag";
import { FormElement } from "./form-element";
import { labelFor, type Field } from "./forms";
import {
  LINE_KINDS,
  LINE_LABELS,
  labelOfItem,
  LINE_OPTIONS,
  TIME_FORMATS,
  asItemKind,
  itemsOfLine,
  kindOfItem,
  lineOfItems,
  optionOfItem,
  placeInItem,
  withItemOption,
  type LineKind,
} from "./lines";
import { COMBINED } from "../schema/components";
import { repeatWords } from "./filter-model";
import "./own-action";
import "./css-editor";
import "./map-editor";
import "./repeat-editor";
import { statesOf } from "./map-model";
import { fromPairs, pairRows, sidesOf, withSide, SIDES } from "./small-model";
import { kindOfPlace, placesIn, placesOfAction, restored, type Place } from "./mixed-model";
import {
  choiceControl,
  help,
  lineControl,
  listControl,
  optionRow,
  textControl,
  type Usual,
} from "./rows";
import "./several";
import { sizeLine, sizeOf } from "./size";
import { label, optionLine, valueEditor } from "./values";

// The editors of what Home Assistant's forms have no field for. Each edits one value, and is drawn
// by `valueEditor` (values.ts) wherever such a value is.

type Change = CustomEvent<{ value: unknown }>;

const TEXT: Field["selector"] = { text: {} };

// --- a line of text ------------------------------------------------------------------------------

const ITEM_ICONS: Record<LineKind, string> = {
  text: "mdi:format-text",
  state: "mdi:information-outline",
  attribute: "mdi:tag-outline",
  name: "mdi:label-outline",
  device: "mdi:devices",
  last_changed: "mdi:clock-outline",
  last_updated: "mdi:clock-check-outline",
  count: "mdi:counter",
  combine: "mdi:sigma",
  area: "mdi:sofa-outline",
  floor: "mdi:floor-plan",
  temperature: "mdi:thermometer",
  map: "mdi:swap-horizontal",
  template: "mdi:code-braces",
};

/** The words of a line that is typed text, or empty; undefined where it has anything else. */
function typedWords(value: unknown, items: readonly unknown[]): string | undefined {
  if (!items.length) return "";
  const [item] = items;
  const only = items.length === 1 && !Array.isArray(value) && isNode(item);
  return only && Object.keys(item).length === 1 && typeof item.text === "string"
    ? item.text
    : undefined;
}

/** A line of text, as the items it shows one after the other. */
class LineEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    heading: { attribute: false },
    about: { attribute: false },
    usual: {},
    none: { type: Boolean },
    open: { state: true },
  };
  declare heading: string;
  declare about: string | undefined;
  /** What it says while it is left out, and whether it can say nothing at all. */
  declare usual: string;
  declare none: boolean;
  declare open: number | undefined;

  readonly dragRoot = true;

  constructor() {
    super();
    this.heading = "Text";
    this.usual = "";
    this.none = false;
    this.addEventListener("tgs-drop", (event) => {
      const { from, to } = (event as CustomEvent<DropDetail>).detail;
      event.stopPropagation();
      this.open = undefined;
      this.put(transfer(itemsOfLine(this.value), from, to));
    });
  }

  protected override reset(): void {
    this.open = undefined;
  }

  /** So that the row it stands in is not lit whole while one of its items is open. */
  protected override updated(): void {
    this.toggleAttribute("opened", this.open !== undefined);
  }

  private put(items: readonly unknown[]): void {
    this.emit(lineOfItems(items));
  }

  override render() {
    const { value, heading, about } = this;
    const items = itemsOfLine(value);
    const words = typedWords(value, items);
    const more = [
      ...LINE_KINDS.map((kind) => ({
        value: kind as string,
        label: LINE_LABELS[kind],
        icon: ITEM_ICONS[kind],
      })),
      ...(this.none && value !== false
        ? [{ value: "none", label: "Nothing", icon: "mdi:eye-off-outline" }]
        : []),
      ...(value !== undefined
        ? [{ value: "usual", label: `As usual: ${this.usual || "none"}`, icon: "mdi:restore" }]
        : []),
    ];
    const pick = (kind: string) => {
      this.open = undefined;
      if (kind === "none") return this.emit(false);
      if (kind === "usual") return this.emit(undefined);
      // Text that is typed is typed in the line itself.
      if (kind !== "text" || items.length) this.open = items.length;
      this.put([...items, asItemKind(undefined, kind as LineKind)]);
    };
    const name = html`<button
      class="name"
      type="button"
      tabindex="-1"
      title=${about ?? nothing}
      ?disabled=${!about}
      @click=${() => help(this.closest(".row"))}
    >
      ${heading}
    </button>`;
    return html`<div class="line-row">
        ${name}
        <div class="cell">
          ${
            words === undefined
              ? html`<span class="entry said" title=${this.saidAll(items)}
                  >${this.saidAll(items)}</span
                >`
              : textControl(
                  heading,
                  words,
                  (text) => this.emit(text ? { text } : undefined),
                  value === false ? "Nothing" : this.usual,
                )
          }
          ${addMenu(`Add to ${heading.toLowerCase()}`, more, pick, null)}
        </div>
      </div>
      ${
        words === undefined
          ? html`<div .dragList=${{ path: [], kind: "line" }}>
              ${items.map((item, index) => this.item(items, item, index))}
            </div>`
          : nothing
      }`;
  }

  /** Its items, one after the other, in words. */
  private saidAll(items: readonly unknown[]): string {
    return items
      .map((item) => {
        const kind = kindOfItem(item);
        if (!kind) return this.links?.words(item) ?? "Item";
        const said = this.said(item, kind);
        return kind === "text" && said
          ? said
          : [labelOfItem(item, kind), said]
              .filter(Boolean)
              .join(kind === "count" || kind === "combine" ? ": " : " ");
      })
      .join(" · ");
  }

  static override styles = [
    ...FormElement.styles,
    css`
      .line-row {
        display: grid;
        grid-template-columns: minmax(88px, 2fr) minmax(0, 3fr);
        gap: 0 8px;
        align-items: center;
        min-height: 44px;
      }
      .name {
        color: var(--tgs-name-color, inherit);
        overflow: hidden;
        text-overflow: ellipsis;
        opacity: 1;
      }
      .name:not(:disabled) {
        cursor: help;
      }
      .cell {
        position: relative;
        min-width: 0;
      }
      .cell > .entry {
        display: block;
        padding-inline-end: 32px;
        line-height: 34px;
        overflow: hidden;
        white-space: nowrap;
      }
      .cell > ha-dropdown > ha-icon-button {
        position: absolute;
        inset-block-start: 4px;
        inset-inline-end: 4px;
        --ha-icon-button-size: 28px;
        --mdc-icon-size: 18px;
      }
    `,
  ];

  private item(items: unknown[], item: unknown, index: number) {
    const open = this.open === index;
    const kind = kindOfItem(item);
    const at: Path = Array.isArray(this.value) ? [index] : [];
    return html`<div class="card" data-drag-item>
      <div class="head">
        ${this.dragHandle()}
        <button
          class="toggle"
          aria-expanded=${open}
          @click=${() => (this.open = open ? undefined : index)}
        >
          ${this.words(
            html`<ha-icon icon=${kind ? ITEM_ICONS[kind] : "mdi:repeat"}></ha-icon>`,
            kind ? labelOfItem(item, kind) : (this.links?.words(item) ?? "Item"),
            kind && this.said(item, kind),
          )}
        </button>
        ${this.rowMenu(
          index,
          items.length,
          (by) => {
            this.open = open ? index + by : this.open;
            this.put(moved(items, index, by));
          },
          () => {
            this.open = undefined;
            this.put(dropped(items, index));
          },
          () => {
            this.open = undefined;
            this.put(items.toSpliced(index, 0, item));
          },
        )}
      </div>
      ${
        open
          ? html`<div class="body">
              ${kind ? this.fields(items, item, kind, index, at) : this.other(items, item, index, at)}
            </div>`
          : nothing
      }
    </div>`;
  }

  /** What tells it from others of its kind. */
  private said(item: unknown, kind: LineKind): string {
    const words = (value: unknown): string =>
      value === undefined
        ? ""
        : hasReference(value)
          ? (this.links?.words(value) ?? "")
          : typeof value === "string"
            ? String(this.hass.states[value]?.attributes.friendly_name ?? value)
            : "";
    if (kind === "count" || kind === "combine")
      return repeatWords({ filter: (item as Node)[kind] }, this.links?.home() ?? this.hass).replace(
        /^each /,
        "",
      );
    if (kind === "area" || kind === "floor" || kind === "temperature") {
      const id = (item as Node)[kind];
      const from = kind === "floor" ? this.hass.floors : this.hass.areas;
      return typeof id === "string" ? (from?.[id]?.name ?? id) : words(id);
    }
    const own = ["text", "template", "attribute"].includes(kind) ? words((item as Node)[kind]) : "";
    const entity = words(optionOfItem(item, "entity"));
    return [own, entity && `of ${entity}`].filter(Boolean).join(" ");
  }

  /** What a list repeats, or a parameter gives. */
  private other(items: unknown[], item: unknown, index: number, at: Path) {
    const { links } = this;
    if (links && isAround(item)) return links.around([...this.path, ...at]);
    if (links && isGiven(item))
      return html`<div class="option">
        ${links.bound(item, "Item")}
        ${links.link([...this.path, ...at], { type: "text_line" }, item)}
      </div>`;
    return this.yaml(item, (next) => this.put(replaced(items, index, next)));
  }

  private fields(items: unknown[], item: unknown, kind: LineKind, index: number, at: Path) {
    const put = (next: unknown) => this.put(replaced(items, index, next));
    const option = (field: Field, helper?: string, usual?: Usual) => {
      const { name } = field;
      const place = placeInItem(item, name);
      const value = optionOfItem(item, name);
      // An item written by its name alone has no place yet for more than its entity.
      const can = isNode(item) || place === kind;
      return this.linked(
        [...at, place],
        can ? paramFor(field, value) : undefined,
        field,
        name === "italic" ? value === true : value,
        (next) => put(withItemOption(item, name, next)),
        helper,
        value,
        undefined,
        usual && { usual },
      );
    };
    const entity = optionOfItem(item, "entity");
    const given = this.links ? this.links.resolve(entity) : entity;
    const id = typeof given === "string" && given ? given : this.entity;
    const attribute: Field = {
      name: "attribute",
      selector: id ? { attribute: { entity_id: id } } : TEXT!,
    };
    const states: Field = {
      name: "map",
      title: "Words for each state",
      as: "pairs",
      selector: { object: {} },
      pairs: {
        key: "State",
        value: { name: "text", title: "Shows", selector: TEXT! },
        states: true,
      },
    };
    const FIELDS: Record<string, () => unknown> = {
      entity: () => option({ name: "entity", selector: { entity: {} } }, "Left empty, its own"),
      attribute: () =>
        kind === "combine"
          ? option(
              { ...attribute, selector: TEXT! },
              "Such as current_temperature; left empty, their states",
            )
          : option(attribute, kind === "map" ? "Left empty, the state is looked up" : undefined),
      format: () =>
        option({
          name: "format",
          title: "As a time",
          selector: {
            select: {
              mode: "dropdown",
              options: TIME_FORMATS.map((value) => ({ value, label: labelFor(value) })),
            },
          },
        }),
      to: () =>
        option(
          {
            name: "to",
            title: "Shows their",
            selector: {
              select: {
                mode: "dropdown",
                options: COMBINED.map((value) => ({ value, label: labelFor(value) })),
              },
            },
          },
          undefined,
          { words: "Average" },
        ),
      one: () =>
        option({ name: "one", title: "If just one", selector: TEXT! }, "Such as: 1 light on"),
      many: () =>
        option(
          { name: "many", title: "If more", selector: TEXT! },
          "Such as: lights on, after their number. {count} is the number, to put it elsewhere",
        ),
      none: () =>
        option({ name: "none", title: "If there are none", selector: TEXT! }, "Such as: All off"),
      default: () => option({ name: "default", title: "Any other state", selector: TEXT! }),
      prefix: () => option({ name: "prefix", title: "Text before it", selector: TEXT! }),
      suffix: () => option({ name: "suffix", title: "Text after it", selector: TEXT! }),
      italic: () => option({ name: "italic", selector: { boolean: {} } }),
    };
    const own =
      kind === "text"
        ? option({ name: "text", selector: TEXT! })
        : kind === "template"
          ? this.form(
              { name: "template", selector: { template: {} } },
              (item as Node).template,
              (next) => put(withItemOption(item, "template", next)),
            )
          : kind === "count" || kind === "combine"
            ? html`<tgs-repeat-editor
                .hass=${this.hass}
                .bare=${true}
                .value=${(item as Node)[kind]}
                .links=${this.links}
                .path=${[...this.path, ...at, kind]}
                @value-changed=${(event: CustomEvent<{ value: unknown }>) => {
                  event.stopPropagation();
                  put({ ...(item as Node), [kind]: event.detail.value });
                }}
              ></tgs-repeat-editor>`
            : kind === "area" || kind === "floor"
              ? option({ name: kind, selector: { [kind]: {} } })
              : kind === "temperature"
                ? option(
                    { name: kind, title: "Area", selector: { area: {} } },
                    "Its own sensor's, or else its thermostats' or its other sensors'",
                  )
                : kind === "attribute"
                  ? option(attribute)
                  : kind === "map"
                    ? this.form(
                        states,
                        (item as Node).map,
                        (next) => put(withItemOption(item, "map", next)),
                        undefined,
                        [...at, "map"],
                      )
                    : nothing;
    return html`${optionRow({
      name: "Shows",
      control: listControl(
        "Shows",
        LINE_KINDS.map((value) => ({ value, label: LINE_LABELS[value] })),
        kind,
        (to) => put(asItemKind(item, to as LineKind)),
      ),
    })}
    ${own} ${LINE_OPTIONS[kind].map((name) => FIELDS[name]!())}`;
  }
}
define("tgs-line-editor", LineEditor);

// --- a few options in one ------------------------------------------------------------------------

/** Options that are one value together: a block that a parameter gives, a badge, limits. */
class GroupEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    field: { attribute: false },
    about: { attribute: false },
    open: { state: true },
  };
  declare field: Field;
  declare about: string | undefined;
  declare open: boolean;

  constructor() {
    super();
    this.open = false;
  }

  protected override reset(): void {
    this.open = false;
  }

  private get node(): Node {
    return isNode(this.value) ? this.value : {};
  }

  override render() {
    const { field, node } = this;
    const count = Object.keys(node).filter((key) => key !== "enabled").length;
    // Opened by the line that has its name.
    if (!label(field)) return html`${this.fields(field.schema ?? [])} ${this.entries()}`;
    return panel(
      label(field),
      this.open
        ? html`${this.about ? html`<p class="dim">${this.about}</p>` : nothing}
          ${this.fields(field.schema ?? [])} ${this.entries()}`
        : nothing,
      {
        // A block's defaults are in it, so what is set there is not told from them.
        said: field.block ? undefined : setCount(count),
        open: this.open,
        toggled: (open) => (this.open = open),
      },
    );
  }

  private readonly put = (name: string, value: unknown): void => {
    const next: Node = { ...this.node, [name]: value };
    const empty =
      value === undefined ||
      value === null ||
      value === "" ||
      (isNode(value) && !Object.keys(value).length) ||
      (Array.isArray(value) && !value.length);
    if (empty) delete next[name];
    this.emit(Object.keys(next).length ? next : undefined);
  };

  private get menu(): boolean {
    return this.field.block === "menu";
  }

  private fields(fields: Field[]): unknown {
    return fields.map((field) => {
      if (field.schema && field.flatten !== false && field.as !== "group") {
        return html`${field.title ? html`<h3>${field.title}</h3>` : nothing}
        ${this.fields(field.schema)}`;
      }
      if (this.menu && ENTRIES.has(field.name)) return nothing;
      const value = this.node[field.name];
      return this.linked(
        [field.name],
        paramFor(field, value),
        field,
        value,
        (next) => this.put(field.name, next),
        helpText("", field.name, this.field.block),
      );
    });
  }

  /** What a menu offers, in its own editor. */
  private entries() {
    const allowed = (this.field.schema ?? []).map(({ name }) => name).filter((n) => ENTRIES.has(n));
    if (!this.menu || !allowed.length) return nothing;
    return html`<tgs-menu-editor
      .hass=${this.hass}
      .value=${this.node}
      .allowed=${allowed}
      .entity=${this.entity}
      .links=${this.links}
      .path=${this.path}
      @value-changed=${(event: Change) => {
        event.stopPropagation();
        this.emit(event.detail.value);
      }}
    ></tgs-menu-editor>`;
  }
}
const ENTRIES = new Set(["options", "labels", "icons", "items"]);
define("tgs-group-editor", GroupEditor);

// --- small ones ----------------------------------------------------------------------------------

/** What `true` and a text mean for the options that take either. */
const EITHER: Record<string, { yes: string; text: string; field: string } | undefined> = {
  picture: { yes: "The entity's own", text: "One at an address", field: "Address of the picture" },
  bullet: { yes: "A disc", text: "A character or an icon", field: "Character or icon" },
};

/** A value for each of some keys, a question asked first, an address, a width, and four sides. */
class SmallEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    field: { attribute: false },
    about: { attribute: false },
    typing: { state: true },
  };
  declare field: Field;
  declare about: string | undefined;
  /** An address, a width, or a side each, was chosen and has no value yet. */
  declare typing: boolean;

  constructor() {
    super();
    this.typing = false;
  }

  protected override reset(): void {
    this.typing = false;
  }

  override render() {
    switch (this.field.as) {
      case "pairs":
        return this.pairs();
      case "confirmation":
        return this.confirmation();
      case "sides":
        return this.sides();
      case "width":
        return this.width();
      default:
        return this.address();
    }
  }

  private pairs() {
    const { key, keys, value: of, states } = this.field.pairs!;
    const rows = pairRows(this.value);
    const put = (next: typeof rows) => this.emit(fromPairs(next));
    const known: readonly string[] =
      keys ?? (states ? statesOf(this.entity ? this.hass.states[this.entity] : undefined) : []);
    const left = known.filter((one) => !rows.some((row) => row.key === one));
    return html`${listHead(
      label(this.field),
      this.about,
      html`<ha-button
        size="s"
        appearance="plain"
        aria-label=${`Add to ${label(this.field).toLowerCase()}`}
        ?disabled=${rows.some((row) => row.key === "") || (keys !== undefined && !left.length)}
        @click=${() => put([...rows, { key: left[0] ?? "", value: "" }])}
      >
        <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add
      </ha-button>`,
    )}
    ${rows.map(
      (row, index) =>
        html`<div class="pair">
          ${this.form(
            {
              name: "key",
              title: key,
              selector: {
                select: {
                  mode: "dropdown",
                  custom_value: keys === undefined,
                  options: [...new Set([row.key, ...left])]
                    .filter(Boolean)
                    .map((value) => ({ value, label: keys ? labelFor(value) : value })),
                },
              },
            },
            row.key,
            (next) => {
              const to = String(next ?? "");
              if (!rows.some((other) => other.key === to))
                put(rows.with(index, { ...row, key: to }));
            },
          )}
          ${this.linked(
            [row.key],
            row.key ? paramFor(of, row.value) : undefined,
            of,
            row.value,
            (next) => put(rows.with(index, { ...row, value: next ?? "" })),
          )}
          ${iconButton("mdi:delete-outline", `Remove ${row.key}`, () =>
            put(rows.toSpliced(index, 1)),
          )}
        </div>`,
    )}`;
  }

  private confirmation() {
    const { value } = this;
    // A lock's buttons ask unless they are told not to; a Press button only when it is told to.
    const asks = this.field.on === true;
    const on = value === undefined ? asks : value !== false;
    const node = isNode(value) ? value : {};
    return html`${this.form(
      {
        name: "ask",
        title: asks ? "Ask before unlocking" : "Ask before it presses",
        selector: { boolean: {} },
      },
      on,
      (next) => this.emit((next === true) === asks ? undefined : next === true),
      this.about,
    )}
    ${
      on
        ? this.linked(
            ["text"],
            isNode(value) ? { type: "string" } : undefined,
            { name: "text", title: "Question", selector: TEXT! },
            node.text,
            (text) => {
              const next: Node = { ...node, text };
              if (!text) delete next.text;
              this.emit(Object.keys(next).length ? next : asks ? undefined : true);
            },
            "Left empty, Home Assistant asks in its own words",
          )
        : nothing
    }`;
  }

  private address() {
    const { value, field } = this;
    const words = EITHER[field.name] ?? { yes: "Yes", text: "A text", field: "Text" };
    const text = typeof value === "string" || this.typing;
    const name = label(field);
    const picture = field.name === "picture";
    return html`${choiceControl(
      name,
      [
        { value: "true", label: words.yes },
        { value: "text", label: words.text },
        ...(value === false ? [{ value: "false", label: "None" }] : []),
      ],
      text ? "text" : value === undefined || value === false ? undefined : String(value),
      (to) => {
        this.typing = to === "text";
        if (to !== "text") this.emit(to === undefined ? undefined : to === "true");
      },
      picture ? undefined : { words: "None" },
    )}
    ${
      text
        ? textControl(
            words.field,
            typeof value === "string" ? value : "",
            (next) => {
              // Emptied, it stays open to be filled in again.
              this.typing = true;
              this.emit(next || undefined);
            },
            picture ? "/local/anna.jpg" : "mdi:check",
          )
        : nothing
    }`;
  }

  /** As wide as it needs, the room left in its row, or so many pixels. */
  private width() {
    const { value, field } = this;
    const name = label(field);
    const fixed = typeof value === "number" || this.typing;
    return html`${choiceControl(
      name,
      [
        { value: "fill", label: "The room left" },
        { value: "fixed", label: "Fixed" },
      ],
      fixed ? "fixed" : value === "fill" ? "fill" : undefined,
      (to) => {
        this.typing = to === "fixed";
        if (to !== "fixed") this.emit(to);
      },
      { words: "As wide as it needs" },
    )}
    ${
      fixed
        ? lineControl(
            this.hass,
            { name: field.name, selector: field.selector! },
            `${name} in pixels`,
            typeof value === "number" ? value : undefined,
            (next) => {
              // Emptied, it stays open to be filled in again.
              this.typing = true;
              this.emit(typeof next === "number" ? next : undefined);
            },
          )
        : nothing
    }`;
  }

  private sides() {
    const { value, field } = this;
    const each = typeof value === "string" || this.typing;
    const sides = sidesOf(value);
    const one = sides[0];
    const number = (name: string, title: string, now: unknown, set: (next: unknown) => void) =>
      this.form({ ...field, as: undefined, name, title } as Field, now, set);
    return html`<div class="sides">
        ${
          each
            ? html`<span class="grow">${label(field)}</span>`
            : number(field.name, label(field), value, (next) => this.emit(next))
        }
        ${iconButton(
          each ? "mdi:border-outside" : "mdi:border-none-variant",
          each ? "The same on every side" : "Each side by itself",
          () => {
            this.typing = !each;
            this.emit(each ? one : value);
          },
          false,
          `${label(field)}: ${each ? "the same on every side" : "each side by itself"}`,
        )}
      </div>
      ${
        each
          ? html`<div class="four">
              ${SIDES.map((side, index) =>
                number(side, labelFor(side), sides[index], (next) =>
                  this.emit(withSide(value, index, next)),
                ),
              )}
            </div>`
          : nothing
      }
      ${this.about ? html`<p class="dim">${this.about}</p>` : nothing}`;
  }

  static override styles = [
    ...FormElement.styles,
    css`
      .pair {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        margin: 8px 0;
      }
      .pair > .value {
        flex: 1;
        min-width: 0;
      }
      .pair > .option {
        flex: 2;
        min-width: 0;
        margin: 0;
      }
      .pair > ha-icon-button {
        margin-top: 8px;
      }
      .sides {
        display: flex;
        align-items: center;
        gap: 4px;
        min-height: 56px;
      }
      .sides > .value {
        flex: 1;
        min-width: 0;
      }
      .four {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      ha-select {
        display: block;
      }
      .box {
        display: block;
        margin-top: 8px;
      }
    `,
  ];
}
define("tgs-small-editor", SmallEditor);

// --- a card of Home Assistant's ------------------------------------------------------------------

const NO_CARDS = { views: [] };

/** A card that Home Assistant or a custom card draws, in its own editor. */
class HaCardEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    ready: { state: true },
    picking: { state: true },
  };
  /** Whether Home Assistant's picker and editor of cards can be used. */
  declare ready: boolean | undefined;
  declare picking: boolean;

  constructor() {
    super();
    this.picking = false;
  }

  /** One just added is only something to look at: which card it is to be is asked first. */
  protected override reset(): void {
    this.picking = JSON.stringify(this.value) === JSON.stringify(NEW_CARD);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.reset();
    if (this.ready === undefined)
      void Promise.all([
        loadHaEditor(this.hass, "hui-card-picker"),
        loadHaEditor(this.hass, "hui-card-element-editor"),
      ]).then((loaded) => (this.ready = loaded.every(Boolean)));
  }

  override render() {
    const { value, ready } = this;
    if (ready === undefined) return html`<p class="dim">Loading the card's editor…</p>`;
    if (!ready) return this.yaml(value, (next) => this.emit(next));
    const none = !isNode(value) || typeof value.type !== "string" || !value.type;
    const picked = (event: CustomEvent<{ config?: unknown; error?: unknown }>) => {
      event.stopPropagation();
      const { config, error } = event.detail;
      if (error || !isNode(config)) return;
      this.picking = false;
      if (JSON.stringify(config) !== JSON.stringify(value)) this.emit(config);
    };
    if (none || this.picking) {
      return html`<div class="bar">
          <h4 class="grow">Choose a card</h4>
          ${
            none
              ? nothing
              : html`<ha-button size="s" appearance="plain" @click=${() => (this.picking = false)}
                  >Cancel</ha-button
                >`
          }
        </div>
        <hui-card-picker
          .hass=${this.hass}
          .lovelace=${NO_CARDS}
          @config-changed=${picked}
        ></hui-card-picker>`;
    }
    return html`<div class="bar">
        <h4 class="grow">
          ${labelFor(
            String(value.type)
              .replace(/^custom:/, "")
              .replaceAll("-", " "),
          )}
        </h4>
        <ha-button size="s" appearance="plain" @click=${() => (this.picking = true)}
          >Another card</ha-button
        >
      </div>
      <hui-card-element-editor
        .hass=${this.hass}
        .lovelace=${NO_CARDS}
        .value=${value}
        @config-changed=${picked}
        @GUImode-changed=${(event: Event) => event.stopPropagation()}
      ></hui-card-element-editor>`;
  }
}
define("tgs-ha-card-editor", HaCardEditor);

// --- a card's size in its section -----------------------------------------------------------------

/** How much room a card takes in its section, of a part with its `grid_options`. */
class SizeEditor extends FormElement {
  protected override reset(): void {}

  override render() {
    const node = isNode(this.value) ? this.value : {};
    return PLACE.fields.map(({ name }) => {
      const raw = isNode(node.grid_options) ? node.grid_options[name] : undefined;
      // The group it goes in can stand its cards side by side, and is not known here.
      const line = sizeLine(name, raw, name === "columns" ? null : undefined);
      return optionLine(
        { hass: this.hass, path: [...(this.path ?? []), "grid_options", name] },
        {
          ...line,
          raw,
          set: (next) => this.emit(withField(node, line.field, sizeOf(next), "grid_options")),
        },
      );
    });
  }
}
define("tgs-size-editor", SizeEditor);

// --- what parameters give parts of ---------------------------------------------------------------

/**
 * A value in its usual editor, with what the preview has in place of parameters, and under it what
 * of it a parameter or an item of a list gives. What is left alone keeps its parameter.
 */
class MixedEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    field: { attribute: false },
    about: { attribute: false },
    area: { attribute: false },
    usual: { attribute: false },
    open: { state: true },
  };
  declare field: Field;
  /** Where it stands in a line that has its name: what it is while it is left out. */
  declare usual: Usual | undefined;
  declare about: string | undefined;
  declare area: string | undefined;
  declare open: boolean;
  private memo: { json: string; shown: unknown } | undefined;

  constructor() {
    super();
    this.open = false;
  }

  protected override reset(): void {
    this.open = false;
  }

  /** The same object while it is the same, so that an editor inside does not start over. */
  private shown(): unknown {
    const shown = this.links!.resolve(this.value, this.path);
    const json = JSON.stringify(shown);
    if (!this.memo || this.memo.json !== json) this.memo = { json, shown };
    return this.memo!.shown;
  }

  override render() {
    const { field, value, links } = this;
    if (!links) return nothing;
    const shown = this.shown();
    const action = field.selector !== undefined && "ui_action" in field.selector;
    const places = action ? placesOfAction(value) : placesIn(value).filter(linkable);
    const given = places.filter(({ value: one }) => hasReference(one)).length;
    const put = (next: unknown) => this.emit(restored(value, shown, next));
    const line = action && lineControl(this.hass, field, label(field), shown, put, this.usual);
    return html`${
      line ||
      valueEditor(
        { hass: this.hass, entity: this.entity, area: this.area, path: this.path },
        field,
        shown,
        put,
        this.about,
      )
    }
    ${
      places.length
        ? panel("Each value", this.open ? places.map((place) => this.place(place)) : nothing, {
            icon: "mdi:link-variant",
            said: given ? `${given} of ${places.length}` : undefined,
            open: this.open,
            toggled: (open) => (this.open = open),
          })
        : nothing
    }`;
  }

  private place(place: Place) {
    const links = this.links!;
    const at = [...this.path, ...place.path];
    const { value } = place;
    const kind = kindOfPlace(place);
    const name = titleOf(place);
    const several = kind.type === "list" || name === labelFor("entity_id");
    const around = Array.isArray(value) ? value.findIndex(isAround) : -1;
    return html`<div class=${isGiven(value) ? "option" : optionClass(undefined)}>
        ${
          isGiven(value)
            ? links.bound(value, name)
            : html`<span class="value written"
                ><span>${name}</span><span class="dim">${links.words(value)}</span></span
              >`
        }
        ${several && !isGiven(value) ? links.each(at, kind) : nothing}
        ${links.link(at, kind, value)}
      </div>
      ${around >= 0 ? links.around([...at, around]) : isAround(value) ? links.around(at) : nothing}
      ${links.otherwise(at, { name, selector: TEXT! }, value)}`;
  }

  static override styles = [
    ...FormElement.styles,
    css`
      .written {
        display: grid;
        padding: 8px 0;
        overflow-wrap: anywhere;
      }
    `,
  ];
}
define("tgs-mixed-editor", MixedEditor);

/** What a card is, and where it is, no parameter gives. */
const linkable = ({ path }: Place): boolean => path.at(-1) !== "type";

const titleOf = ({ path }: Place): string =>
  path
    .filter((one) => one !== "target" && one !== "data")
    .map((one) => (typeof one === "number" ? String(one + 1) : labelFor(one)))
    .join(" › ");
