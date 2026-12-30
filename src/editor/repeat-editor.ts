import { define } from "../define";
import { css, html, nothing } from "lit";
import { idsFound } from "../ha/entity-filter";
import { domainOf, type Hass } from "../ha/types";
import { NOTHING } from "../components/made";
import { kindOfLive, type LiveKind, type Live } from "../schema/found";
import { isNode, isTemplate, type Node } from "../schema/check";
import { liveSourceSchema, SORTS } from "../schema/components";
import { isGiven, starter, type Path } from "../studio/draft";
import { addMenu, iconButton, type MenuItem } from "../studio/ui";
import {
  ASKS,
  ASK_LABELS,
  attributesOf,
  canDrop,
  domainChoices,
  domainName,
  fewest,
  howsOf,
  offered,
  put,
  several,
  withHow,
  type Ask,
  type How,
} from "./filter-model";
import { FormElement } from "./form-element";
import { labelFor, type Field } from "./forms";
import { choiceControl, lineControl, listControl, optionRow, textControl } from "./rows";

type Change = CustomEvent<{ value: unknown }>;
type Entry = { value: string; label: string };

const plain = (values: readonly string[]): Entry[] =>
  values.map((value) => ({ value, label: value }));
const typed = (options: readonly Entry[]) => ({
  select: { custom_value: true, mode: "dropdown", options },
});
const WHOLE = { number: { mode: "box", min: 1 } };
const ANY = { number: { mode: "box", step: "any" } };
const SORT_LABELS: Record<(typeof SORTS)[number], string> = {
  name: "By name",
  state: "By state",
  last_changed: "Last changed first",
};

const SORTS_OF: Record<LiveKind, readonly (typeof SORTS)[number][]> = {
  filter: SORTS,
  areas: ["name"],
  floors: ["name"],
  attribute: [],
};

/** What is asked of areas and of floors. */
const PLACES = {
  areas: ["floor", "label", "with", "exclude"],
  floors: ["with", "exclude"],
} as const;
const PLACE_LABELS: Record<string, { name: string; icon: string; about: string }> = {
  floor: { name: "Floor", icon: "mdi:floor-plan", about: "Only the areas on it." },
  label: { name: "Label", icon: "mdi:label-outline", about: "Only the areas that have it." },
  with: {
    name: "With",
    icon: "mdi:filter-outline",
    about: "Only where something is that fits this.",
  },
  exclude: { name: "Never", icon: "mdi:cancel", about: "Left out although it fits." },
};
/** How many were found, in words. */
const FOUND_WORDS: Record<LiveKind, readonly [string, string]> = {
  filter: ["1 entity fits", "entities fit"],
  areas: ["1 area", "areas"],
  floors: ["1 floor", "floors"],
  attribute: ["1 item", "items"],
};

/** What can be added beside what a filter asks. */
const EXTRAS: Record<string, { name: string; icon: string; about: string }> = {
  title: {
    name: "Title from",
    icon: "mdi:format-title",
    about: "The field of an item its row's title shows.",
  },
  subtitle: {
    name: "Subtitle from",
    icon: "mdi:text-short",
    about: "The field of an item its row's subtitle shows.",
  },
  sort: { name: "Order", icon: "mdi:sort", about: "By name unless set." },
  per: { name: "One per device", icon: "mdi:devices", about: "Only the first of each device." },
  max: { name: "At most", icon: "mdi:numeric", about: "Only this many, from the first." },
  more: {
    name: "If there are more",
    icon: "mdi:dots-horizontal",
    about: "A text after them. {count} is how many are left out.",
  },
  empty: {
    name: "If there are none",
    icon: "mdi:circle-off-outline",
    about: `Unless set, a list with nothing else in it says "${NOTHING}".`,
  },
};

/**
 * What stands over the parts of a repeat, only while it draws some: its text, and the rest of that
 * part under it. Among cards alone, as elsewhere no part is a heading.
 */
