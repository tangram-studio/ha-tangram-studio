import { LitElement, html, nothing, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import {
  PLACE,
  cardConfig,
  TABS,
  TAB_LABELS,
  fieldValue,
  isPseudo,
  lookGroups,
  optionGroups,
  optionOf,
  paramFor,
  withField,
  type OptionGroup,
  type Tab,
} from "../editor/component-form";
import "../editor/conditions-editor";
import "../editor/features-editor";
import "../editor/rows-from-editor";
import "../editor/list-param-editor";
import { mapSwitch } from "../editor/map-editor";
import { isMap } from "../ha/maps";
import { mappable } from "../editor/map-model";
import { withDefaults } from "../editor/defaults";
import {
  asYaml,
  labelFor,
  paramsForm,
  templateField,
  fromTemplateText,
  TEMPLATE_HELP,
  type Field,
} from "../editor/forms";
import type { Links } from "../editor/form-element";
import { MENU_ENTRIES } from "../editor/menu-editor";
import type { Hass } from "../ha/types";
import { isNode, isTemplate, type Node } from "../schema/check";
import { isMaker } from "../schema/found";
import { COMPONENT_LEVEL } from "../schema/components";
import { helpText } from "../schema/help";
import { definitionSchema } from "../schema/tangram";
import type { Snapshot } from "../tangram/registry-client";
import { idOf, type RegistryEntry } from "../tangram/resolve";
import * as d from "./draft";
import type { Draft, Path, TreeNode } from "./draft";
import { type MockAction, type Mocks } from "./mock";
import "./export-dialog";
import "./preview";
import "./states-panel";
import { rangeOf, rangeText, setAt as setAtWidth, viewAt } from "./widths";
import { findNode, trail } from "./builder-model";
import { type Look } from "./themes";
import { addMenu, choose, iconButton, moreMenu, note, tabs as tabBar } from "./ui";
import {
  type Change,
  type Selection,
  PARAM_TYPES,
  SLOT_TYPES,
  BLOCKS,
  type Layout,
  short,
  stringOf,
  label,
  VISIBILITY,
  kindOf,
  select,
  alike,
  eachText,
  givenText,
  fieldsOfParam,
  SECTION,
} from "./editor-helpers";

import { themeChoices, type ThemeChoice } from "../tangram/themes";
import { wholeOf, without, written } from "../tangram/extend";
import {
  extendersOf,
  instancesOf,
  namesIn,
  namesOf,
  type Instance,
  type Root,
  type Usage,
} from "./usage";
import { toUse } from "./levels";

/**
 * The tangram editor's inspector: the options of the part, parameter or slot selected, the
 * tangram's own, and its YAML. EditorPage (editor-page.ts) is the rest of the page.
 */
export abstract class EditorInspector extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    roots: { attribute: false },
    tangram: { attribute: false },
    draft: { state: true },
    selection: { state: true },
    samples: { state: true },
    width: { state: true },
    onlyHere: { state: true },
    message: { state: true },
    asking: { state: true },
    busy: { state: true },
    naming: { state: true },
    unfolded: { state: true },
    haLayout: { state: true },
    text: { state: true },
    textError: { state: true },
    review: { state: true },
    renaming: { state: true },
    mocks: { state: true },
    variant: { state: true },
    look: { state: true },
    played: { state: true },
    copies: { state: true },
    namingVariant: { state: true },
    sideBySide: { state: true },
    arranging: { state: true },
    layout: { type: String, reflect: true },
    pane: { state: true },
    below: { state: true },
    side: { state: true },
    tab: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  declare roots: Root[] | undefined;
  declare tangram: string;
  declare draft: Draft | undefined;
  declare selection: Selection;
  /** Of a part's options. */
  declare tab: Tab;
  declare samples: Node;
  declare width: number;
  /** Options changed in the inspector apply only at the width shown (`widths.ts`). */
  declare onlyHere: boolean;
  declare message: { text: string; error?: boolean } | undefined;
  /** What to confirm before saving or deleting. */
  /** `standard`: once it is deleted, the standard tangram has its name. */
  declare asking:
    | { what: "save" | "delete"; places: (Usage & { error?: string })[]; standard?: boolean }
    | undefined;
  declare busy: boolean;
  /** Naming a copy, or a part made a tangram of its own. */
  declare naming:
    { what: "copy" | "part"; path: Path; type: string; id: string; follow?: boolean } | undefined;

  /** Titles of the groups of options that are open; they stay so from part to part. */
  declare unfolded: string[];
  /** Whether Home Assistant's editor of a card's size in a section can be used. */
  declare haLayout: boolean | undefined;

  /** The text of the file, with the edits made to it as text. */
  declare text: string | undefined;
  declare textError: string | undefined;
  /** What is about to be written to the file. */
  declare review: string | undefined;
  declare renaming: { id: string; update: boolean } | undefined;
  /** Made-up entity states in the preview. */
  declare mocks: Mocks;
  /** The variant shown, by name. */
  declare variant: string | undefined;
  declare look: Look;
  /** What was pressed on made-up states, and in a demo on anything, newest first. */
  declare played: MockAction[];
  /** In a demo, the preview's copies of real entities that a press has changed. */
  declare copies: Mocks;
  declare namingVariant: string | undefined;
  /** Every variant at once. */
  declare sideBySide: boolean;
  /** The visual builder: presses in the preview select, and parts are dragged into place. */
  declare arranging: boolean;
  /** By the page's own width (S17): three panes, two with tabs on the side, or one at a time. */
  declare layout: Layout;
  /** On a phone, the pane shown. */
  declare pane: "structure" | "preview" | "options";
  /** The tab under the preview. */
  declare below: "try" | "states";
  /** At medium width, what the side panel shows. */
  declare side: "structure" | "options";
  /** The saved tangram this draft started from. */
  protected base: RegistryEntry | undefined;

  protected abstract anEntity(type: string): string | undefined;
  /** Two entities like this one, or of any kind, to repeat a part over. */
  protected abstract someEntities(like: string | undefined): string[];
  /** A menu of what can stand in place of a part that is repeated or shown on a condition. */
  protected abstract replacer(tree: TreeNode, item: TreeNode): unknown;
  protected abstract edit(draft: Draft, key?: string): void;
  protected abstract get fileText(): string | undefined;
  protected abstract get inFile(): boolean;
  protected abstract get params(): Node;
  protected abstract sample(name: string | undefined): unknown;
  protected abstract setNode(path: Path, node: unknown, key: string): void;
  protected abstract showVariant(name: string | undefined): void;
  protected abstract get slots(): Node;
  protected abstract titleOf(node: TreeNode): string;
  /** A part as one step of where another sits: its type, and its number in a list. */
  protected abstract stepOf(node: TreeNode): string;
  protected abstract showView(view: "build" | "about" | "yaml"): void;

  /** The inspector's title: where the part sits, from the top, the part itself last. */
  private where(steps: TreeNode[]): TemplateResult {
    const shown = steps.slice(-3);
    return html`<h2 class="grow where" title=${steps.map((step) => this.stepOf(step)).join(" › ")}>
      ${steps.length > shown.length ? html`<span class="dim">…</span><span class="dim">›</span>` : nothing}
      ${shown.map((step, at) =>
        at === shown.length - 1
          ? html`<span class="here">${this.stepOf(step)}</span>`
          : html`<a
                class="dim"
                href="#"
                @click=${(event: Event) => {
                  event.preventDefault();
                  this.selection = { kind: "node", path: step.path };
                }}
                >${this.stepOf(step)}</a
              ><span class="dim">›</span>`,
      )}
    </h2>`;
  }
  protected abstract typed(text: string): void;

  protected inspector(tree: TreeNode): TemplateResult {
    const { selection } = this;
    switch (selection.kind) {
      case "param":
        return Object.hasOwn(this.params, selection.name)
          ? this.paramInspector(selection.name)
          : this.nodeInspector(tree, tree);
      case "slot":
        return Object.hasOwn(this.slots, selection.name)
          ? this.slotInspector(selection.name)
          : this.nodeInspector(tree, tree);
      case "about":
        return this.aboutInspector();
      case "yaml":
        return this.yamlInspector();
      case "node":
        return this.nodeInspector(tree, findNode(tree, selection.path) ?? tree);
    }
  }

  private nodeInspector(tree: TreeNode, item: TreeNode): TemplateResult {
    const { path, kind, type } = item;
    const list = d.listOf(path).at(-1);
    const inList = typeof path.at(-1) === "number";
    const head = html`<div class="bar head">
      ${this.where(trail(tree, item.path))}
      ${path.length === 0 && kind === "component" ? this.rootType(type) : nothing}
      ${
        inList
          ? html`${iconButton("mdi:arrow-up", "Move up", () => this.moveBy(path, -1))}
            ${iconButton("mdi:arrow-down", "Move down", () => this.moveBy(path, 1))}
            ${
              kind === "slot"
                ? nothing
                : iconButton("mdi:content-duplicate", "Duplicate", () => {
                    const node = d.getAt(this.draft?.render, path);
                    this.edit(
                      d.insert(this.draft!, path.slice(0, -1), node, Number(path.at(-1)) + 1),
                    );
                  })
            }
            ${iconButton("mdi:delete-outline", "Remove", () => {
              this.edit(d.remove(this.draft!, path));
              this.selection = { kind: "node", path: path.slice(0, -2) };
            })}`
          : path.at(-1) === "render"
            ? this.replacer(tree, item)
            : nothing
      }
    </div>`;
    if (kind === "slot") {
      return html`${head}
        <p class="dim">What each use puts in the slot appears here.</p>
        <ha-button
          appearance="plain"
          @click=${() => (this.selection = { kind: "slot", name: type })}
        >
          Edit the slot
        </ha-button>`;
    }
    if (kind === "each" || kind === "find" || kind === "if") {
      const node = item.node as Node;
      return html`${head} ${kind === "if" ? this.depends(path, node) : this.repeats(path, node)}
      ${this.fold("YAML of this part", html`<summary>YAML of this part</summary>`, () =>
        this.rawNode(path, node),
      )}`;
    }
    if (kind === "other") return html`${head}${this.rawNode(path, item.node)}`;
    const node = item.node as Node;
    const body =
      kind === "tangram"
        ? this.instanceOptions(path, node)
        : this.tabbed(path, node, type, list === "cards");
    return html`${head}${body}
    ${inList ? this.around(path, node, type) : path.length ? nothing : this.forOne(path)}
    ${
      kind === "component" && path.length > 0
        ? html`<details>
            <summary>Reuse</summary>
            <ha-button
              appearance="plain"
              @click=${() =>
                (this.naming = {
                  what: "part",
                  path,
                  type,
                  id: d.unique(`${this.tangram}_${type}`, namesIn(this.snapshot.tangrams)),
                })}
            >
              Make it a tangram of its own
            </ha-button>
          </details>`
        : nothing
    }
    ${this.fold("YAML of this part", html`<summary>YAML of this part</summary>`, () =>
      this.rawNode(path, node),
    )}`;
  }

  /** The first item of each repeat around a part, as the preview has it, by name. */
  private itemsAround(path: Path): Node {
    const values: Node = {};
    if (!this.draft) return values;
    for (const loop of d.loopsAt(this.draft, path)) {
      const node = d.getAt(this.draft.render, loop.path) as Node;
      values[loop.name] = this.itemsOf(node, values)[0];
    }
    return values;
  }

  /** What a repeat goes through in the preview, or a `$find` looks in. */
  private itemsOf(node: Node, around: Node): unknown[] {
    const source = d.sourceOf(node);
    const item = d.itemOf(source);
    const list = item === undefined ? this.sample(stringOf(source)) : d.valueOfItem(item, around);
    if (!Array.isArray(list)) return [];
    return d.kept(list, node.where, (value) => {
      const from = d.itemOf(value);
      if (from !== undefined) return d.valueOfItem(from, around) ?? (value as Node).default;
      const param = d.paramOf(value);
      return param === undefined ? value : this.sample(param);
    });
  }

  /** What a `$if` asks, in words. */
  protected conditionText(asked: unknown, path: Path): string {
    const item = d.itemOf(asked);
    if (item === undefined) return givenText(String(asked), this.params[String(asked)]);
    const kind = this.draft && d.itemsAt(this.draft, path).find((one) => one.item === item)?.kind;
    return givenText(item.replace(".", "'s ").replaceAll("_", " "), kind);
  }

  /** A value as the preview has it: the parameter's or the item's, where one of them gives it. */
  protected shownOf(value: unknown, path: Path): unknown {
    const item = d.itemOf(value);
    if (item === undefined) return this.sample(d.paramOf(value)) ?? value;
    return d.valueOfItem(item, this.itemsAround(path)) ?? (value as Node).default;
  }

  private get selectedPath(): Path {
    return this.selection.kind === "node" ? this.selection.path : [];
  }

  /** The fields an item must have, each with its value, for a repeat of only some, or to find one. */
  private wheres(path: Path, node: Node) {
    const draft = this.draft!;
    const fields = d.fieldsOf(d.ofList(draft, path, d.sourceOf(node)));
    const where = isNode(node.where) ? node.where : {};
    const set = (next: Node) =>
      this.setNode(path, d.withWhere(node, next), `${path.join(".")}.where`);
    const left = fields.filter(([name]) => !Object.hasOwn(where, name));
    const scalars = Object.entries(this.params).filter(
      ([, param]) => d.fieldsOf({ param })[0] !== undefined,
    );
    const givers = [
      ...scalars.map(([name]) => ({ value: JSON.stringify({ $param: name }), label: name })),
      ...d
        .itemsAt(draft, path)
        .filter(({ kind }) => d.fieldsOf({ kind })[0] !== undefined)
        .map(({ item }) => ({ value: JSON.stringify({ $item: item }), label: eachText(item) })),
    ];
    const rows = Object.entries(where).map(([field, value]) => {
      const kind = fields.find(([name]) => name === field)?.[1];
      const fixed = !isNode(value);
      const plain = (text: string): unknown =>
        kind?.type === "number"
          ? Number(text)
          : kind?.type === "boolean"
            ? text.trim() === "true"
            : text;
      return html`<div class="bar">
        ${choose(
          "Only where",
          field,
          [[field] as const, ...left].map(([name]) => ({ value: name, label: name })),
          (to) =>
            set(
              Object.fromEntries(
                Object.entries(where).map(([name, one]) => [name === field ? to : name, one]),
              ),
            ),
        )}
        ${choose(
          "is",
          fixed ? "" : JSON.stringify(value),
          [...givers, { value: "", label: "A value" }],
          (to) => set({ ...where, [field]: to ? (JSON.parse(to) as unknown) : plain("") }),
        )}
        ${
          fixed
            ? html`<ha-input
                label="Value"
                .value=${String(value as string | number | boolean)}
                @change=${(event: Event) =>
                  set({ ...where, [field]: plain((event.target as HTMLInputElement).value) })}
              ></ha-input>`
            : nothing
        }
        ${
          "$find" in node && Object.keys(where).length === 1
            ? nothing
            : iconButton("mdi:close", `Any ${field}`, () => {
                set(without(where, field));
              })
        }
      </div>`;
    });
    const first = left[0]?.[0];
    const start = first !== undefined && (givers.find(({ label }) => label === first) ?? givers[0]);
    return html`${rows}
    ${
      first === undefined
        ? nothing
        : html`<ha-button
            size="s"
            appearance="plain"
            @click=${() =>
              set({ ...where, [first]: start ? (JSON.parse(start.value) as unknown) : "" })}
            >${rows.length ? "And another field" : "Only some of them"}</ha-button
          >`
    }`;
  }

  /** What a `$find` draws where no item fits. */
  private ifNone(path: Path, node: Node) {
    const now = !("default" in node) ? "error" : node.default === null ? "nothing" : "other";
    return choose(
      "If none is found",
      now,
      [
        { value: "error", label: "Say so" },
        { value: "nothing", label: "Show nothing" },
        ...(now === "other" ? [{ value: "other", label: "What the YAML says" }] : []),
      ],
      (to) => {
        if (to === now || to === "other") return;
        const rest = without(node, "default");
        this.setNode(
          path,
          to === "nothing" ? { ...rest, default: null } : rest,
          `${path.join(".")}.default`,
        );
      },
    );
  }

  /** The form of a part repeated for each item of a list, or drawn for the one found in it. */
  private repeats(path: Path, node: Node) {
    const draft = this.draft!;
    const name = d.loopName(node);
    const keyOf = (list: unknown) => JSON.stringify(list);
    const wordsOf = (list: unknown) => {
      const item = d.itemOf(list);
      return item === undefined ? String(list) : eachText(item);
    };
    const finds = "$find" in node;
    const source = d.sourceOf(node);
    const lists: unknown[] = finds ? d.tablesAt(draft, path) : d.listsAt(draft, path);
    if (!lists.some((list) => keyOf(list) === keyOf(source))) lists.push(source);
    const items = this.itemsOf(node, this.itemsAround(path));
    const inside = [...path, "render"];
    const given = d.itemsAt(draft, inside).filter(({ item }) => item.split(".")[0] === name);
    return html`<div class="around">
      ${choose(
        finds ? "Find an item of" : "Repeat for each item of",
        keyOf(source),
        [
          ...lists.map((list) => ({ value: keyOf(list), label: wordsOf(list) })),
          ...(finds ? [] : [{ value: "new", label: "A new list" }]),
        ],
        (value) => {
          if (value === "new")
            return this.repeatOverNew(path, d.withWhere({ ...node, as: name }, {}));
          const list = JSON.parse(value) as unknown;
          // What it asks of an item stays while the items there have such a field.
          const names = d.fieldsOf(d.ofList(draft, path, list)).map(([field]) => field);
          const where = Object.entries(isNode(node.where) ? node.where : {});
          const still = where.filter(([field]) => names.includes(field));
          if (finds && !still.length && where[0]) still.push([names[0]!, where[0][1]]);
          this.setNode(
            path,
            d.withWhere({ ...d.throughList(node, list), as: name }, Object.fromEntries(still)),
            `${path.join(".")}.$each`,
          );
        },
      )}
      ${this.wheres(path, node)} ${finds ? this.ifNone(path, node) : nothing}
      <ha-input
        label=${finds ? "Call it" : "Call each one"}
        .value=${name}
        @change=${(event: Event) => {
          const input = event.target as HTMLInputElement;
          const to = d.slug(input.value);
          const taken = d.loopsAt(draft, path).some((loop) => loop.name === to);
          if (!to || to === name || taken || Object.hasOwn(this.params, to)) input.value = name;
          else this.edit(d.renameItem(draft, path, to));
        }}
      ></ha-input>
      ${
        items.length
          ? nothing
          : note(
              "info",
              isNode(node.where)
                ? "No item in the preview has that. Change the list, or what is asked of it, under Try it with."
                : "The list is empty in the preview, so nothing of this is drawn. Give it items under Try it with.",
            )
      }
      ${
        given.length
          ? html`<p class="dim">
              In the part, the link beside an option can set it by
              ${given.map(({ item }) => eachText(item)).join(", ")}.
            </p>`
          : nothing
      }
      ${this.wrapButtons(path, finds ? "Do not look for it" : "Do not repeat it", () => d.unwrap(draft, path, items[0]), source)}
    </div>`;
  }

  /** The form of a part shown only if a parameter, or a field of an item, is given. */
  private depends(path: Path, node: Node) {
    const draft = this.draft!;
    const keyOf = (asked: unknown) => (typeof asked === "string" ? asked : JSON.stringify(asked));
    const name = keyOf(node.$if);
    const item = d.itemOf(node.$if);
    const asks: unknown[] = [...d.conditionsOf(draft), ...d.itemConditionsAt(draft, path)];
    const always = !asks.some((asked) => keyOf(asked) === name);
    if (always) asks.push(node.$if);
    const value =
      item === undefined ? this.sample(name) : d.valueOfItem(item, this.itemsAround(path));
    const off =
      value === undefined || value === false || (Array.isArray(value) && value.length === 0);
    return html`<div class="around">
      ${choose(
        "Show only if",
        name,
        [
          ...asks.map((one) => ({ value: keyOf(one), label: this.conditionText(one, path) })),
          { value: "", label: "A new switch is on" },
        ],
        (to) => {
          const asked = asks.find((one) => keyOf(one) === to);
          if (asked) return this.setNode(path, { ...node, $if: asked }, `${path.join(".")}.$if`);
          const made = d.addSwitch(draft, "it");
          this.edit({
            ...made.draft,
            render: d.setAt(made.draft.render, path, { ...node, $if: made.name }),
          });
        },
      )}
      ${
        always && Object.hasOwn(this.params, name)
          ? note("info", `${name} always has a value, so this is always shown.`)
          : off
            ? note(
                "info",
                item === undefined
                  ? `In the preview this is not so, and it is not drawn. Change ${name} under Try it with.`
                  : "In the preview this is not so for the first item, and it is not drawn there.",
              )
            : nothing
      }
      ${this.wrapButtons(path, "Always show it", () => d.unwrap(draft, path), name)}
    </div>`;
  }

  /** To the part inside, to the parameter, and out of the repeat or condition. */
  private wrapButtons(path: Path, out: string, without: () => Draft, param: unknown) {
    const inner = d.getAt(this.draft?.render, [...path, "render"]);
    return html`<div class="bar wrap">
      ${
        isNode(inner)
          ? html`<ha-button
              size="s"
              @click=${() => (this.selection = { kind: "node", path: [...path, "render"] })}
            >
              Options of the part
            </ha-button>`
          : nothing
      }
      ${
        typeof param === "string" && Object.hasOwn(this.params, param)
          ? html`<ha-button
              size="s"
              appearance="plain"
              @click=${() => (this.selection = { kind: "param", name: param })}
            >
              Edit ${param}
            </ha-button>`
          : nothing
      }
      <ha-button size="s" appearance="plain" @click=${() => this.edit(without())}>${out}</ha-button>
    </div>`;
  }

  /** Repeats what is at `path`, or has the repeat there go, over a list declared for it. */
  protected repeatOverNew(path: Path, node?: Node, from = this.draft!): void {
    const { tangrams } = this.snapshot;
    const part = d.getAt(from.render, path);
    const entity = isNode(part) ? (part.entity ?? this.entityIn(part)) : undefined;
    const like = typeof entity === "string" ? entity : undefined;
    const { draft, name } = d.addList(from, like?.split(".")[0]);
    this.samples = { ...this.samples, [name]: this.someEntities(like) };
    this.edit(
      node
        ? { ...draft, render: d.setAt(draft.render, path, { ...node, $each: name }) }
        : d.repeat(draft, path, name, tangrams),
    );
  }

  /** Draws a part for the item of a list that a parameter names; the preview has the first one. */
  private findOneOf(path: Path, list: string | { $item: string }): void {
    const { draft, param } = d.findIn(this.draft!, path, list);
    const node = d.getAt(draft.render, path);
    const first = isNode(node)
      ? this.itemsOf(d.withWhere(node, {}), this.itemsAround(path))[0]
      : undefined;
    const field = isNode(node) && isNode(node.where) ? Object.keys(node.where)[0] : undefined;
    const value = isNode(first) && field !== undefined ? first[field] : undefined;
    if (param !== undefined && value !== undefined)
      this.samples = { ...this.samples, [param]: value };
    this.edit(draft);
  }

  /** The first entity that a tangram inside this one is given. */
  private entityIn(part: Node): unknown {
    return Object.values(isNode(part.params) ? part.params : {}).find(
      (value) => typeof value === "string" && Object.hasOwn(this.hass.states, value),
    );
  }

  private findMenu(path: Path, tables: readonly (string | { $item: string })[]) {
    return addMenu(
      "Find an item of a list",
      tables.map((list, i) => ({
        value: String(i),
        label: typeof list === "string" ? list : eachText(list.$item),
        icon: "mdi:format-list-bulleted",
      })),
      (value) => this.findOneOf(path, tables[Number(value)]!),
      "Find an item",
    );
  }

  /** The outermost part is drawn once, always: for one item of a list, if there is such a list. */
  private forOne(path: Path) {
    const tables = d.tablesAt(this.draft!, path);
    if (!tables.length) return nothing;
    return this.fold(
      "For one item of a list",
      html`<summary>For one item of a list</summary>`,
      () =>
        html`<p class="dim">Draw it for the item of a list that a parameter names.</p>
          <div class="bar wrap">${this.findMenu(path, tables)}</div>`,
    );
  }

  /** Repeats a part, or makes it depend on a parameter. */
  private around(path: Path, node: Node, type: string) {
    const draft = this.draft!;
    const lists = d.listsAt(draft, path);
    const tables = d.tablesAt(draft, path);
    const asks = [...d.conditionsOf(draft), ...d.itemConditionsAt(draft, path)];
    return this.fold(
      "Repeat, or show only if",
      html`<summary>Repeat, or show only if</summary>`,
      () =>
        html`<p class="dim">
            Repeat it for each item of a list, draw it for the one item that a parameter names, or
            show it only if something is given.
          </p>
          <div class="bar wrap">
            ${addMenu(
              "Repeat for each item of a list",
              [
                ...lists.map((list, i) => ({
                  value: String(i),
                  label: typeof list === "string" ? list : eachText(list.$item),
                  icon: "mdi:format-list-bulleted",
                })),
                { value: "new", label: "A new list", icon: "mdi:plus" },
              ],
              (value) => {
                if (value === "new") return this.repeatOverNew(path);
                this.edit(d.repeat(draft, path, lists[Number(value)]!, this.snapshot.tangrams));
              },
              "Repeat for each",
            )}
            ${tables.length ? this.findMenu(path, tables) : nothing}
            ${addMenu(
              "Show only if something is given",
              [
                ...asks.map((asked, i) => ({
                  value: `=${i}`,
                  label: this.conditionText(asked, path),
                  icon: "mdi:link-variant",
                })),
                { value: "new", label: "A new switch is on", icon: "mdi:plus" },
              ],
              (value) => {
                if (value !== "new")
                  return this.edit(d.showIf(draft, path, asks[Number(value.slice(1))]!));
                const made = d.addSwitch(
                  draft,
                  type === "tangram" ? stringOf(node.tangram) || type : type,
                );
                this.edit(d.showIf(made.draft, path, made.name));
              },
              "Show only if",
            )}
          </div>`,
    );
  }

  /** The themes a part's `theme` can name. */
  private get themeChoices(): ThemeChoice[] {
    return themeChoices(this.hass, this.snapshot);
  }

  /** A part's options in the four tabs; the first group of a tab is open. */
  private tabbed(path: Path, base: Node, type: string, inSection: boolean) {
    const range = rangeOf(this.width);
    const node = this.onlyHere ? viewAt(base, range) : base;
    const groups: (OptionGroup | typeof PLACE)[] = optionGroups(
      type,
      this.entityOf(node),
      this.themeChoices,
    );
    if (inSection && type !== "popup" && type !== "nav_bar") groups.push({ ...PLACE, tab: "look" });
    const tabOf = (group: OptionGroup) => group.tab ?? "general";
    const tabs = TABS.filter((tab) => groups.some((group) => tabOf(group) === tab));
    const tab = tabs.includes(this.tab) ? this.tab : tabs[0];
    const shown = groups.filter((group) => tabOf(group) === tab);
    return html`${tabBar(
      tabs.map((one) => ({ value: one, label: TAB_LABELS[one] })),
      tab!,
      (one) => (this.tab = one),
    )}
    ${
      this.onlyHere
        ? note(
            "info",
            html`Options changed here apply only while the card is ${rangeText(range)}, as a
            condition under Conditions. Parts added, moved or removed apply at every width.`,
          )
        : nothing
    }
    ${shown.map((group, index) => this.group(path, node, group, index === 0))}`;
  }

  /** Its entity, or its area: its own, or the sample of the parameter that gives it. */
  private entityOf(node: Node, key: "entity" | "area" = "entity"): string | undefined {
    const value = this.shownOf(node[key], this.selectedPath);
    return typeof value === "string" && value ? value : undefined;
  }

  private moveBy(path: Path, by: number): void {
    const moved = d.move(this.draft!, path, by);
    if (moved === this.draft) return;
    this.edit(moved);
    this.selection = {
      kind: "node",
      path: [...path.slice(0, -1), Number(path.at(-1)) + by],
    };
  }

  private rawNode(path: Path, node: unknown) {
    return this.form({ name: "yaml", title: " ", selector: { object: {} } }, node, (value) => {
      if (isNode(value)) this.setNode(path, value, `yaml:${path.join(".")}`);
    });
  }

  /** Another type for the whole tangram, from a menu beside its title. */
  private rootType(type: string) {
    return moreMenu(
      Object.keys(COMPONENT_LEVEL).map((other) => ({
        value: other,
        label: labelFor(other),
        icon: other === type ? "mdi:check" : "mdi:blank",
      })),
      (next) => {
        if (next === type) return;
        const entity = d.getAt(this.draft?.render, ["entity"]);
        const render = d.starter(next, this.anEntity(next));
        if (entity !== undefined && "entity" in render) render.entity = entity;
        this.edit({
          ...this.draft,
          level: d.levelOf(render, this.snapshot.tangrams),
          render,
        });
      },
      "Change type",
      "mdi:swap-horizontal",
    );
  }

  private group(path: Path, node: Node, group: OptionGroup | typeof PLACE, open: boolean) {
    const block = group.title === PLACE.title ? "grid_options" : (group as OptionGroup).block;
    const holder = block ? node[block] : node;
    const bound = block !== undefined && d.isGiven(holder);
    // The link for the whole block is the first line inside: a control in a summary would be
    // a control inside a control.
    const summary = html`<summary>${group.title}</summary>`;
    const whole =
      block && BLOCKS.includes(block) && !(group as OptionGroup).more
        ? html`<div class="bar whole">
            <span class="grow dim"
              >All of ${block === "style" ? "its style" : group.title.toLowerCase()}</span
            >
            ${this.link([...path, block], { type: block }, holder)}
          </div>`
        : nothing;
    if (bound) {
      return html`<details open>
        ${summary} ${whole}
        <div class="option">${this.bound(holder, group.title)}</div>
      </details>`;
    }
    if (block === "grid_options" && this.haLayout && !d.hasReference(holder)) {
      const content = () => this.sizeEditor(path);
      return open ? content() : this.fold(group.title, summary, content);
    }
    const toggled = block !== undefined && group.fields.some((field) => isPseudo(field, block));
    const off = toggled && !isNode(holder);
    const fields = off ? group.fields.filter((field) => isPseudo(field, block)) : group.fields;
    const own = block === "menu" ? (MENU_ENTRIES as readonly string[]) : [];
    const content = () =>
      html`${whole}${fields
        .filter(({ name }) => !own.includes(name))
        .map((field) => this.option(path, node, field, block))}
      ${block === "menu" && !off ? this.menuEntries(path, node) : nothing}`;
    return open ? content() : this.fold(group.title, summary, content);
  }

  /**
   * A card's size in its section, in Home Assistant's own editor (its Layout tab), given the card as
   * a dashboard would have it so that it knows the size the card asks for.
   */
  private sizeEditor(path: Path) {
    const found = d.getAt(this.draft?.render, path);
    const base: Node = isNode(found) ? found : {};
    const key = [...path, "grid_options"].join(".");
    return html`<hui-card-layout-editor
      .hass=${this.hass}
      .config=${this.cardOf(this.resolve(base) as Node)}
      .sectionConfig=${SECTION}
      @value-changed=${(event: Change) => {
        event.stopPropagation();
        const next = (event.detail.value as Node).grid_options;
        const kept = isNode(next) && Object.keys(next).length ? next : undefined;
        this.setNode(path, d.setAt(base, ["grid_options"], kept), key);
      }}
    ></hui-card-layout-editor>`;
  }

  private card: { json: string; config: Node } | undefined;
  /** The same object while the card is the same, so that its preview is not made again. */
  private cardOf(node: Node): Node {
    const config = cardConfig(node);
    const json = JSON.stringify(config);
    if (this.card?.json !== json) this.card = { json, config };
    return this.card.config;
  }

  /** Drawn only while open: the fields of everything at once would be slow. */
  private fold(title: string, summary: TemplateResult, content: () => TemplateResult) {
    const open = this.unfolded.includes(title);
    return html`<details
      .open=${live(open)}
      @toggle=${(event: Event) => {
        const now = (event.target as HTMLDetailsElement).open;
        if (now === this.unfolded.includes(title)) return;
        this.unfolded = now
          ? [...this.unfolded, title]
          : this.unfolded.filter((other) => other !== title);
      }}
    >
      ${summary} ${open ? content() : nothing}
    </details>`;
  }

  /** For the editors of conditions and menus, which are elements of their own. */
  private readonly links: Links = {
    link: (at, kind, value) => this.link(at, kind, value),
    bound: (value, option) => this.bound(value, option),
    resolve: (value) => this.resolve(value),
  };
  private resolve(value: unknown): unknown {
    const name = d.paramOf(value);
    if (name !== undefined) return this.sample(name);
    if (d.itemOf(value) !== undefined) return this.shownOf(value, this.selectedPath);
    if (Array.isArray(value)) return value.map((item) => this.resolve(item));
    if (!isNode(value)) return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, this.resolve(child)]),
    );
  }

  private menuEntries(path: Path, node: Node) {
    return html`<tgs-menu-editor
      .hass=${this.hass}
      .value=${node.menu}
      .entity=${this.entityOf(node)}
      .links=${this.links}
      .path=${[...path, "menu"]}
      @value-changed=${(event: Change) => {
        event.stopPropagation();
        this.setOption(
          path,
          { ...node, menu: event.detail.value },
          "menu",
          [...path, "menu"].join("."),
        );
      }}
    ></tgs-menu-editor>`;
  }

  /** The conditions of a component, or the options that they change. */
  private conditional(path: Path, node: Node, name: "visibility" | "when") {
    const at = [...path, name];
    const set = (event: Change) => {
      event.stopPropagation();
      const value: unknown = event.detail.value;
      const empty = value == null || (Array.isArray(value) && value.length === 0);
      this.setNode(path, d.setAt(node, [name], empty ? undefined : value), at.join("."));
    };
    if (name === "when") {
      const type = String(node.type);
      return html`<h3>Change options when</h3>
        <tgs-when-editor
          .hass=${this.hass}
          .value=${node.when}
          .entity=${this.entityOf(node)}
          .links=${this.links}
          .path=${at}
          .node=${node}
          .groups=${optionGroups(type, this.entityOf(node), this.themeChoices)}
          @value-changed=${set}
        ></tgs-when-editor>`;
    }
    const given = d.isGiven(node.visibility);
    return html`<div class="bar">
        <h3 class="grow">Show when</h3>
        ${this.link(at, { type: "conditions" }, node.visibility)}
      </div>
      ${
        given
          ? this.bound(node.visibility, labelFor(name))
          : html`<tgs-conditions-editor
              .hass=${this.hass}
              .value=${node.visibility}
              .entity=${this.entityOf(node)}
              .links=${this.links}
              .path=${at}
              @value-changed=${set}
            ></tgs-conditions-editor>`
      }`;
  }

  /** One option: its field, and whether a parameter sets it. */
  private option(path: Path, node: Node, field: Field, block: string | undefined) {
    if (!block && (field.name === "visibility" || field.name === "when")) {
      // Conditions are the component's own at every width, never the view at one.
      return this.conditional(path, d.getAt(this.draft?.render, path) as Node, field.name);
    }
    const at: Path = block ? [...path, block, field.name] : [...path, field.name];
    const raw = isPseudo(field, block) ? undefined : d.getAt(node, at.slice(path.length));
    const bound = d.isGiven(raw);
    const kind =
      isPseudo(field, block) || block === "grid_options" ? undefined : paramFor(field, raw);
    // What a field cannot show is edited as YAML.
    const special =
      asYaml(field, raw) || d.hasReference(raw) || (block === "grid_options" && raw === "full");
    const shown: Field = special ? { ...field, selector: { object: {} } } : field;
    const key = at.join(".");
    const plain: Field = { ...field, selector: { object: {} } };
    const set = (value: unknown) =>
      this.setOption(path, withField(node, plain, value, block), block ?? optionOf(field), key);
    if (!block && field.name === "features" && !bound) {
      return html`<div class="option">
        <tgs-features-editor
          class="grow"
          .hass=${this.hass}
          .value=${raw}
          .entity=${this.entityOf(node)}
          .area=${this.entityOf(node, "area")}
          @value-changed=${(event: Change) => {
            event.stopPropagation();
            set(event.detail.value);
          }}
        ></tgs-features-editor>
        ${kind ? this.link(at, kind, raw) : nothing}
      </div>`;
    }
    if (!block && isMaker(field.name) && !bound) {
      return html`<tgs-rows-from-editor
        .hass=${this.hass}
        .maker=${field.name}
        .value=${raw}
        .links=${this.links}
        .path=${at}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          set(event.detail.value);
        }}
      ></tgs-rows-from-editor>`;
    }
    if (isMap(raw) && mappable(field) && !d.hasReference(raw)) {
      return html`<tgs-map-editor
        .hass=${this.hass}
        .value=${raw}
        .field=${field}
        .entity=${this.entityOf(node)}
        .path=${at}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          set(event.detail.value);
        }}
      ></tgs-map-editor>`;
    }
    const toggle = !bound && isNode(shown.selector) && "boolean" in shown.selector;
    return html`<div class=${toggle ? "option toggle" : "option"}>
        ${
          !bound
            ? this.form(
                shown,
                special ? raw : fieldValue(node, field, block),
                (value) =>
                  this.setOption(
                    path,
                    withField(node, shown, value, block),
                    block ?? optionOf(field),
                    key,
                  ),
                helpText(String(node.type), field.name, block),
              )
            : this.bound(raw, label(field))
        }
        ${
          !bound && !isPseudo(field, block) && block !== "grid_options"
            ? mapSwitch(field, raw, set)
            : nothing
        }
        ${kind || bound ? this.link(at, kind ?? { type: "string" }, raw) : nothing}
      </div>
      ${this.otherwise(at, field, raw)}`;
  }

  /** One option of a part changed: at every width, or only at the one shown. */
  private setOption(path: Path, next: Node, name: string, key: string): void {
    if (!this.onlyHere) return this.setNode(path, next, key);
    const base = d.getAt(this.draft?.render, path);
    if (!isNode(base)) return;
    this.setNode(path, setAtWidth(base, rangeOf(this.width), name, next[name]), key);
  }

  /** What gives an option its value, in place of its field: a parameter, or an item of a repeat. */
  private bound(value: unknown, option: string) {
    const name = d.paramOf(value);
    const item = d.itemOf(value) ?? "";
    const go = (event: Event) => {
      event.preventDefault();
      if (name !== undefined) this.selection = { kind: "param", name };
      else {
        const loops = d.loopsAt(this.draft!, this.selectedPath);
        const loop = loops.findLast((one) => one.name === item.split(".")[0]);
        if (loop) this.selection = { kind: "node", path: loop.path };
      }
    };
    return html`<div class="bound">
      <ha-icon icon=${name === undefined ? "mdi:repeat" : "mdi:link-variant"}></ha-icon>
      <span class="grow"
        >${option}: set by <a href="#" @click=${go}>${name ?? eachText(item)}</a></span
      >
    </div>`;
  }

  /** What an option is for an item that leaves out the field that sets it. */
  private otherwise(at: Path, field: Field, value: unknown) {
    const item = d.itemOf(value);
    if (item === undefined || !isNode(value)) return nothing;
    const kind = d.itemsAt(this.draft!, at).find((one) => one.item === item)?.kind;
    const sure = !item.includes(".") || kind?.required === true || kind?.default !== undefined;
    if (sure && value.default === undefined) return nothing;
    const own = asYaml(field, value.default) || d.hasReference(value.default);
    const title = `${label(field)} for one that has none`;
    return html`<div class="option">
      ${this.form(
        { ...field, title, required: false, ...(own && { selector: { object: {} } }) },
        value.default,
        (next) => {
          const empty = next === "" || next === null || next === undefined;
          const path = [...at, "default"];
          this.edit(
            { ...this.draft, render: d.setAt(this.draft?.render, path, empty ? undefined : next) },
            path.join("."),
          );
        },
      )}
    </div>`;
  }

  /** Chooses between a value of its own, a parameter, new or declared, and an item of a repeat. */
  private link(at: Path, kind: Node, value: unknown) {
    const option = labelFor(String(at.at(-1)));
    const bound = d.paramOf(value);
    const item = d.itemOf(value);
    const own = !d.isGiven(value);
    const suitable = Object.entries(this.params)
      .filter(([name, param]) => name === bound || (isNode(param) && alike(kind, param)))
      .map(([name]) => name);
    const items = [
      { value: "own", label: "The same in every use", on: own },
      ...(own ? [{ value: "new", label: "Let each use set it (new parameter)", on: false }] : []),
      ...suitable.map((name) => ({
        value: `=${name}`,
        label: `Set by ${name}`,
        on: name === bound,
      })),
      ...(this.draft ? d.itemsAt(this.draft, at) : [])
        .filter((one) => one.item === item || alike(kind, one.kind))
        .map((one) => ({
          value: `@${one.item}`,
          label: `Set by ${eachText(one.item)}`,
          on: one.item === item,
        })),
    ];
    return html`<ha-dropdown
      placement="bottom-end"
      @click=${(event: Event) => event.stopPropagation()}
      @wa-select=${(event: CustomEvent<{ item?: { value?: string } }>) => {
        event.stopPropagation();
        const value = event.detail.item?.value;
        if (value) this.choose(at, kind, value);
      }}
    >
      <ha-icon-button
        slot="trigger"
        class="link ${own ? "" : "on"}"
        .label=${`Parameter for ${option}`}
        title="Parameter"
      >
        <ha-icon icon=${own ? "mdi:link-variant-plus" : "mdi:link-variant"}></ha-icon>
      </ha-icon-button>
      ${items.map(
        ({ value, label, on }) =>
          html`<ha-dropdown-item value=${value}>
            <ha-icon slot="icon" icon=${on ? "mdi:check" : "mdi:blank"}></ha-icon>${label}
          </ha-dropdown-item>`,
      )}
    </ha-dropdown>`;
  }

  private choose(at: Path, kind: Node, value: string): void {
    const draft = this.draft!;
    const now = d.getAt(draft.render, at);
    if (value.startsWith("@")) {
      if (d.itemOf(now) === value.slice(1)) return;
      this.edit({ ...draft, render: d.setAt(draft.render, at, { $item: value.slice(1) }) });
    } else if (value === "own" && d.itemOf(now) !== undefined) {
      this.edit({ ...draft, render: d.setAt(draft.render, at, this.shownOf(now, at)) });
    } else if (value === "own") {
      this.edit(d.unbind(draft, at, this.sample(d.paramOf(d.getAt(draft.render, at)))));
    } else if (value === "new") {
      const { draft: next, name, sample } = d.expose(draft, at, kind);
      if (sample !== undefined) this.samples = { ...this.samples, [name]: sample };
      this.edit(next);
    } else this.edit(d.bind(draft, at, value.slice(1)));
  }

  /** A tangram inside this one: which, and what it declares. */
  private instanceOptions(path: Path, node: Node) {
    const { tangrams } = this.snapshot;
    // Set by a parameter, it is shown as the one the preview has.
    const by = d.paramOf(node.tangram) ?? d.itemOf(node.tangram);
    const named = stringOf(by === undefined ? node.tangram : this.sample(d.paramOf(node.tangram)));
    if (!named)
      return html`<p class="dim">
          ${by ? html`<strong>${by}</strong> sets which tangram this is.` : "No tangram is chosen."}
        </p>
        ${this.group(path, node, { title: "Conditions", fields: [VISIBILITY] }, false)}
        ${lookGroups(this.themeChoices).map((group) => this.group(path, node, group, false))}`;
    const id = idOf(named, tangrams) ?? named;
    const parsed = definitionSchema.safeParse(tangrams[id]?.definition);
    const given = isNode(node.params) ? node.params : {};
    const declared = parsed.success ? (parsed.data.params ?? {}) : {};
    const shown = withDefaults(declared, given);
    const fields = parsed.success ? paramsForm(parsed.data) : [];
    return html`<p class="dim">
        ${by ? html`<strong>${by}</strong> sets which tangram this is. In the preview it is` : "A use of"}
        <a href="/tangram-studio/${id}" target="_blank">${id}</a>.
        ${by ? nothing : "Changing that tangram changes this too."}
      </p>
      ${parsed.success ? nothing : note("error", `There is an error in ${id}.`)}
      ${fields.map((field) => {
        const param = declared[field.name]!;
        const at = [...path, "params", field.name];
        const raw = given[field.name];
        const bound = d.isGiven(raw);
        const special = d.hasReference(raw) || asYaml(field, raw);
        const kind = kindOf(param);
        const toggle = !bound && !special && param.type === "boolean";
        return html`<div class=${toggle ? "option toggle" : "option"}>
            ${
              !bound
                ? this.form(
                    special
                      ? { name: field.name, selector: { object: {} } }
                      : { ...field, conditions: param.type === "conditions" },
                    shown[field.name],
                    (value) => {
                      const empty = value === "" || value === null || value === undefined;
                      const next = d.setAt(node, ["params", field.name], empty ? undefined : value);
                      this.setNode(path, next, at.join("."));
                    },
                    param.description,
                  )
                : this.bound(raw, label(field))
            }
            ${this.link(at, kind, raw)}
          </div>
          ${this.otherwise(at, field, raw)}`;
      })}
      ${this.group(path, node, { title: "Conditions", fields: [VISIBILITY] }, false)}
      ${lookGroups(this.themeChoices).map((group) => this.group(path, node, group, false))}`;
  }

  private paramInspector(name: string) {
    const param = this.params[name];
    if (!isNode(param)) return note("error", "Edit this in the YAML.");
    const set = (next: Node) => this.edit(d.setParam(this.draft!, name, next), `param:${name}`);
    const fields = fieldsOfParam(param);
    const uses = d.usesOfParam(this.draft!, name);
    const data: Node = {
      ...param,
      ...(param.domain !== undefined && { domain: [param.domain].flat() }),
    };
    return html`<div class="bar head">
        <h2 class="grow">Parameter</h2>
        ${iconButton("mdi:delete-outline", "Remove", () => {
          this.edit(d.removeParam(this.draft!, name, this.sample(name)));
          this.selection = { kind: "node", path: [] };
        })}
      </div>
      ${this.nameField(name, (to) => {
        this.edit(d.renameParam(this.draft!, name, to));
        if (Object.hasOwn(this.samples, name)) {
          this.samples = { ...this.samples, [to]: this.samples[name] };
        }
        this.selection = { kind: "param", name: to };
      })}
      ${fields.map((field) =>
        this.form(
          asYaml(field, data[field.name]) ? { ...field, selector: { object: {} } } : field,
          "boolean" in (field.selector ?? {}) ? Boolean(data[field.name]) : data[field.name],
          (value) => {
            if (field.name === "type") {
              // The rest belongs to the old type.
              const { description, required } = param;
              const next: Node = { type: value };
              if (value === "enum") next.options = ["one", "two"];
              if (value === "list") next.of = { type: "entity" };
              if (description !== undefined) next.description = description;
              if (required !== undefined) next.required = required;
              set(next);
              return;
            }
            const empty =
              value === "" ||
              value === undefined ||
              value === null ||
              (value === false && field.name === "required") ||
              (Array.isArray(value) && value.length === 0);
            set(d.setAt(param, [field.name], empty ? undefined : value));
          },
        ),
      )}
      ${param.type === "list" ? this.listItems(param, set) : nothing}
      <h3>Sets</h3>
      ${
        uses.length
          ? html`<ul class="uses">
              ${uses.map((path) => html`<li>${path.join(" › ")}</li>`)}
            </ul>`
          : html`<p class="dim">
              Nothing yet. Choose it with the link beside an option, or use { $param: ${name} } in
              YAML, or \${${name}} inside a text.
            </p>`
      }`;
  }

  /** What each item of a list parameter is: one value, or a few fields. */
  private listItems(param: Node, set: (next: Node) => void) {
    const of = isNode(param.of) ? param.of : { type: "entity" };
    const single = typeof of.type === "string";
    const types = PARAM_TYPES.map((value) => ({ value, label: labelFor(value) }));
    const typeSelect = (value: unknown, label: string, change: (type: string) => void) =>
      choose(label, String(value), types, change);
    const setOf = (next: Node) => set({ ...param, of: next });
    const fields = single ? [] : Object.entries(of);
    return html`<h3>Each item</h3>
      <div class="bar">
        ${choose(
          "Each item is",
          single ? "one" : "fields",
          [
            { value: "one", label: "One value" },
            { value: "fields", label: "A few fields" },
          ],
          (value) => setOf(value === "one" ? { type: "entity" } : { name: { type: "string" } }),
        )}
        ${single ? typeSelect(of.type, "Type of each item", (type) => setOf({ type })) : nothing}
      </div>
      ${fields.map(
        ([name, field]) =>
          html`<div class="bar">
            <ha-input
              label="Field name"
              .value=${name}
              @change=${(event: Event) => {
                const to = d.slug((event.target as HTMLInputElement).value);
                if (!to || to === name || Object.hasOwn(of, to)) return;
                setOf(Object.fromEntries(fields.map(([k, v]) => [k === name ? to : k, v])));
              }}
            ></ha-input>
            ${typeSelect(isNode(field) ? field.type : "", `Type of ${name}`, (type) =>
              setOf({ ...of, [name]: { type } }),
            )}
            <label class="check">
              <ha-checkbox
                .checked=${isNode(field) && field.required === true}
                @change=${(event: Event) => {
                  const required = (event.target as HTMLInputElement).checked;
                  const next = { ...(isNode(field) ? field : {}) } as Node;
                  if (required) next.required = true;
                  else delete next.required;
                  setOf({ ...of, [name]: next });
                }}
              ></ha-checkbox
              >Required
            </label>
            ${iconButton(
              "mdi:delete-outline",
              `Remove ${name}`,
              () => {
                const rest = Object.fromEntries(fields.filter(([k]) => k !== name));
                if (Object.keys(rest).length) setOf(rest);
              },
              fields.length === 1,
            )}
          </div>`,
      )}
      ${
        single
          ? nothing
          : html`<ha-button
              appearance="plain"
              @click=${() => setOf({ ...of, [d.unique("field", Object.keys(of))]: { type: "string" } })}
            >
              <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add a field
            </ha-button>`
      }
      ${this.form(
        { name: "of", title: "Each item, in full (YAML)", selector: { object: {} } },
        of,
        (value) => isNode(value) && setOf(value),
      )}
      <p class="dim">
        To repeat a part for each item, select it and open Repeat, or show only if. The link beside
        an option of the part then sets it by the item.
      </p>`;
  }

  private slotInspector(name: string) {
    const slot = this.slots[name];
    if (!isNode(slot)) return note("error", "Edit this in the YAML.");
    const fields: Field[] = [
      { name: "accepts", selector: select(SLOT_TYPES, true) },
      { name: "max", selector: { number: { min: 1, mode: "box" } } },
      { name: "required", selector: { boolean: {} } },
      { name: "description", selector: { text: {} } },
    ];
    return html`<div class="bar head">
        <h2 class="grow">Slot</h2>
        ${iconButton("mdi:delete-outline", "Remove", () => {
          this.edit(d.removeSlot(this.draft!, name));
          this.selection = { kind: "node", path: [] };
        })}
      </div>
      <p class="dim">A place that each use fills with components of its own.</p>
      ${this.nameField(name, (to) => {
        this.edit(d.renameSlot(this.draft!, name, to));
        this.selection = { kind: "slot", name: to };
      })}
      ${fields.map((field) =>
        this.form(
          field,
          field.name === "required"
            ? Boolean(slot.required)
            : field.name === "accepts"
              ? [slot.accepts].flat()
              : slot[field.name],
          (given) => {
            // One kind is written alone; a slot always takes something.
            const value =
              field.name === "accepts" && Array.isArray(given)
                ? given.length > 1
                  ? given
                  : (given[0] ?? slot.accepts)
                : given;
            const empty = value === "" || value === undefined || value === null || value === false;
            this.edit(
              d.setSlot(this.draft!, name, d.setAt(slot, [field.name], empty ? undefined : value)),
              `slot:${name}.${field.name}`,
            );
          },
        ),
      )}`;
  }

  private nameField(name: string, rename: (to: string) => void) {
    const taken = [...Object.keys(this.params), ...Object.keys(this.slots)];
    return html`<ha-input
      label="Name"
      .value=${name}
      @change=${(event: Event) => {
        const input = event.target as HTMLInputElement;
        const to = d.slug(input.value);
        if (!to || to === name || taken.includes(to)) input.value = name;
        else rename(to);
      }}
    ></ha-input>`;
  }

  private aboutInspector() {
    const { draft, roots } = this;
    const instances = roots ? instancesOf(this.tangram, roots, this.snapshot.tangrams) : undefined;
    const olds = namesOf(this.tangram, this.snapshot.tangrams).slice(1);
    return html`<div class="bar head"><h2 class="grow">About</h2></div>
      ${this.form(
        { name: "description", selector: { text: { multiline: true } } },
        draft?.description ?? "",
        (value) => {
          const next = { ...draft, description: value };
          if (!value) delete next.description;
          this.edit(next, "description");
        },
      )}
      ${this.form(
        { name: "level", required: true, selector: select(["part", "card", "section"]) },
        draft?.level,
        (value) => this.edit({ ...draft, level: value }),
      )}
      <p class="dim">A tangram holds others of its own level or below.</p>
      <h3>Used in</h3>
      ${
        instances === undefined
          ? html`<p class="dim">Reading the dashboards…</p>`
          : instances.length
            ? this.uses(instances)
            : html`<p class="dim">Nowhere yet.</p>`
      }
      ${
        olds.length
          ? html`<h3>Old names</h3>
              <p class="dim">
                ${olds.join(", ")}. An old name is freed by itself, some minutes after the last
                place that uses it is gone.
              </p>`
          : nothing
      }
      ${this.lineage()}
      <h3>To use it</h3>
      <p class="dim">
        ${toUse(this.tangram, typeof draft?.level === "string" ? draft.level : undefined)}
      </p>`;
  }

  /** The tangram this one extends, and those that extend it. */
  private lineage() {
    const { tangrams } = this.snapshot;
    const from = this.draft?.extends;
    const by = extendersOf(this.tangram, tangrams);
    const link = (id: string) => html`<a href="/tangram-studio/${id}">${id}</a>`;
    return html`${
      typeof from === "string"
        ? html`<h3>Extends</h3>
            <p class="dim">
              ${link(from)}: only what differs is kept here, and what does not follows it.
            </p>`
        : nothing
    }
    ${
      by.length
        ? html`<h3>Extended by</h3>
            <p class="dim">
              ${by.map((id, index) => html`${index ? ", " : ""}${link(id)}`)}: a change here reaches
              what they leave as it is.
            </p>`
        : nothing
    }`;
  }

  /** Where it is used, by view: one row for each use, with what it sets itself. */
  private uses(instances: Instance[]) {
    const views = new Map<string, Instance[]>();
    for (const place of instances)
      views.set(place.where, [...(views.get(place.where) ?? []), place]);
    return html`${[...views].map(
      ([where, places]) =>
        html`<h4 class="where-used"><a href=${places[0]!.url} target="_blank">${where}</a></h4>
          <table class="uses-table">
            ${places.map((place) => this.use(place))}
          </table>`,
    )}`;
  }

  /** One use: what it sets itself, and a way to see it so. */
  private use(place: Instance) {
    const own = Object.entries(place.params);
    const literal = Object.fromEntries(own.filter(([, value]) => !d.hasReference(value)));
    const slots = Object.keys(place.slots);
    return html`<tr>
      <td>
        ${place.as ? html`<span class="dim">as ${place.as}</span>` : nothing}
        ${
          place.through
            ? html`<span class="dim">through a parameter</span>`
            : own.length || slots.length
              ? html`${own.map(
                  ([name, value]) =>
                    html`<span class="set"><span class="dim">${name}</span> ${short(value)}</span>`,
                )}
                ${slots.map(
                  (name) =>
                    html`<span class="set"
                      ><span class="dim">${name}</span> ${(place.slots[name] as unknown[]).length}
                      in its slot</span
                    >`,
                )}`
              : html`<span class="dim">Everything from the tangram</span>`
        }
      </td>
      <td class="act">
        ${iconButton(
          "mdi:eye-outline",
          "Preview it like this",
          () => {
            this.showVariant(undefined);
            this.samples = literal;
            this.showView("build");
          },
          !Object.keys(literal).length,
        )}
      </td>
    </tr>`;
  }

  private yamlInspector() {
    if (this.inFile && this.base?.writable) {
      const shown = this.textError === undefined ? this.fileText : this.text;
      return html`<div class="bar head"><h2 class="grow">${this.base.file}</h2></div>
        ${this.textError === undefined ? nothing : note("error", this.textError)}
        ${
          shown === undefined
            ? html`<p class="dim">
                ${
                  this.text === undefined
                    ? "Reading the file…"
                    : "These changes cannot be put into the text of the file. Undo them to edit it."
                }
              </p>`
            : html`<ha-code-editor
                mode="yaml"
                dir="ltr"
                .hass=${this.hass}
                .value=${shown}
                @value-changed=${(event: CustomEvent<{ value: string }>) => {
                  event.stopPropagation();
                  if (event.detail.value !== shown) this.typed(event.detail.value);
                }}
              ></ha-code-editor>`
        }`;
    }
    return html`<div class="bar head"><h2 class="grow">YAML</h2></div>
      <p class="dim">The same format as a file in the tangram folder.</p>
      ${this.form(
        { name: "yaml", title: " ", selector: { object: {} } },
        this.draft && written(this.draft, this.snapshot.tangrams),
        (value) => {
          if (!isNode(value)) return;
          // The id is how dashboards find it.
          const { definition, problem } = wholeOf(
            { ...value, tangram: this.tangram },
            this.snapshot.tangrams,
          );
          if (problem) this.message = { error: true, text: `Not taken: ${problem}.` };
          else this.edit(definition, "yaml");
        },
      )}`;
  }

  /** One field of Home Assistant's own form. */
  private form(field: Field, value: unknown, set: (value: unknown) => void, helper?: string) {
    if (field.conditions) {
      return html`<div class="grow">
        <h3>${label(field)}</h3>
        ${helper ? html`<p class="dim">${helper}</p>` : nothing}
        <tgs-conditions-editor
          .hass=${this.hass}
          .value=${value}
          @value-changed=${(event: Change) => {
            event.stopPropagation();
            set(event.detail.value);
          }}
        ></tgs-conditions-editor>
      </div>`;
    }
    if (isTemplate(value)) {
      return html`<ha-form
        .hass=${this.hass}
        .data=${{ [field.name]: value.template }}
        .schema=${this.schema(templateField(field))}
        .computeLabel=${label}
        .computeHelper=${() => TEMPLATE_HELP}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          const next: unknown = event.detail.value[field.name];
          if (next !== value.template) set(fromTemplateText(next));
        }}
      ></ha-form>`;
    }
    const schema = this.schema(field);
    return html`<ha-form
      .hass=${this.hass}
      .data=${{ [field.name]: value }}
      .schema=${schema}
      .computeLabel=${label}
      .computeHelper=${(shown: Field) => (shown.name === field.name ? helper : undefined)}
      @value-changed=${(event: Change) => {
        event.stopPropagation();
        const next = event.detail.value[field.name];
        if (JSON.stringify(next) !== JSON.stringify(value)) set(next);
      }}
    ></ha-form>`;
  }

  private readonly schemas = new Map<string, Field[]>();
  /** The same list each time, so the form does not start over. */
  private schema(field: Field): Field[] {
    const key = JSON.stringify(field);
    let schema = this.schemas.get(key);
    if (!schema) this.schemas.set(key, (schema = [field]));
    return schema;
  }

  // --- saving ----------------------------------------------------------------------------------
}