export function headingLines(
  { node, hass, links, path }: { node: Node; hass?: Hass; links: unknown; path: Path },
  set: (heading: Node | undefined) => void,
) {
  const heading = isNode(node.heading) ? node.heading : undefined;
  const title = isNode(heading?.title) ? heading.title : {};
  const text = title.text ?? "";
  const plain = !heading || (heading.type === "heading" && typeof text === "string");
  return html`${optionRow({
    name: "Heading",
    about: "Over them, only while there is something to show.",
    under: true,
    classes: heading ? "set" : "",
    control: plain
      ? textControl("Heading", String(text), (to) =>
          set(to ? { type: "heading", ...heading, title: { ...title, text: to } } : undefined),
        )
      : nothing,
    end: heading && iconButton("mdi:close", "Remove heading", () => set(undefined)),
  })}
  ${
    heading
      ? html`<tgs-parts-editor
          .hass=${hass}
          .value=${[heading]}
          .accepts=${[]}
          .links=${links}
          .path=${[...path, "heading"]}
          .alone=${true}
          @value-changed=${(event: Change) => {
            event.stopPropagation();
            const [value] = [event.detail.value].flat();
            set(isNode(value) ? value : undefined);
          }}
        ></tgs-parts-editor>`
      : nothing
  }`;
}

/**
 * The lines of a part repeated over what Home Assistant has now: `value` is the whole of
 * `{ $each: { filter: ... }, as, empty, render }`. A filter shows only what it asks, each on a line with
 * its own way out, and the rest is in one menu. `bare`: `value` is a filter by itself, as a condition
 * and a count have one.
 */
class RepeatEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    implied: { attribute: false },
    bare: { type: Boolean },
    asked: { state: true },
    naming: { state: true },
  };
  /** The type of a part of its list that names none. */
  declare implied: string | undefined;
  declare bare: boolean;
  /** What was added and has no value yet. */
  declare asked: readonly string[];
  /** Whether an attribute is being chosen. */
  declare naming: boolean;

  static override styles = [
    ...FormElement.styles,
    css`
      /* Two at the end of a line: what sets it, and its way out. */
      .option.row {
        grid-template-columns: minmax(88px, 2fr) minmax(0, 3fr) auto;
      }
      .row > .end {
        min-width: 24px;
      }
      .foot {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0 8px;
        min-height: 44px;
        margin-inline-start: 4px;
        padding-inline-start: 4px;
        border-inline-start: 2px solid var(--divider-color);
      }
      .foot > .dim {
        margin-inline-start: auto;
        padding-inline-end: 32px;
      }
    `,
  ];

  constructor() {
    super();
    this.bare = false;
    this.asked = [];
    this.naming = false;
  }

  protected override reset(): void {
    this.asked = [];
    this.naming = false;
  }

  get node(): Node {
    if (this.bare) return { $each: { filter: this.value ?? {} } };
    return isNode(this.value) ? this.value : {};
  }
  private get source(): Node {
    return isNode(this.node.$each) ? this.node.$each : {};
  }

  private put(source: Node): void {
    this.emit(this.bare ? source.filter : { ...this.node, $each: source });
  }

  /** Where something of what it goes through is, for an input that sets it. */
  private at(at: Path): Path {
    return this.bare ? [...this.path, ...at.slice(1)] : [...this.path, "$each", ...at];
  }

  /** The value with what inputs give in it, as the preview has it. */
  private seen(value: unknown): unknown {
    return this.links ? this.links.resolve(value, this.path) : value;
  }

  override render() {
    const { source } = this;
    const { filter } = source;
    const kind = kindOfLive({ $each: source } as Live);
    const places = kind === "areas" || kind === "floors" ? kind : undefined;
    const odd =
      kind === "filter" &&
      !isGiven(filter) &&
      (!isNode(filter) || (filter.attributes !== undefined && !isNode(filter.attributes)));
    if (odd) return this.yaml(source, (next) => this.put(isNode(next) ? next : {}));
    const extras = this.bare
      ? []
      : kind === "attribute"
        ? ["title", "subtitle", "max"]
        : kind === "filter"
          ? ["sort", "per", "max"]
          : ["sort", "max"];
    const items: MenuItem[] = [
      ...(isNode(filter) && !isGiven(filter)
        ? ASKS.filter(
            (key) => key === "attributes" || !(key in filter || this.asked.includes(key)),
          ).map((key) => ({ value: key, label: ASK_LABELS[key].name, icon: ASK_LABELS[key].icon }))
        : []),
      ...(places
        ? PLACES[places]
            .filter((key) => !(key in this.asksOf(places) || this.asked.includes(key)))
            .flatMap((key) => [
              { value: key, label: PLACE_LABELS[key]!.name, icon: PLACE_LABELS[key]!.icon },
              ...(key === "floor"
                ? [{ value: "no floor", label: "On no floor", icon: "mdi:floor-plan" }]
                : []),
            ])
        : []),
      ...[
        ...extras,
        ...(this.bare ? [] : ["empty"]),
        // It says how many `max` leaves out.
        ...(this.bare || source.max === undefined ? [] : ["more"]),
      ]
        .filter(
          (key) =>
            !(
              (key === "empty" || key === "more" ? this.node : source)[key] !== undefined ||
              this.asked.includes(key)
            ),
        )
        .map((key) => ({ value: key, label: EXTRAS[key]!.name, icon: EXTRAS[key]!.icon })),
    ];
    const text = kind === "attribute" ? "Add option" : "Add filter";
    return html`<div class="lines">
      ${places ? this.places(places) : kind === "filter" ? this.filter(filter) : this.attribute()}
      ${extras.map((key) => this.extra(key))}
      <div class="foot">
        ${items.length ? addMenu(text, items, (key) => this.ask(key), text) : nothing}
        ${kind === "attribute" ? nothing : this.count(kind)}
      </div>
      ${
        this.implied === undefined && !this.bare
          ? headingLines(this, (heading) =>
              this.emit(
                heading
                  ? { ...without(this.node, "render"), heading, render: this.node.render }
                  : without(this.node, "heading"),
              ),
            )
          : nothing
      }
      ${this.empty()} ${this.more()}
    </div>`;
  }

  private ask(key: string): void {
    if (key === "attributes") this.naming = true;
    else if (key === "empty") this.emit({ ...this.node, empty: "None" });
    else if (key === "more") this.emit({ ...this.node, more: "and {count} more" });
    else if (key === "per") this.put({ ...this.source, per: "device" });
    else if (key === "sort")
      this.put({
        ...this.source,
        sort: this.source.filter === undefined ? "name" : "last_changed",
      });
    else if (key === "no floor")
      this.put({ ...this.source, areas: { ...this.asksOf("areas"), floor: false } });
    else if (key === "with") {
      const kind = this.source.areas === undefined ? "floors" : "areas";
      this.put({ ...this.source, [kind]: { ...this.asksOf(kind), with: { domain: "light" } } });
    } else this.asked = [...this.asked, key];
  }

  /** One line, its value set by an input or here, with a way out. */
  private line(
    { name, about }: { name: string; about: string },
    at: Path,
    raw: unknown,
    kind: Node | undefined,
    control: unknown,
    drop?: () => void,
  ) {
    const { links } = this;
    const given = links !== undefined && isGiven(raw);
    return optionRow({
      name,
      about,
      under: true,
      classes: "set",
      control: given ? links.bound(raw, name) : control,
      end: html`${links && (kind || given) ? links.link(this.at(at), kind, raw) : nothing}
      ${drop ? iconButton("mdi:close", `Remove ${name.toLowerCase()}`, drop) : nothing}`,
    });
  }

  private forget(key: string): void {
    this.asked = this.asked.filter((one) => one !== key);
  }

  private filter(filter: unknown) {
    const { links } = this;
    if (links && isGiven(filter))
      return this.line(
        { name: "Filter", about: "An input gives all of it." },
        ["filter"],
        filter,
        undefined,
        nothing,
      );
    const all = filter as Node;
    const set = (next: Node) => this.put({ ...this.source, filter: next });
    const shown = ASKS.filter((key) => key in all || this.asked.includes(key));
    const removable = (key: string) => !(key in all) || canDrop(all, key);
    return html`${shown.map((key) =>
      key === "attributes"
        ? this.byAttribute(all, set)
        : this.line(
            ASK_LABELS[key],
            ["filter", key],
            all[key],
            Array.isArray(all[key]) ? undefined : this.kindOf(key),
            this.asks(key, all, (value) => {
              // The one that was just added keeps its line while it is empty.
              if (value === undefined && !canDrop(all, key)) return;
              if (value === undefined && !this.asked.includes(key))
                this.asked = [...this.asked, key];
              set(put(all, key, value));
            }),
            removable(key)
              ? () => {
                  this.forget(key);
                  if (key in all) set(put(all, key, undefined));
                }
              : undefined,
          ),
    )}
    ${this.naming ? this.attributeName(all, set) : nothing}`;
  }

  private asksOf(kind: "areas" | "floors"): Node {
    const asks = this.source[kind];
    return isNode(asks) ? asks : {};
  }

  /** Which areas or floors: every one, or those that fit what is asked of them. */
  private places(kind: "areas" | "floors") {
    const { hass } = this;
    const all = this.asksOf(kind);
    const set = (key: string, value: unknown) =>
      this.put({ ...this.source, [kind]: put(all, key, value) });
    const names = (of: "area" | "floor" | "label") => ({
      selector: { [of]: {} },
      label: (one: string) =>
        of === "label"
          ? one.replaceAll("_", " ")
          : ((of === "area" ? hass.areas : hass.floors)?.[one]?.name ?? one),
    });
    return PLACES[kind]
      .filter((key) => key in all || this.asked.includes(key))
      .map((key) => {
        const about = PLACE_LABELS[key]!;
        const drop = () => {
          this.forget(key);
          if (key in all) set(key, undefined);
        };
        if (key === "with")
          return html`${this.line(about, [kind, key], all.with, undefined, nothing, drop)}
            <tgs-repeat-editor
              .hass=${hass}
              .bare=${true}
              .value=${all.with}
              .links=${this.links}
              .path=${[...this.path, "$each", kind, key]}
              @value-changed=${(event: Change) => {
                event.stopPropagation();
                set(key, event.detail.value);
              }}
            ></tgs-repeat-editor>`;
        if (key === "floor" && all.floor === false)
          return this.line(
            { name: "On no floor", about: "Only the areas that are on none." },
            [kind, key],
            false,
            undefined,
            nothing,
            drop,
          );
        const { selector, label } = names(
          key === "exclude" ? (kind === "areas" ? "area" : "floor") : key,
        );
        return this.line(
          about,
          [kind, key],
          all[key],
          Array.isArray(all[key]) ? undefined : { type: "string" },
          html`<tgs-several
            .hass=${hass}
            .name=${about.name}
            .selector=${selector}
            .label=${label}
            .value=${several(all[key])}
            @value-changed=${(event: Change) => {
              event.stopPropagation();
              if (!this.asked.includes(key)) this.asked = [...this.asked, key];
              set(key, fewest(event.detail.value));
            }}
          ></tgs-several>`,
          drop,
        );
      });
  }

  private kindOf(key: Ask): Node {
    if (key === "above" || key === "below") return { type: "number" };
    if (key === "area" || key === "exclude_area") return { type: "area" };
    if (key === "exclude") return { type: "entity" };
    return { type: "string" };
  }

  private get domains(): string[] {
    const filter = this.seen(this.source.filter);
    return isNode(filter) ? several(filter.domain) : [];
  }

  /** The control of one thing a filter asks. */
  private asks(key: Ask, filter: Node, set: (value: unknown) => void) {
    const { hass, domains } = this;
    const { name } = ASK_LABELS[key];
    if (key === "above" || key === "below")
      return lineControl(hass, { name: key, selector: ANY }, name, filter[key], set);
    const many = (selector: Record<string, unknown>, label: (value: string) => string) =>
      html`<tgs-several
        .hass=${hass}
        .name=${name}
        .selector=${selector}
        .label=${label}
        .value=${several(filter[key])}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          set(fewest(event.detail.value));
        }}
      ></tgs-several>`;
    switch (key) {
      case "domain":
        return many(typed(domainChoices(hass)), (one) => domainName(hass, one));
      case "area":
      case "exclude_area":
        return many({ area: {} }, (one) => hass.areas?.[one]?.name ?? one);
      case "floor":
        return many({ floor: {} }, (one) => hass.floors?.[one]?.name ?? one);
      case "name":
        return many({ text: {} }, (one) => one);
      case "label":
      case "exclude_label":
        return many({ label: {} }, (one) => one.replaceAll("_", " "));
      case "exclude_category":
        return many(
          typed([
            { value: "config", label: "Settings" },
            { value: "diagnostic", label: "Diagnostics" },
          ]),
          (one) => (one === "config" ? "Settings" : "Diagnostics"),
        );
      case "exclude":
        return many({ entity: {} }, (one) =>
          String(hass.states[one]?.attributes.friendly_name ?? one),
        );
      case "device_class":
        return many(
          typed(plain(offered(hass, domains, (entity) => entity.attributes.device_class))),
          (one) => one.replaceAll("_", " "),
        );
      default:
        return many(typed(plain(offered(hass, domains, (entity) => entity.state))), (one) => one);
    }
  }

  // --- attributes ------------------------------------------------------------------------------------

  /** The attribute to ask about next. */
  private attributeName(filter: Node, set: (filter: Node) => void) {
    const { hass, domains } = this;
    const all = isNode(filter.attributes) ? filter.attributes : {};
    const names = attributesOf(hass, domains).filter((name) => !(name in all));
    const field: Field = { name: "attribute", selector: typed(plain(names)) };
    return this.line(
      ASK_LABELS.attributes,
      ["filter", "attributes"],
      undefined,
      undefined,
      lineControl(
        hass,
        field,
        "Attribute",
        undefined,
        (value) => {
          const name = typeof value === "string" ? value.trim() : "";
          if (!name || name in all) return;
          this.naming = false;
          const now = Object.values(hass.states).find(
            (entity) =>
              entity &&
              entity.attributes[name] != null &&
              (!domains.length || domains.includes(domainOf(entity.entity_id))),
          )?.attributes[name];
          const start =
            typeof now === "number"
              ? { above: 0 }
              : String(([now ?? ""].flat()[0] ?? "") as string | number | boolean);
          set({ ...filter, attributes: { ...all, [name]: start } });
        },
        { words: "Pick one" },
      ),
      () => (this.naming = false),
    );
  }

  /** What is asked of each attribute: one of some values, or a number above or below another. */
  private byAttribute(filter: Node, set: (filter: Node) => void) {
    const { hass, domains } = this;
    const all = isNode(filter.attributes) ? filter.attributes : {};
    const change = (name: string, value: unknown) =>
      set({ ...filter, attributes: { ...all, [name]: value } });
    const drop = (name: string, how: How) => {
      const value = all[name];
      const left = isNode(value) ? put(value, how, undefined) : {};
      const rest = Object.fromEntries(Object.entries(all).filter(([key]) => key !== name));
      set(put(filter, "attributes", Object.keys(left).length ? { ...all, [name]: left } : rest));
    };
    return Object.entries(all).flatMap(([name, value]) => {
      const title = { name: labelFor(name), about: ASK_LABELS.attributes.about };
      const whole = isGiven(value);
      const hows: How[] = whole ? ["is"] : howsOf(value);
      return hows.map((how) => {
        const now = how === "is" ? value : (value as Node)[how];
        const at: Path = ["filter", "attributes", name, ...(how === "is" ? [] : [how])];
        const last = Object.keys(all).length === 1 && hows.length === 1;
        const ways = (["is", "above", "below"] as const).filter(
          (one) => one === how || !hows.includes(one),
        );
        const control = html`<div class="how">
          ${choiceControl(
            `${title.name}: how`,
            ways.map((one) => ({ value: one, label: one })),
            how,
            (to) => {
              if (!to || to === how) return;
              const start = several(now)[0] ?? "";
              change(name, withHow(value, how, to as How, start));
            },
          )}
          ${
            how === "is"
              ? html`<tgs-several
                  .hass=${hass}
                  .name=${title.name}
                  .selector=${typed(plain(offered(hass, domains, (entity) => entity.attributes[name])))}
                  .value=${several(now).filter((one) => one !== "")}
                  @value-changed=${(event: Change) => {
                    event.stopPropagation();
                    change(name, fewest(event.detail.value) ?? "");
                  }}
                ></tgs-several>`
              : lineControl(hass, { name: how, selector: ANY }, title.name, now, (next) => {
                  if (next !== undefined) change(name, withHow(value, how, how, next));
                })
          }
        </div>`;
        return this.line(
          title,
          at,
          now,
          Array.isArray(now) ? undefined : { type: how === "is" ? "string" : "number" },
          control,
          last && !canDrop(filter, "attributes") ? undefined : () => drop(name, how),
        );
      });
    });
  }

  // --- an entity's attribute -------------------------------------------------------------------------

  private attribute() {
    const { hass, source } = this;
    // Both stay while they are filled in: without them it would be no source at all.
    const set = (key: string) => (value: unknown) => this.put({ ...source, [key]: value ?? "" });
    const entity = this.seen(source.entity);
    const from: Field = {
      name: "attribute",
      selector:
        typeof entity === "string" && entity
          ? typed(plain(Object.keys(hass.states[entity]?.attributes ?? {}).sort()))
          : { text: {} },
    };
    return html`${this.line(
      { name: "Entity", about: "The one whose attribute holds the list." },
      ["entity"],
      source.entity,
      { type: "entity" },
      lineControl(
        hass,
        { name: "entity", selector: { entity: {} } },
        "Entity",
        source.entity,
        set("entity"),
      ),
    )}
    ${this.line(
      { name: "Attribute", about: "It holds a list: of texts, or of items with fields." },
      ["attribute"],
      source.attribute,
      { type: "string" },
      lineControl(hass, from, "Attribute", source.attribute, set("attribute"), {
        words: "Pick one",
      }),
    )}`;
  }

  // --- what both take --------------------------------------------------------------------------------

  private extra(key: string) {
    const { hass, source } = this;
    if (source[key] === undefined && !this.asked.includes(key)) return nothing;
    const sorts = SORTS_OF[kindOfLive({ $each: source } as Live)];
    const about =
      key === "sort" && source.filter === undefined
        ? { ...EXTRAS.sort!, about: "As they are arranged in Home Assistant unless set." }
        : EXTRAS[key]!;
    const set = (value: unknown) => {
      if (value === undefined && !this.asked.includes(key)) this.asked = [...this.asked, key];
      this.put(put(source, key, value));
    };
    const kind: Node =
      key === "sort"
        ? { type: "enum", options: [...sorts] }
        : key === "max"
          ? { type: "number", min: 1 }
          : { type: "string" };
    if (key === "per")
      return this.line(about, [key], source[key], undefined, nothing, () =>
        this.put(put(source, key, undefined)),
      );
    const control =
      key === "sort"
        ? listControl(
            about.name,
            sorts.map((value) => ({ value, label: SORT_LABELS[value] })),
            source.sort,
            set,
          )
        : key === "max"
          ? lineControl(hass, { name: key, selector: WHOLE }, about.name, source.max, set)
          : textControl(about.name, String((source[key] as string | undefined) ?? ""), (text) =>
              set(text || undefined),
            );
    return this.line(about, [key], source[key], kind, control, () => {
      this.forget(key);
      if (source[key] === undefined) return;
      const left = put(source, key, undefined);
      // Without a most, there are never more.
      if (key === "max") this.emit({ ...without(this.node, "more"), $each: left });
      else this.put(left);
    });
  }

  /** What is said after them while there are more than `max`. */
  private more() {
    const { node, links } = this;
    const { more } = node;
    if (more === undefined || this.bare) return nothing;
    const { name, about } = EXTRAS.more!;
    const given = links !== undefined && isGiven(more);
    const set = (value: string) => this.emit({ ...node, more: value || "and {count} more" });
    return optionRow({
      name,
      about,
      under: true,
      classes: "set",
      control: given ? links.bound(more, name) : textControl(name, String(more), set),
      end: html`${links ? links.link([...this.path, "more"], { type: "string" }, more) : nothing}
      ${iconButton("mdi:close", `Remove ${name.toLowerCase()}`, () =>
        this.emit(without(node, "more")),
      )}`,
    });
  }

  /** What stands there while there are none: a text, or another part. */
  private empty() {
    const { node } = this;
    const { empty } = node;
    if (empty === undefined) return nothing;
    const about = EXTRAS.empty!;
    const own = isNode(empty) && !isGiven(empty) && !isTemplate(empty);
    const set = (value: unknown) => this.emit({ ...node, empty: value });
    const first = [node.render].flat()[0];
    const type = isNode(first) && typeof first.type === "string" ? first.type : this.implied;
    return html`${optionRow({
      name: about.name,
      about: about.about,
      under: true,
      classes: "set",
      control: html`${choiceControl(
        about.name,
        [
          { value: "text", label: "A text" },
          { value: "part", label: "A part" },
        ],
        own ? "part" : "text",
        (to) => {
          if (to === "part" && !own) {
            const kind = !type || type === "tangram" ? "button" : type;
            const title = { text: typeof empty === "string" ? empty : NOTHING };
            set({ ...without(starter(kind), "entity"), title });
          } else if (to === "text" && own) set("None");
        },
      )}
      ${own ? nothing : textControl(`${about.name}: text`, typeof empty === "string" ? empty : "", set)}`,
      end: iconButton("mdi:close", `Remove ${about.name.toLowerCase()}`, () =>
        this.emit(without(node, "empty")),
      ),
    })}
    ${
      own
        ? html`<tgs-parts-editor
            .hass=${this.hass}
            .heading=${"Instead"}
            .value=${[empty]}
            .accepts=${[]}
            .implied=${this.implied}
            .links=${this.links}
            .path=${[...this.path, "empty"]}
            .alone=${true}
            @value-changed=${(event: Change) => {
              event.stopPropagation();
              const [value] = [event.detail.value].flat() as unknown[];
              set(value ?? "None");
            }}
          ></tgs-parts-editor>`
        : nothing
    }`;
  }

  /** How many it finds now, so that a filter that finds none is seen at once. */
  private count(kind: LiveKind) {
    const { source } = this;
    const parsed = liveSourceSchema.safeParse({ [kind]: this.seen(source[kind]) });
    if (!parsed.success) return nothing;
    const count = idsFound(this.links?.home() ?? this.hass, parsed.data).length;
    const { max } = source;
    const cut = typeof max === "number" && max < count ? `, ${max} shown` : "";
    const [one, more] = FOUND_WORDS[kind];
    return html`<span class="dim" role="status"
      >${count === 1 ? one : `${count} ${more}`} now${cut}</span
    >`;
  }
}
define("tgs-repeat-editor", RepeatEditor);

const without = (node: Node, key: string): Node =>
  Object.fromEntries(Object.entries(node).filter(([name]) => name !== key));
