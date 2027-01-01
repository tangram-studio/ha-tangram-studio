import { LitElement, html, nothing, type TemplateResult } from "lit";
import {
  PLACE,
  SPOT,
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
import {
  CONDITION_KINDS,
  KIND_ICONS,
  KIND_LABELS,
  isSet,
  newCondition,
  unsetTarget,
  type ConditionKind,
  type Target,
} from "../editor/conditions-model";
import "../editor/features-editor";
import "../editor/part-editor";
import { PLACE_SIZES, isPlain } from "../editor/place-model";
import { placeOf } from "../components/place";
import "../editor/place-editor";
import { headingLines } from "../editor/repeat-editor";
import { idsFound } from "../ha/entity-filter";
import "../editor/list-param-editor";
import type { DragList } from "../editor/drag";
import { domainChoices } from "../editor/filter-model";
import { kindsOf, type Kinds } from "../editor/kinds";
import "../editor/params-editor";
import "../editor/value-editors";
import { isLine, optionLine, valueEditor } from "../editor/values";
import { aloneIn, usualColumns } from "../components/columns";
import { sizeLine, sizeOf } from "../editor/size";
import { amongSubs, CONTROLS, JOINED, SHOWN, layoutOf } from "../editor/option-layout";
import {
  drawBox,
  lineOf,
  cssBox,
  optionsPanel,
  type Added,
  type Box,
  type Extra,
  type Host,
  type Listing,
  type More,
} from "../editor/options-panel";
import { listControl, optionRow, lineControl } from "../editor/rows";
import { labelFor, styleField, type Field } from "../editor/forms";
import { say } from "../editor/spoken";
import type { Links } from "../editor/form-element";
import type { Hass } from "../ha/types";
import { CHILDREN as LISTS, isNode, type Node } from "../schema/check";
import { isLibrary, listedBy } from "../cards/kinds";
import { COMPONENT_LEVEL, liveSourceSchema, type Level } from "../schema/components";
import { inGroups, isLive } from "../schema/found";
import { helpText } from "../schema/help";
import { isMet, definitionSchema, rootPart } from "../schema/tangram";
import { levelOf } from "../tangram/level";
import { automaticCategory, categoriesIn } from "./category";
import type { Snapshot } from "../tangram/registry-client";
import { idOf, MOST_AT_A_TIME, type RegistryEntry, type Tangrams } from "../tangram/resolve";
import * as d from "./draft";
import type { Draft, Group, Path, TreeNode } from "./draft";
import { inList, pathAfter } from "./grow";
import { mainLists, partOf, sideLists } from "./parts";
import { OPTION_WORDS, finds } from "./words";
import { type MockAction, type Mocks } from "./mock";
import "./export-dialog";
import "./preview";
import "./states-panel";
import { addRule, dropRule, ruleText, rulesOf, setIn, viewOf, withRule, type Rule } from "./rules";
import { CHILDREN, kindName, kindsInWords } from "../editor/parts-model";
import { findNode, trail } from "./builder-model";
import { themesOf, type Look } from "./themes";
import { same } from "../schema/same";
import { optionsOf, pieceName, type PartPiece } from "./piece-options";
import { hasSetting, type SettingsList } from "./settings-list";
import { asStyleValue, styleAsTheme, styleProblem, themeOfModes, styledAs } from "./style-values";
import { themeBox } from "./theme-box";
import {
  addMenu,
  iconButton,
  listHead,
  listing,
  moreMenu,
  note,
  retiredNote,
  panel,
  segments,
  searchBox,
  type Listed,
  type MenuItem,
} from "./ui";
import {
  type Change,
  type Selection,
  SLOT_TYPES,
  type Layout,
  stringOf,
  label,
  USE_CONDITIONS,
  select,
  alike,
  eachText,
  givenText,
  fieldsOfParam,
  typeWord,
} from "./editor-helpers";

import {
  globalThemes,
  themeChoices,
  themeList,
  themeOn,
  type Theme,
  type ThemeChoice,
} from "../tangram/themes";
import { styleVariables } from "../components/style";
import type { StyleConfig } from "../schema/components";
import { plainName, wholeOf, without, written } from "../tangram/extend";
import { HISTORY, retiredIn } from "../tangram/history";
import { extendersOf, namesIn, namesOf, type Root, type Usage } from "./usage";
import { toUse } from "./levels";
import { heldIn, usesOf } from "./library";
import { literalOf, usesList, valueWords } from "./uses";

/** The cards a group takes: what can stand in for any other card. */
const CARDS = CHILDREN.group![0]!.accepts;
/** What a rule cannot change: when the part is shown, and the rules themselves. */
const NOT_IN_RULES = ({ name }: Field): boolean => name === "visibility" || name === "when";
const THEMES = ["theme", "add_ons"];
type MenuOf = (items: readonly MenuItem[], pick: (value: string) => void) => TemplateResult;

/** Whether the list of Home Assistant's own themes is open. */
const THEIRS_FOLD = "theme:theirs";
/** Whether a part is shown as its YAML, in place of its options. */
const YAML = "yaml";

/** Lines under a title, as a group of a tab has it. */
const titled = (title: string, content: unknown): TemplateResult =>
  html`<section class="section" aria-label=${title}>
    <div class="title"><h3>${title}</h3></div>
    ${content}
  </section>`;
/** The line of a name that others refer to: kept as it was where the new one cannot be it. */
const named = (
  title: string,
  name: string,
  free: (to: string) => boolean,
  rename: (to: string) => void,
): TemplateResult =>
  optionRow({
    name: title,
    control: html`<input
      class="entry"
      type="text"
      aria-label=${title}
      .value=${name}
      @change=${(event: Event) => {
        const input = event.target as HTMLInputElement;
        const to = d.slug(input.value);
        if (!to || to === name || !free(to)) input.value = name;
        else rename(to);
      }}
    />`,
  });
/** A box whose text is taken once it is finished. */
const changed = (
  name: string,
  value: string,
  take: (text: string, input: HTMLInputElement) => void,
): TemplateResult =>
  html`<input
    class="entry"
    type="text"
    aria-label=${name}
    .value=${value}
    @change=${(event: Event) => {
      const input = event.target as HTMLInputElement;
      take(input.value, input);
    }}
  />`;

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
    ruled: { state: true },
    message: { state: true },
    asking: { state: true },
    busy: { state: true },
    naming: { state: true },
    unfolded: { state: true },
    text: { state: true },
    textError: { state: true },
    review: { state: true },
    saving: { state: true },
    askLeave: { state: true },
    trail: { state: true },
    renaming: { state: true },
    mocks: { state: true },
    variant: { state: true },
    look: { state: true },
    played: { state: true },
    copies: { state: true },
    namingVariant: { state: true },
    sideBySide: { state: true },
    testing: { state: true },
    finding: { state: true },
    lead: { attribute: false },
    layout: { type: String, reflect: true },
    pane: { state: true },
    tab: { state: true },
    listed: { state: true },
    boxes: { state: true },
    pieces: { state: true },
    shaping: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  declare roots: Root[] | undefined;
  declare tangram: string;
  declare draft: Draft | undefined;
  declare selection: Selection;
  /** Of a part's options. */
  declare tab: Tab;
  /** Which lines every box of options lists, once that was chosen for them all. */
  declare listed: Listed | undefined;
  /** The boxes that list others than the rest; they stay so from part to part. */
  declare boxes: Readonly<Record<string, Listed>>;
  /** The pieces of the part selected, as they are drawn. */
  declare pieces: PartPiece[];
  /** The values of a theme that shape the piece selected; `of` says which piece that is. */
  declare shaping: { of: string; names: string[] } | undefined;
  declare samples: Node;
  declare width: number;
  /** The rule whose options are shown, and the part it is of (`rules.ts`); none is always. */
  declare ruled: { path: Path; index: number } | undefined;
  declare message: { text: string; error?: boolean } | undefined;
  /** What to confirm before saving or deleting. */
  /** `standard`: once it is deleted, the library's has its name. */
  declare asking:
    | { what: "save" | "delete"; places: (Usage & { error?: string })[]; standard?: boolean }
    | undefined;
  declare busy: boolean;
  /** Naming a copy, or a part made a tangram of its own. */
  declare naming:
    { what: "copy" | "part"; path: Path; type: string; id: string; follow?: boolean } | undefined;

  /** Titles of the groups of options that are open; they stay so from part to part. */
  declare unfolded: string[];

  /** The text of the file, with the edits made to it as text. */
  declare text: string | undefined;
  declare textError: string | undefined;
  /** What is about to be written to the file. */
  declare review: { file: string; before: string; text: string }[] | undefined;
  declare renaming: { id: string; update: boolean } | undefined;
  /** What to save, once it is said: the name of a new one, and which of several. */
  declare saving: { name: string; rows: { id: string; on: boolean }[] } | undefined;
  /** Whether to ask what to do with a new tangram that is about to be left. */
  declare askLeave: boolean;
  /** The tangrams gone through to get here, outermost first, each with where it uses the next. */
  declare trail: { tangram: string; path: Path }[];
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
  /** Presses on the card do what they do on a dashboard, in place of building it. */
  declare testing: boolean;
  /** What a part's options are searched for. */
  declare finding: string;
  /** The start of the page's top row: the way back, and what the tangram is called. */
  declare lead: unknown;
  /** By the page's own width: the options beside the card, or on a phone one of them at a time. */
  declare layout: Layout;
  /** On a phone, the one shown. */
  declare pane: "card" | "options";
  /** The saved tangram this draft started from. */
  base: RegistryEntry | undefined;

  /** Every tangram, those with changes that are not saved as they are on their pages. */
  protected abstract get tangrams(): Tangrams;
  protected abstract anEntity(type: string): string | undefined;
  /** Two entities like this one, or of any kind, to repeat a part over. */
  protected abstract someEntities(like: string | undefined): string[];
  /** What adds beside or inside a part. */
  protected abstract adders(
    item: TreeNode,
  ): { value: string; label: string; icon: string; go: () => void }[];
  /** Asks for a part to put in a list. */
  protected abstract askFor(group: Group): void;
  /** What repeats a part or shows it only sometimes, in a few words. */
  protected abstract aroundText(item: TreeNode): string;
  /** A part's row, as the list of parts has it. */
  protected abstract dragListOf(group: Group): DragList;
  protected abstract partRow(row: TreeNode, marked: Path | undefined): TemplateResult;
  /** Opens the tangram used at `path`, with a way back here. */
  protected abstract openUsed(path: Path): void;
  /** Puts what the tangram used at `path` draws in its place, as parts of this one. */
  protected abstract separate(path: Path): void;
  protected abstract get editable(): boolean;
  /** Home Assistant with the made-up states. */
  protected abstract get formHass(): Hass;
  protected abstract edit(draft: Draft, key?: string): void;
  protected abstract get fileText(): string | undefined;
  protected abstract get inFile(): boolean;
  protected abstract get params(): Node;
  /** Old names of the inputs and slots of what it extends, which mean those still. */
  protected abstract get held(): readonly string[];
  /** Makes it a whole tangram of its own, which nothing of the library's is needed for. */
  protected abstract standAlone(): void;
  /** What the preview gives the inputs. */
  protected abstract get shownParams(): Node;
  protected abstract sample(name: string | undefined): unknown;
  protected abstract setNode(path: Path, node: unknown, key: string): void;
  protected abstract showVariant(name: string | undefined): void;
  protected abstract get slots(): Node;
  protected abstract titleOf(node: TreeNode): string;
  /** How wide a part is drawn in the preview, in px. */
  protected abstract drawnWidth(path: Path): number | undefined;
  /** The other lists that a part can go to. */
  protected abstract listsFor(node: TreeNode): { label: string; go: () => void }[];
  /** A part as one step of where another sits: its type, and its number in a list. */
  protected abstract stepOf(node: TreeNode): string;
  /** What is done with the part selected, beside its name. */
  protected abstract acts(item: TreeNode): unknown;
  /** Begins or ends the test of the card. */
  protected abstract test(on: boolean): void;
  /** What there is to do while the card is tested, in place of the options. */
  protected abstract testPanel(): TemplateResult;
  /** What the preview has for an input, or for all of them, to change. */
  protected abstract valueForm(only?: string): TemplateResult;
  /** A value of the preview in a few words. */
  protected abstract worth(value: unknown): string;
  /** Whether the part at `path` is in a list, or can be put in one. */
  protected abstract canList(path: Path): boolean;
  /** Goes on with the part at `path` in a list, which it is put in where it is in none. */
  protected abstract inAList(path: Path, then: (path: Path, draft: Draft) => void): void;
  protected abstract showView(view: "build" | "about" | "yaml"): void;

  /** The inspector's title: where the part sits, from the top, the part itself last. */
  private where(steps: TreeNode[]): TemplateResult {
    const shown = steps.slice(-3);
    const { piece } = this;
    return html`<h2
      class="where"
      tabindex="-1"
      title=${steps.map((step) => this.stepOf(step)).join(" › ")}
    >
      ${steps.length > shown.length ? html`<span class="dim">…</span><span class="dim">›</span>` : nothing}
      ${shown.map((step, at) =>
        at === shown.length - 1 && !piece
          ? html`<span class="here">${this.titleOf(step)}</span>`
          : html`<a
                class="dim"
                href="#"
                @click=${(event: Event) => {
                  event.preventDefault();
                  this.selection = { kind: "node", path: step.path };
                }}
                >${this.titleOf(step)}</a
              ><span class="dim">›</span>`,
      )}
      ${piece ? html`<span class="here">${pieceName(piece)}</span>` : nothing}
    </h2>`;
  }
  protected abstract typed(text: string): void;

  protected inspector(tree: TreeNode): TemplateResult {
    const { selection } = this;
    if (this.testing && selection.kind !== "about" && selection.kind !== "yaml")
      return this.testPanel();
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
    const steps = trail(tree, path);
    // What is right around it is said beside its name; the rest on the way is a step.
    const around: TreeNode[] = [];
    while (steps.at(-2 - around.length)?.inner) around.unshift(steps.at(-2 - around.length)!);
    if (kind === "if") around.push(item);
    const way = steps.filter((step) => !step.inner || step === item);
    const key = path.join(".");
    if (key !== this.keptOf) {
      this.keptOf = key;
      this.keeps.clear();
    }
    const head = html`<div class="bar head named">
      <div class="bar grow">
        ${this.where(way)}
        ${around.map(
          (one) =>
            html`<button class="tag label" title="Go to it" @click=${() => void this.toAround(one)}>
              ${this.aroundText(one)}
            </button>`,
        )}
      </div>
      ${this.editable ? html`<div class="acts">${this.acts(item)} ${this.nodeMenu(item)}</div>` : nothing}
    </div>`;
    const after = this.aroundBoxes(path, this.holders(path));
    if (kind === "slot") {
      // The part stays selected when the slot is given another name.
      return html`${head}${this.slotForm(type, () => {})}
      ${[...this.shownBox(path), ...after].map((box) => drawBox(this.lists, box))}`;
    }
    if (this.unfolded.includes(YAML) && kind !== "other")
      return html`${head}
        <div class="bar">
          <ha-button
            size="s"
            appearance="plain"
            class="flush"
            @click=${() => this.unfold(YAML, false)}
          >
            <ha-icon slot="start" icon="mdi:arrow-left"></ha-icon>Back to the options
          </ha-button>
        </div>
        ${this.rawNode(path, item.node)}`;
    if (kind === "each" || kind === "find" || kind === "if") {
      const node = item.node as Node;
      const repeat: Box = {
        title: "Repeat",
        own: 1,
        open: true,
        content: () =>
          html`<div class="lines">${this.repeatLine(path, node)} ${this.repeats(path, node)}</div>`,
      };
      return html`${head}
      ${[
        ...(kind === "if" ? [] : [repeat]),
        ...item.groups.map((group) => this.partsBox(group, item.groups.length > 1)),
        ...this.shownBox(path),
      ].map((box) => drawBox(this.lists, box))}`;
    }
    if (kind === "other")
      return html`${head}${[...this.shownBox(path), ...after].map((box) => drawBox(this.lists, box))}
      ${this.rawNode(path, item.node)}`;
    const node = item.node as Node;
    return html`${head}${
      kind === "tangram"
        ? this.instanceOptions(item, node, after)
        : this.tabbed(item, node, list === "cards", after)
    }`;
  }

  private keptOf = "";
  private readonly keeps = new Set<string>();
  /** Which lines the boxes of options list. */
  protected readonly lists: Listing = {
    listedIn: (title) => this.boxes[title] ?? this.listed,
    list: (title, listed) => (this.boxes = { ...this.boxes, [title]: listed }),
    kept: this.keeps,
  };

  /** What goes over the boxes: their two tabs, what they are searched for, and what they list. */
  private optionsBar(tabs: readonly Tab[], tab: Tab): TemplateResult {
    const alike = !Object.keys(this.boxes).length && !Object.keys(this.styleFolds).length;
    return html`<div class="bar options-bar">
      ${
        tabs.length > 1
          ? segments(
              "Options",
              tabs.map((one) => ({ value: one, label: TAB_LABELS[one] })),
              tab,
              (one) => (this.tab = one),
            )
          : html`<span class="grow"></span>`
      }
      ${searchBox("Find an option", this.finding, (text) => (this.finding = text))}
      ${listing(
        alike ? this.listed : undefined,
        (listed) => {
          this.listed = listed === "usual" ? undefined : listed;
          this.boxes = {};
          this.styleFolds = {};
          this.keeps.clear();
        },
        "usual",
      )}
    </div>`;
  }

  /** What repeats a part, as a box after its options. */
  private aroundBoxes(path: Path, around: readonly TreeNode[]): Box[] {
    const loops = around.filter(({ kind }) => kind !== "if");
    const lines = this.repeatLines(path, around);
    if (lines === nothing) return [];
    return [
      {
        title: "Repeat",
        said: loops.map((one) => this.aroundText(one)).join(", ") || "Drawn once",
        own: loops.length,
        ...(loops.length && { open: true }),
        content: () => lines,
      },
    ];
  }

  /** How often a part is drawn. */
  private repeatLines(path: Path, around: readonly TreeNode[]) {
    const loops = around.filter(({ kind }) => kind !== "if");
    const next = this.repeatLine(path, undefined, loops.length > 0);
    if (!loops.length && next === nothing) return nothing;
    return html`${loops.map(
      (one) =>
        html`<div class="lines" data-around=${one.path.join(".")}>
          ${this.repeatLine(one.path, one.node as Node)} ${this.repeats(one.path, one.node as Node)}
        </div>`,
    )}
    ${next}`;
  }

  /** The repeats and conditions that the part at `path` is right in, the outermost first. */
  private holders(path: Path): TreeNode[] {
    const steps = trail(d.outline(this.draft?.render, this.tangrams), path).slice(0, -1);
    const other = steps.findLastIndex(({ kind }) => !["each", "find", "if"].includes(kind));
    return steps.slice(other + 1);
  }

  /** The conditions of the part at `path` itself, the outermost first; not those of what it is in. */
  private conditionsOn(path: Path): TreeNode[] {
    const steps = trail(d.outline(this.draft?.render, this.tangrams), path);
    const other = steps.findLastIndex((step, i) => i < steps.length - 1 && !step.inner);
    return steps.slice(other + 1).filter(({ kind }) => kind === "if");
  }

  /** The same as a box, for what has no other options of when it is shown. */
  private shownBox(path: Path): Box[] {
    const { added, said } = this.showIfLines(path);
    if (!added.length) return [];
    return [
      {
        title: SHOWN,
        said: said ?? "Always",
        own: said === undefined ? 0 : 1,
        ...(said !== undefined && { open: true }),
        content: () => html`${added.map(({ content }) => content)}`,
      },
    ];
  }

  /** What a use must give for the part at `path` to be there, for one in a list. */
  private showIfLines(path: Path): { added: Added[]; said?: string } {
    const ifs = this.conditionsOn(path);
    if (ifs.length)
      return {
        added: ifs.map(({ path, node }) => ({
          content: this.dependsLine(path, node as Node),
          set: true,
        })),
        said: ifs
          .map(({ path, node }) => `If ${this.conditionText(d.askOf(node as Node), path)}`)
          .join(", "),
      };
    if (!inList(this.draft?.render, path).length) return { added: [] };
    const node = d.getAt(this.draft?.render, path);
    const what = isNode(node) ? stringOf(node.tangram) || stringOf(node.type) : "";
    return { added: [{ content: this.dependsLine(path, undefined, what || "it") }] };
  }

  /** To the lines of what repeats a part, or to those that show it only sometimes. */
  protected async toAround({ path, kind }: Pick<TreeNode, "path" | "kind">): Promise<void> {
    this.unfold(YAML, false);
    this.finding = "";
    this.ruled = undefined;
    this.tab = "general";
    this.lists.list(kind === "if" ? SHOWN : "Repeat", "usual");
    await this.updateComplete;
    const lines = [...this.renderRoot.querySelectorAll<HTMLElement>("[data-around]")];
    const there = lines.find((one) => one.dataset.around === path.join("."));
    there?.scrollIntoView({ block: "nearest" });
    there?.querySelector<HTMLElement>("ha-select")?.focus();
  }

  /** What can be done with a part of a list, as the rows of the card editors have it. */
  private nodeMenu(item: TreeNode) {
    const { path, kind, type } = item;
    // With what repeats it: that is what stands in the list.
    const own = inList(this.draft?.render, path);
    const { list, index: at } = d.placeIn(own);
    const listed = own.length > 0;
    // Made a tangram, a card takes its condition along, unless that asks the item of a repeat.
    const placed = d.getAt(this.draft?.render, own);
    const conditional = isNode(placed) && "$if" in placed && d.itemOf(placed.$if) === undefined;
    const whole = conditional && d.listOf(path).at(-1) === "cards" ? own : path;
    const lists = listed ? this.listsFor(item) : [];
    const adders = this.adders(item);
    const end = d.itemsIn(this.draft?.render, list).length - 1;
    const entries = [
      ...adders,
      ...(listed
        ? [
            { value: "up", label: "Move up", icon: "mdi:arrow-up", disabled: at === 0 },
            { value: "down", label: "Move down", icon: "mdi:arrow-down", disabled: at === end },
          ]
        : []),
      ...lists.map(({ label }, index) => ({
        value: `to ${index}`,
        label: `Move to ${label}`,
        icon: "mdi:file-move-outline",
      })),
      ...(kind === "each"
        ? [
            {
              value: "unwrap",
              label: "Take the repeat away, keep what is in it",
              icon: "mdi:arrow-expand-all",
            },
          ]
        : []),
      ...((kind === "component" && path.length) ||
      ((kind === "each" || kind === "if") && item.groups.some(({ accepts }) => accepts === "card"))
        ? [{ value: "own", label: "Make it a tangram", icon: "mdi:puzzle-plus-outline" }]
        : []),
    ];
    if (kind !== "other" && kind !== "slot")
      entries.push({ value: "yaml", label: "YAML of this part", icon: "mdi:code-braces" });
    if (!entries.length) return nothing;
    return moreMenu(
      entries,
      (what) => {
        const adder = adders.find(({ value }) => value === what);
        if (adder) adder.go();
        else if (what === "up") this.moveBy(own, -1);
        else if (what === "down") this.moveBy(own, 1);
        else if (what.startsWith("to ")) lists[Number(what.slice(3))]?.go();
        else if (what === "yaml") this.unfold(YAML, true);
        else if (what === "unwrap") {
          const node = item.node as Node;
          this.unwrap(path, this.itemsOf(node, this.itemsAround(path))[0]);
        } else
          this.naming = {
            what: "part",
            path: whole,
            type,
            id: d.unique(`${this.tangram}_${type}`, namesIn(this.tangrams)),
          };
      },
      "Actions",
    );
  }

  /** The same part again, right after it, with its condition. */
  protected duplicatePart(path: Path): void {
    const own = inList(this.draft?.render, path);
    const { list, index } = d.placeIn(own);
    const node = d.getAt(this.draft?.render, own);
    this.edit(d.insert(this.draft!, list, node, index + 1));
    this.selection = { kind: "node", path: [...list, index + 1] };
  }

  protected removePart(path: Path): void {
    const own = d.withCondition(this.draft?.render, inList(this.draft?.render, path));
    const holder = trail(d.outline(this.draft?.render, this.tangrams), own).at(-2);
    const { selection } = this;
    this.edit(d.remove(this.draft!, own));
    if (selection.kind !== "node") return;
    // Another part that is selected stays so, wherever it is now.
    const kept = pathAfter(selection.path, own);
    if (kept) {
      if (kept !== selection.path) this.ruled = undefined;
      this.selection = { kind: "node", path: kept };
      return;
    }
    // The one that takes its place is next, else the last one left.
    const { list, index } = d.placeIn(own);
    const next = Math.min(index, d.itemsIn(this.draft?.render, list).length - 1);
    this.selection = { kind: "node", path: next < 0 ? (holder?.path ?? []) : [...list, next] };
  }

  /** The first item of each repeat around a part, as the preview has it, by name. */
  private itemsAround(path: Path): Node {
    const values: Node = {};
    if (!this.draft) return values;
    for (const loop of d.loopsAt(this.draft, path, this.tangrams)) {
      // The tangram whose slot it is in has that repeat, and its items.
      if (loop.given) continue;
      const node = d.getAt(this.draft.render, loop.path) as Node;
      values[loop.name] = this.itemsOf(node, values)[0];
    }
    return values;
  }

  /** What a repeat goes through in the preview, so many at a time if it says so. */
  private itemsOf(node: Node, around: Node): unknown[] {
    const items = this.eachOf(node, around);
    const split = Number(this.filled(node.split, around));
    return split >= 1
      ? inGroups(items, Math.floor(split), this.filled(node.rest_first, around) === true)
      : items;
  }

  /** Each of what a repeat goes through in the preview, or a `$find` looks in. */
  private eachOf(node: Node, around: Node): unknown[] {
    const source = d.sourceOf(node);
    if (isLive(node)) {
      const parsed = liveSourceSchema.safeParse(this.filled(node.$each, around));
      return parsed.success ? idsFound(this.formHass, parsed.data) : [];
    }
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
  protected conditionText({ $if: asked, is }: d.Ask, path: Path): string {
    const item = d.itemOf(asked);
    if (item === undefined) return givenText(String(asked), this.params[String(asked)], is);
    const kind =
      this.draft &&
      d.itemsAt(this.draft, path, this.tangrams).find((one) => one.item === item)?.kind;
    return givenText(item.replace(".", "'s ").replaceAll("_", " "), kind, is);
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
        .itemsAt(draft, path, this.tangrams)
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
      return html`${optionRow({
        name: "Only where",
        under: true,
        control: listControl(
          "Only where",
          [[field] as const, ...left].map(([name]) => ({ value: name, label: name })),
          field,
          (to) =>
            set(
              Object.fromEntries(
                Object.entries(where).map(([name, one]) => [
                  name === field ? String(to) : name,
                  one,
                ]),
              ),
            ),
        ),
        end:
          "$find" in node && Object.keys(where).length === 1
            ? undefined
            : iconButton("mdi:close", `Any ${field}`, () => {
                set(without(where, field));
              }),
      })}
      ${optionRow({
        name: "is",
        under: true,
        control: html`${listControl(
          "is",
          [...givers, { value: "", label: "A value" }],
          fixed ? "" : JSON.stringify(value),
          (to) => set({ ...where, [field]: to ? (JSON.parse(String(to)) as unknown) : plain("") }),
        )}
        ${
          fixed
            ? changed("Value", String(value as string | number | boolean), (text) =>
                set({ ...where, [field]: plain(text) }),
              )
            : nothing
        }`,
      })}`;
    });
    const ask = (field: string) => {
      const start = givers.find(({ label }) => label === field) ?? givers[0];
      set({ ...where, [field]: start ? (JSON.parse(start.value) as unknown) : "" });
    };
    return html`${rows}
    ${
      left.length
        ? optionRow({
            name: rows.length ? "And where" : "Only where",
            about: "Only the items with a certain value in this field.",
            under: true,
            control: listControl(
              rows.length ? "And where" : "Only where",
              left.map(([name]) => ({ value: name, label: name })),
              undefined,
              (to) => ask(String(to)),
              rows.length ? "Nothing more" : "All of them",
            ),
          })
        : nothing
    }`;
  }

  /** What a `$find` gives where no item fits. */
  private ifNone(path: Path, node: Node) {
    const now = !("default" in node) ? "error" : node.default === null ? "nothing" : "other";
    const at = [...path, "default"];
    const set = (value: unknown) => this.setNode(path, { ...node, default: value }, at.join("."));
    const part = isNode(node.render) && typeof node.render.type === "string";
    return html`${optionRow({
      name: "If none is found",
      under: true,
      control: listControl(
        "If none is found",
        [
          { value: "nothing", label: "Show nothing" },
          { value: "other", label: "Show something else" },
        ],
        now === "error" ? undefined : now,
        (to) => {
          if (to === undefined) this.setNode(path, without(node, "default"), at.join("."));
          else set(to === "nothing" ? null : part ? this.instead(node.render as Node) : "");
        },
        "Say so",
      ),
    })}
    ${
      now !== "other"
        ? nothing
        : part
          ? html`${
                isNode(node.default) && CARDS.includes(String(node.default.type))
                  ? optionRow({
                      name: "What to show",
                      under: true,
                      control: listControl(
                        "What to show",
                        CARDS.map((one) => ({ value: one, label: kindName(one) })),
                        String(node.default.type),
                        (type) => set(d.starter(String(type))),
                      ),
                    })
                  : nothing
              }
              <tgs-parts-editor
                .hass=${this.hass}
                .heading=${"Instead"}
                .value=${[node.default]}
                .accepts=${[]}
                .links=${this.links}
                .path=${[...path, "default"]}
                .alone=${true}
                @value-changed=${(event: Change) => {
                  event.stopPropagation();
                  const [value] = [event.detail.value].flat() as unknown[];
                  set(value ?? null);
                }}
              ></tgs-parts-editor>`
          : this.form(
              { name: "default", title: "Instead", selector: { text: {} } },
              node.default,
              set,
            )
    }`;
  }

  /** What stands in for a part when there is none: the same kind of part, with a text. */
  private instead(part: Node): Node {
    const type = part.type === "tangram" ? "button" : String(part.type);
    return d.starter(type);
  }

  /** The list a part at `path` stands in, by its key: `cards`, `rows`. */
  private listName(path: Path): string {
    const key = d.listOf(path).at(-1);
    return typeof key === "string" ? key : "";
  }

  /**
   * How often a part is drawn, in one line: once, for each item of a list, for each entity that fits
   * a filter, for each area or floor, or for the one item of a list that an input names. `at` is where a new repeat goes,
   * `node` the one that is there.
   */
  private repeatLine(at: Path, node: Node | undefined, again = false) {
    const draft = this.draft!;
    const source = d.sourceOf(node);
    const live = isLive(node);
    const finds = node !== undefined && "$find" in node;
    const keyOf = (kind: string, list: unknown) => `${kind}:${JSON.stringify(list)}`;
    const wordsOf = (list: unknown) => {
      const [name, ...fields] = (d.itemOf(list) ?? String(list)).split(".");
      return `${name}${fields.map((field) => `'s ${field.replaceAll("_", " ")}`).join("")}`;
    };
    const listed = inList(this.draft?.render, at).length > 0;
    // One in no list is put in one as it is repeated.
    const inAList = listed || this.canList(at);
    const key = this.listName(at);
    const other = [node ? node.render : d.getAt(draft.render, at)]
      .flat()
      .some((part) => isNode(part) && part.type === "ha_card");
    const parts = !listed || Object.hasOwn(LISTS, key) || at.includes("slots");
    const lists = listed ? d.listsAt(draft, at) : [];
    const tables = d.tablesAt(draft, at);
    const holds = (all: readonly unknown[]) =>
      all.some((list) => JSON.stringify(list) === JSON.stringify(source));
    const mine: { kind: string; list: unknown }[] = [
      ...lists.map((list) => ({ kind: "each", list })),
      ...(node && !live && !finds && !holds(lists) ? [{ kind: "each", list: source }] : []),
      ...tables.map((list) => ({ kind: "find", list })),
      ...(finds && !holds(tables) ? [{ kind: "find", list: source }] : []),
    ].filter(({ list }) => !again || d.itemOf(list) !== undefined);
    const options = [
      ...mine.map(({ kind, list }) => ({
        value: keyOf(kind, list),
        label: `${kind === "find" ? "One of" : "For each of"} ${wordsOf(list)}`,
      })),
      ...(inAList && !again ? [{ value: "new", label: "For each of a new list" }] : []),
      ...(inAList && !again && parts
        ? [
            { value: "filter", label: "For each entity that fits" },
            { value: "areas", label: "For each area" },
            { value: "floors", label: "For each floor" },
            // What an attribute lists makes rows, and nothing else.
            ...((key === "rows" && !other) || d.liveKind(node) === "attribute"
              ? [{ value: "attribute", label: "For each item of an attribute" }]
              : []),
          ]
        : []),
    ];
    if (!node && !options.length) return nothing;
    const title = again ? "And drawn" : "Drawn";
    return optionRow({
      name: title,
      about: again
        ? "Once more for each item of a list that the item has."
        : "Draws it once for each item of a list, each entity that fits a filter, each area or each floor, or for the one item of a list that an input names.",
      under: again,
      classes: node ? "set" : "",
      control: listControl(
        title,
        options,
        node ? (d.liveKind(node) ?? keyOf(finds ? "find" : "each", source)) : undefined,
        (to) => {
          if (listed || node || to === undefined || String(to).startsWith("find:"))
            return this.setRepeat(at, node, to as string | undefined);
          this.inAList(at, (path, from) => {
            this.setRepeat(path, undefined, String(to), from);
            // One goes on under the line just used.
            this.samePart = true;
            this.selection = { kind: "node", path: [...path, "render"] };
            void this.toAround({ path, kind: "each" });
          });
        },
        "Once",
      ),
      end: node ? this.toInput(source) : undefined,
    });
  }

  /** Has the part at `path` drawn as the Repeat line says; `node` is the repeat there now. */
  private setRepeat(
    path: Path,
    node: Node | undefined,
    to: string | undefined,
    draft = this.draft!,
  ): void {
    const { tangrams } = this;
    const items = node ? this.itemsOf(node, this.itemsAround(path)) : [];
    if (to === undefined) return this.unwrap(path, items[0]);
    const [, kind = to, list = ""] = /^(each|find):(.*)$/.exec(to) ?? [];
    const source =
      kind === "each" || kind === "find"
        ? (JSON.parse(list) as string | { $item: string })
        : kind === "filter"
          ? this.filterLike(node ? node.render : d.getAt(draft.render, path), path)
          : kind === "areas" || kind === "floors"
            ? { [kind]: {} }
            : kind === "attribute"
              ? { entity: "", attribute: "" }
              : undefined;
    if (node) {
      // What the options take from an item stays, where the items of the other list are alike.
      const name = d.loopName(node);
      const before = d.loopsAt(draft, [...path, "render"]).at(-1)?.of;
      const after =
        kind === "filter"
          ? { type: "entity" }
          : kind === "areas" || kind === "floors"
            ? { type: kind }
            : kind === "attribute"
              ? undefined
              : source === undefined
                ? { type: "entity" }
                : d.ofList(draft, path, source);
      const typeOf = (of: unknown) => (isNode(of) && typeof of.type === "string" ? of.type : of);
      const one = node.split !== undefined && isNode(before) ? before.of : before;
      const same = JSON.stringify(typeOf(one)) === JSON.stringify(typeOf(after));
      const had = "$find" in node;
      if ((same || Array.isArray(node.render)) && had === (kind === "find")) {
        const { render } = node;
        if (source === undefined)
          return this.repeatOverNew(path, {
            $each: "",
            ...(node.split !== undefined && { split: node.split }),
            ...(node.rest_first !== undefined && { rest_first: node.rest_first }),
            as: name,
            render,
          });
        const key = kind === "find" ? "$find" : "$each";
        const as = kind === "attribute" ? {} : { as: name };
        const where = kind === "each" || kind === "find" ? { where: node.where } : {};
        const split = kind === "find" || kind === "attribute" ? undefined : node.split;
        const next = {
          [key]: source,
          split,
          ...(split !== undefined && { rest_first: node.rest_first }),
          ...where,
          ...as,
          ...(had && { default: node.default }),
          render,
        };
        const kept = Object.fromEntries(
          Object.entries(next).filter(([, value]) => value !== undefined),
        );
        return this.setNode(path, kept, `${path.join(".")}.$each`);
      }
    }
    const once = node ? d.unwrap(draft, path, items[0]) : draft;
    if (kind === "find") return this.findOneOf(path, source as string, once);
    if (source === undefined) {
      this.repeatOverNew(path, undefined, once);
      if (!node) this.goInside(path);
      return;
    }
    this.edit(d.repeat(once, path, source, tangrams));
    if (!node) this.goInside(path);
  }

  /** With what is around it now, the part that was selected still is, and its options stay. */
  private goInside(path: Path): void {
    const { selection } = this;
    if (selection.kind !== "node" || selection.path.length !== path.length) return;
    this.selection = { kind: "node", path: [...path, "render"] };
    this.samePart = true;
  }
  /** The selected part is the one it was, at another path: its options stay where they are scrolled. */
  protected samePart = false;

  /** How many of them the part is for: one, or a list of so many, such as a row of four. */
  private splitLine(path: Path, node: Node) {
    // Only where a row can stand.
    const inRows = ["cards", "parts"].includes(this.listName(path)) || path.includes("slots");
    if ("$find" in node || d.liveKind(node) === "attribute") return nothing;
    if (node.split === undefined && !inRows) return nothing;
    const at: Path = [...path, "split"];
    const kind = { type: "number", min: 1, max: MOST_AT_A_TIME };
    const name = "How many at a time";
    const given = d.isGiven(node.split);
    const set = (to: unknown) => {
      const size = Math.min(Math.max(Math.round(Number(to) || 0), 0), MOST_AT_A_TIME);
      this.edit(d.splitBy(this.draft!, path, size > 1 ? size : undefined), at.join("."));
    };
    const line = optionRow({
      name,
      about:
        "How many of them go in one part, such as a row of four. The rest go in the next one. One at a time unless set.",
      under: true,
      classes: node.split === undefined ? "" : "set",
      control: given
        ? this.bound(node.split, name)
        : lineControl(
            this.hass,
            { name: "split", selector: { number: { mode: "box", min: 1, max: MOST_AT_A_TIME } } },
            name,
            node.split,
            set,
            { words: "1" },
          ),
      end:
        node.split === undefined
          ? undefined
          : html`${this.link(at, kind, node.split)}
            ${iconButton("mdi:close", "One at a time", () => set(undefined))}`,
    });
    return node.split === undefined ? line : html`${line}${this.restLine(path, node)}`;
  }

  /** Under how many at a time: which group is the smaller one, where they do not come out even. */
  private restLine(path: Path, node: Node) {
    const at: Path = [...path, "rest_first"];
    const name = "Shorter row first";
    const first = node.rest_first;
    const set = (to: unknown) => {
      const { $each, split, ...others } = without(node, "rest_first");
      this.setNode(
        path,
        { $each, split, ...(to === true && { rest_first: true }), ...others },
        at.join("."),
      );
    };
    return optionRow({
      name,
      about: "Seven, four at a time, are three and then four. The shorter row is last unless set.",
      under: true,
      classes: first === undefined ? "" : "set",
      control: d.isGiven(first)
        ? this.bound(first, name)
        : lineControl(
            this.hass,
            { name: "rest_first", selector: { boolean: {} } },
            name,
            first ?? false,
            set,
          ),
      end: this.link(at, { type: "boolean" }, first),
    });
  }

  /** Under the Repeat line: which items, what each is called, and what stands there for none. */
  private repeats(path: Path, node: Node) {
    const draft = this.draft!;
    const name = d.loopName(node);
    const finds = "$find" in node;
    const live = d.liveKind(node);
    const items = this.itemsOf(node, this.itemsAround(path));
    const called = finds ? "Call it" : "Call each one";
    const callIt =
      live === "attribute"
        ? nothing
        : optionRow({
            name: called,
            about: "The name of an item in the links beside the options.",
            under: true,
            control: changed(called, name, (text, input) => {
              const to = d.slug(text);
              const taken = d.loopsAt(draft, path).some((loop) => loop.name === to);
              if (!to || to === name || taken || Object.hasOwn(this.params, to)) input.value = name;
              else this.edit(d.renameItem(draft, path, to));
            }),
          });
    if (live)
      return html`${callIt}${this.splitLine(path, node)}<tgs-repeat-editor
          .hass=${this.hass}
          .value=${node}
          .implied=${LISTS[this.listName(path)]}
          .links=${this.links}
          .path=${path}
          @value-changed=${(event: Change) => {
            event.stopPropagation();
            this.setNode(path, event.detail.value, `${path.join(".")}.$each`);
          }}
        ></tgs-repeat-editor>`;
    return html`${this.wheres(path, node)} ${finds ? this.ifNone(path, node) : nothing} ${callIt}
    ${this.splitLine(path, node)}
    ${
      finds || LISTS[this.listName(path)] !== undefined
        ? nothing
        : headingLines({ node, hass: this.hass, links: this.links, path }, (heading) => {
            const { render, ...rest } = without(node, "heading");
            this.setNode(
              path,
              { ...rest, ...(heading && { heading }), render },
              `${path.join(".")}.heading`,
            );
          })
    }
    ${
      items.length
        ? nothing
        : note(
            "info",
            isNode(node.where)
              ? "No item in the preview has that. Change the list, or what is asked of it, under Inputs."
              : "The list is empty in the preview, so nothing of this is drawn. Give it items under Inputs.",
          )
    }`;
  }

  /**
   * Whether a part is there at all, by what a use of the tangram gives: `node` is the `$if` that is
   * there, `at` where a new one goes.
   */
  private dependsLine(at: Path, node: Node | undefined, what = "it") {
    const draft = this.draft!;
    const keyOf = (ask: d.Ask) => JSON.stringify(ask);
    const now = node && d.askOf(node);
    const said = now && keyOf(now);
    const name = String(node?.$if);
    const item = node && d.itemOf(node.$if);
    const asks = d.asksAt(draft, at);
    const other = now !== undefined && !asks.some((ask) => keyOf(ask) === said);
    if (other) asks.push(now);
    const always = other && now.is === undefined;
    const value =
      item === undefined ? this.sample(name) : d.valueOfItem(item, this.itemsAround(at));
    const off = now !== undefined && !isMet(value, now.is);
    return html`<div class="lines" data-around=${at.join(".")}>
      ${optionRow({
        name: "Show if",
        classes: node ? "set" : "",
        about: "It is left out where a use does not give this, or has the switch off.",
        control: listControl(
          "Show if",
          [
            ...asks.map((one) => ({ value: keyOf(one), label: this.conditionText(one, at) })),
            { value: "new:", label: "A new switch is on" },
          ],
          said,
          (to) => {
            if (to === undefined) return this.unwrap(at);
            const asked = asks.find((one) => keyOf(one) === to);
            if (asked && !node) {
              this.edit(d.showIf(draft, at, asked));
              return this.goInside(at);
            }
            if (asked)
              return this.setNode(at, { ...asked, render: node!.render }, `${at.join(".")}.$if`);
            const made = d.addSwitch(draft, what, this.held);
            if (!node) {
              this.edit(d.showIf(made.draft, at, { $if: made.name }));
              return this.goInside(at);
            }
            this.edit({
              ...made.draft,
              render: d.setAt(made.draft.render, at, { $if: made.name, render: node.render }),
            });
          },
          "Always there",
        ),
        end: node ? this.toInput(node.$if) : undefined,
      })}
      ${
        always && Object.hasOwn(this.params, name)
          ? note("info", `${name} always has a value, so this is always shown.`)
          : off
            ? note(
                "info",
                item === undefined
                  ? `In the preview this is not so, and it is not drawn. Change ${name} under Inputs.`
                  : "In the preview this is not so for the first item, and it is not drawn there.",
              )
            : nothing
      }
    </div>`;
  }

  /** To the input that a repeat or a condition goes by. */
  private toInput(name: unknown) {
    return typeof name === "string" && Object.hasOwn(this.params, name)
      ? iconButton("mdi:pencil", `Edit ${name}`, () => {
          this.selection = { kind: "param", name };
        })
      : undefined;
  }

  /** Takes a repeat or a condition away and keeps the part, with what `item` gave it. */
  private unwrap(path: Path, item?: unknown): void {
    const { selection } = this;
    const node = d.getAt(this.draft?.render, path);
    const several = isNode(node) && Array.isArray(node.render);
    this.edit(d.unwrap(this.draft!, path, item));
    if (selection.kind !== "node" || !path.every((key, i) => selection.path[i] === key)) return;
    // The part inside is where this was, with whatever is in it; of several, each after the last.
    const { list, index } = d.placeIn(path);
    const [at = 0, ...rest] = selection.path.slice(path.length + 1);
    this.samePart = selection.path.length > path.length;
    this.selection = {
      kind: "node",
      path: several
        ? [...list, index + Number(at), ...rest]
        : [...path, ...selection.path.slice(path.length + 1)],
    };
  }

  /** Repeats what is at `path`, or has the repeat there go, over a list declared for it. */
  protected repeatOverNew(path: Path, node?: Node, from = this.draft!): void {
    const { tangrams } = this;
    const like = this.entityShown(d.getAt(from.render, path), path);
    const { draft, name } = d.addList(from, like?.split(".")[0], this.held);
    this.samples = { ...this.samples, [name]: this.someEntities(like) };
    this.edit(
      node
        ? { ...draft, render: d.setAt(draft.render, path, { ...node, $each: name }) }
        : d.repeat(draft, path, name, tangrams),
    );
  }

  /** Draws a part for the item of a list that a parameter names; the preview has the first one. */
  private findOneOf(path: Path, list: string | { $item: string }, from = this.draft!): void {
    const { draft, param } = d.findIn(from, path, list, this.held);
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

  /** The entity a part has in the preview: its own, or the first that a tangram there is given. */
  protected entityShown(part: unknown, path: Path): string | undefined {
    const [node] = [part].flat();
    if (!isNode(node)) return undefined;
    return [node.entity, ...Object.values(isNode(node.params) ? node.params : {})]
      .map((value) => this.shownOf(value, path))
      .find(
        (value): value is string =>
          typeof value === "string" && Object.hasOwn(this.hass.states, value),
      );
  }
  /** A filter to start from, for a part like this one. */
  private filterLike(part: unknown, path: Path): Node {
    return d.filterFor(part, this.entityShown(part, path));
  }

  /** The menus that repeat what is at `path`, or make it depend on a parameter. */
  private wrapMenus(path: Path, what: string) {
    return html`<div class="bar wrap">
      ${this.repeatMenu(path, (items, pick) =>
        addMenu("Repeat for each item of a list", items, pick, "Repeat for each"),
      )}
      ${this.showIfMenu(path, what, (items, pick) =>
        addMenu("Show only if something is given", items, pick, "Show if"),
      )}
    </div>`;
  }

  private repeatMenu(path: Path, menu: MenuOf) {
    const draft = this.draft!;
    const lists = d.listsAt(draft, path);
    return menu(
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
        this.edit(d.repeat(draft, path, lists[Number(value)]!, this.tangrams));
      },
    );
  }

  private showIfMenu(path: Path, what: string, menu: MenuOf) {
    const draft = this.draft!;
    const asks = d.asksAt(draft, path);
    return menu(
      [
        ...asks.map((asked, i) => ({
          value: `=${i}`,
          label: this.conditionText(asked, path),
          icon: "mdi:link-variant",
        })),
        { value: "new", label: "A new switch is on", icon: "mdi:plus" },
      ],
      (value) => {
        if (value !== "new") return this.edit(d.showIf(draft, path, asks[Number(value.slice(1))]!));
        const made = d.addSwitch(draft, what, this.held);
        this.edit(d.showIf(made.draft, path, { $if: made.name }));
      },
    );
  }

  /** The themes a part's `theme` can name. */
  protected get themeChoices(): ThemeChoice[] {
    return themeChoices(this.hass, this.snapshot);
  }

  /** A part's options in the two tabs, in boxes; `after` are the last ones of the first tab. */
  private tabbed(item: TreeNode, base: Node, inSection: boolean, after: readonly Box[]) {
    const { path, type } = item;
    const rule = this.ruleAt(path);
    const node = rule ? viewOf(base, rule.index, (value) => this.resolve(value, path)) : base;
    const all = optionGroups(type, this.entityOf(node), this.themeChoices);
    const rules = this.rulesRow(path, base, rule);
    // A rule changes options: its own conditions are in place of when the part is shown.
    const groups: (OptionGroup | typeof PLACE)[] = rule
      ? all
          .map((group) => ({ ...group, fields: group.fields.filter((one) => !NOT_IN_RULES(one)) }))
          .filter((group) => group.fields.length)
      : all;
    if (!rule && inSection && type !== "popup" && type !== "nav_bar")
      groups.push({ ...PLACE, tab: "look" });
    if (!rule && this.standsOn(path)) groups.push({ ...SPOT, tab: "look" });
    const ifs = rule ? { added: [] } : this.showIfLines(path);
    const lists = rule ? [] : this.listLines(item);
    return this.boxed(path, node, groups, type, rules, {
      added: { [CONTROLS]: lists, [SHOWN]: ifs.added },
      ...(ifs.said && { said: { [SHOWN]: ifs.said } }),
      before: rule
        ? [
            {
              title: "This rule applies when",
              said: this.ruleName(rule, path).replace(/^When /, ""),
              own: 1,
              open: true,
              content: () => this.ruleForm(path, base, rule),
            },
          ]
        : this.finding.trim()
          ? []
          : this.contentBoxes(item),
      after: rule ? [] : after,
    });
  }

  /**
   * What a part that holds others is mostly there for, before its own options: what each use fills in,
   * for the outermost one, and the parts in it.
   */
  private contentBoxes(item: TreeNode): Box[] {
    const lists = mainLists(item);
    if (!lists.length) return [];
    const names = Object.keys(this.params);
    const given = this.shownParams;
    const inputs: Box = {
      title: "Inputs",
      own: names.filter((name) => given[name] !== undefined).length,
      total: names.length,
      open: true,
      content: () =>
        html`<p class="dim">Each use fills these in. Here they change the preview only.</p>
          ${this.valueForm()}`,
    };
    return [
      ...(names.length && !item.path.length ? [inputs] : []),
      ...lists.map((group) => this.partsBox(group, lists.length > 1)),
    ];
  }
  /** The parts of a list, in a box of its own; one of several lists says which. */
  private partsBox(group: Group & { items: TreeNode[] }, several: boolean): Box {
    const count = group.items.length;
    return {
      title: several ? labelFor(group.label) : "Parts",
      said: count ? String(count) : "None yet",
      own: count,
      open: true,
      content: () => this.partsIn(group),
    };
  }

  /** The tabs with their boxes, or what was found in all of them. */
  private boxed(
    path: Path,
    node: Node,
    groups: (OptionGroup | typeof PLACE)[],
    type: string,
    rules: unknown,
    first: More,
  ) {
    const tabOf = (group: OptionGroup) => group.tab ?? "general";
    const more = [first.before, first.after, ...Object.values(first.added ?? {})];
    const tabs = TABS.filter(
      (tab) =>
        groups.some((group) => tabOf(group) === tab) ||
        (tab === "general" && more.some((some) => some?.length)),
    );
    const tab = tabs.includes(this.tab) ? this.tab : tabs[0]!;
    const shown = groups.filter((group) => tabOf(group) === tab);
    // One template, whether it is searched or not: the search box stays, and keeps what is typed.
    const { piece } = this;
    const found = this.finding.trim();
    return html`${rules}${this.optionsBar(tabs, tab)}
    ${tab === "look" && !found ? this.piecesRow(path, piece) : nothing}
    ${
      piece && !found
        ? this.pieceOptions(piece, tab, path, node, shown as OptionGroup[], type)
        : found
          ? html`${first.before?.map((box) => drawBox(this.lists, box))}
            ${
              finds(this.finding, "Repeat, for each item of a list, filter, loop", OPTION_WORDS)
                ? first.after?.map((box) => drawBox(this.lists, { ...box, open: true }))
                : nothing
            }
            ${this.foundIn(path, node, groups, type)}`
          : this.tabOf(tab, path, node, shown, tab === "general" ? first : {}, type)
    }`;
  }

  /** The piece of a part that is selected, as its title. */
  private get piece(): PartPiece | undefined {
    return this.selection.kind === "node" ? this.selection.piece : undefined;
  }

  /** What the style is of: the whole part or a piece of it, as a press on the card chooses too. */
  private piecesRow(path: Path, piece: PartPiece | undefined) {
    const { pieces } = this;
    if (!pieces.length) return nothing;
    const chip = (text: string, on: boolean, chosen?: PartPiece) =>
      html`<button
        class="rule"
        aria-pressed=${on ? "true" : "false"}
        @click=${() => (this.selection = { kind: "node", path, ...(chosen && { piece: chosen }) })}
      >
        ${text}
      </button>`;
    return html`<div class="rules pieces" role="group" aria-label="What to style">
      ${chip("Whole part", !piece)}
      ${pieces.map((one) => chip(pieceName(one), same(one, piece), one))}
    </div>`;
  }

  /** What shapes one piece of a part: the options that do, and the values of a theme. */
  private pieceOptions(
    piece: PartPiece,
    tab: Tab,
    path: Path,
    node: Node,
    groups: OptionGroup[],
    type: string,
  ) {
    const own = optionsOf(piece.name, groups);
    // They are few, so all of them are there.
    const host: Host = {
      ...this.host(path, node, type),
      listedIn: (title) => this.boxes[title] ?? "all",
    };
    if (tab !== "look")
      return own.length
        ? optionsPanel(host, tab, own)
        : html`<p class="dim">No option here is about it. What shapes it is under Style.</p>`;
    const { shaping } = this;
    const of = JSON.stringify([path, piece]);
    const names = shaping?.of === of ? shaping.names : undefined;
    return html`${own.length ? optionsPanel(host, tab, own) : nothing}
    ${names?.length ? this.styleSettings(path, node, type, { names: new Set(names), card: {}, of }) : nothing}
    ${names && !names.length ? html`<p class="dim">No value of a theme shapes it.</p>` : nothing}`;
  }

  /** What the lines of a part's options need to know and to do. */
  private host(path: Path, node: Node, type = String(node.type)): Host {
    const resolved = this.resolve(node, path);
    const holder = d.getAt(this.draft?.render, path.slice(0, -2));
    const rule = this.ruleAt(path);
    return {
      ...this.lists,
      type,
      node,
      ...(rule && { own: rule.set as Node }),
      resolved: { ...(isNode(resolved) ? resolved : node), type },
      around: {
        entity: this.entityOf(node),
        stacked: path.length > 1 && isNode(holder) && holder.type === "stack",
        small: amongSubs(path),
      },
      row: (field, block, extra) => this.option(path, node, field, block, extra, type),
      clear: (field, block) => this.leaveOut(path, node, field, block),
      switch: (field, block, on) =>
        this.setOption(path, withField(node, field, on, block), block, [...path, block].join(".")),
      isOpen: (key) => this.unfolded.includes(key),
      setOpen: (key, open) => this.unfold(key, open),
      blockEnd: (block) => this.link([...this.placeOf(path), block], { type: block }, node[block]),
      blockGiven: (block) =>
        d.isGiven(node[block])
          ? (d.paramOf(node[block]) ?? eachText(d.itemOf(node[block]) ?? ""))
          : undefined,
      entries: () => this.menuEntries(path, node),
    };
  }

  /** A card's width while it says none: its share of the group it is in, as the preview has that. */
  private usualSize(path: Path, node: Node, name: string): unknown {
    const at = path.lastIndexOf("cards");
    if (name !== "columns" || at < 0) return undefined;
    const holder = d.getAt(this.draft?.render, path.slice(0, at));
    if (!isNode(holder) || holder.type !== "group") return undefined;
    const filled = Number(this.filled(holder.columns, this.itemsAround(path)));
    const sideBySide = filled >= 1 ? filled : 1;
    const cards = holder.cards;
    // Not for one inside a repeat, of which there are as many as there are entities.
    if (Array.isArray(cards) && path.length === at + 2 && cards.every(isNode)) {
      const alone = aloneIn(cards as unknown as Parameters<typeof aloneIn>[0], sideBySide);
      if (alone.has(Number(path[at + 1]))) return 12;
    }
    return usualColumns(node.type, sideBySide);
  }

  /** Leaves an option out again, all of it where it is several asked as one. */
  private leaveOut(path: Path, node: Node, field: Field, block: string | undefined): void {
    const names = block ? [field.name] : (JOINED[field.name]?.parts ?? [optionOf(field)]);
    let next = node;
    for (const name of names)
      next = d.setAt(next, block ? [block, name] : [name], undefined) as Node;
    this.setOption(path, next, block ? [block] : names, "");
  }

  /** What a part stands on where it is put: a canvas, or a picture. */
  private standsOn(path: Path): "canvas" | "picture" | undefined {
    const list = d.listOf(path);
    if (list.at(-1) !== "elements") return undefined;
    const holder = d.getAt(this.draft?.render, list.slice(0, -1));
    return isNode(holder) && holder.type === "picture" ? "picture" : "canvas";
  }

  private spotBox(path: Path, node: Node, groups: readonly OptionGroup[]): Box[] {
    if (!groups.some(({ title }) => title === SPOT.title)) return [];
    const { place } = node;
    const now = placeOf(place);
    const set = [now.at !== "center", ...PLACE_SIZES.map((name) => now[name] !== undefined)];
    return [
      {
        title: SPOT.title,
        open: true,
        ...(place === "band" ? { said: "In the band", own: 1 } : {}),
        ...(isPlain(place)
          ? place !== "band" && { own: set.filter(Boolean).length, total: set.length }
          : { own: 1 }),
        content: () =>
          html`<tgs-place-editor
            .hass=${this.hass}
            .value=${node}
            .links=${this.links}
            .over=${this.standsOn(path) === "picture"}
            .path=${path}
            @value-changed=${(event: CustomEvent<{ value: Node }>) => {
              event.stopPropagation();
              this.setOption(path, event.detail.value, "place", [...path, "place"].join("."));
            }}
          ></tgs-place-editor>`,
      },
    ];
  }

  /** One tab of a part's options. */
  private tabOf(
    tab: Tab,
    path: Path,
    node: Node,
    groups: (OptionGroup | typeof PLACE)[],
    more: More,
    type = String(node.type),
  ) {
    const styled = groups.some((group) => (group as OptionGroup).block === "style");
    const plain = (groups as OptionGroup[])
      .filter(({ title, block }) => ![PLACE.title, SPOT.title].includes(title) && block !== "style")
      .map((group) => ({
        ...group,
        fields: group.fields.filter(({ name }) => !THEMES.includes(name)),
      }));
    const host = this.host(path, node, type);
    const sized = isNode(node.grid_options) ? node.grid_options : {};
    const size: Box[] = groups.some(({ title }) => title === PLACE.title)
      ? [
          {
            title: PLACE.title,
            own: PLACE.fields.filter(({ name }) => sized[name] !== undefined).length,
            total: PLACE.fields.length,
            content: () =>
              PLACE.fields.map((field) =>
                host.row(field, "grid_options", { set: sized[field.name] !== undefined }),
              ),
          },
        ]
      : [];
    return html`${optionsPanel(host, tab, plain, {
      ...more,
      before: [...(more.before ?? []), ...(styled ? [this.themePicker(path, node)] : [])],
      after: [...this.spotBox(path, node, groups), ...size, ...(more.after ?? [])],
    })}
    ${styled ? this.styleSettings(path, node, type) : nothing} ${cssBox(host, groups)}`;
  }

  /** The rule whose options are shown for the part at `path`, while there is one. */
  protected ruleAt(path: Path): Rule | undefined {
    const { ruled } = this;
    if (!ruled || JSON.stringify(ruled.path) !== JSON.stringify(path)) return undefined;
    const node = d.getAt(this.draft?.render, path);
    return isNode(node) ? rulesOf(node).find(({ index }) => index === ruled.index) : undefined;
  }

  private ruleName(rule: Rule, path: Path): string {
    const text = d.isGiven(rule.if)
      ? `When ${this.valueWords(rule.if)}`
      : ruleText(rule.if, (id) => String(this.hass.states[id]?.attributes.friendly_name ?? id));
    // What decides whether the tangram has the rule at all comes after what it asks of the card.
    return [text, ...rule.asks.map((ask) => `if ${this.conditionText(ask, path)}`)].join(", ");
  }

  /** Which options are shown: those the part always has, or what one of its rules changes. */
  private rulesRow(path: Path, node: Node, shown: Rule | undefined) {
    const rules = rulesOf(node);
    if (!rules.length) return nothing;
    const pick = (index: number | undefined) =>
      (this.ruled = index === undefined ? undefined : { path, index });
    const chip = (text: string, on: boolean, go: () => void) =>
      html`<button class="rule" aria-pressed=${on ? "true" : "false"} title=${text} @click=${go}>
        ${text}
      </button>`;
    return html`<div class="rules" role="group" aria-label="When these options apply">
      ${chip("Always", !shown, () => pick(undefined))}
      ${rules.map((rule) =>
        chip(this.ruleName(rule, path), rule.index === shown?.index, () => pick(rule.index)),
      )}
      ${
        this.editable
          ? html`<span class="rules-end"
              >${this.addRuleMenu(path, node, null)}
              ${iconButton(
                "mdi:delete-outline",
                "Remove this rule",
                () => shown && this.removeRule(path, node, shown.index),
                !shown,
              )}</span
            >`
          : nothing
      }
    </div>`;
  }

  private removeRule(path: Path, node: Node, index: number): void {
    this.ruled = undefined;
    this.setNode(path, dropRule(node, index), "");
  }

  /** A rule for a card narrower or wider than the one shown, or for any other condition. */
  private addRuleMenu(path: Path, node: Node, text: string | null) {
    if (!this.editable) return nothing;
    const wide = Math.round(this.cardWidth(path));
    const others = CONDITION_KINDS.filter((kind) => kind !== "width");
    return addMenu(
      "Add a rule",
      [
        {
          value: "below",
          label: `Narrower than ${wide} px`,
          icon: "mdi:arrow-collapse-horizontal",
        },
        { value: "above", label: `Wider than ${wide} px`, icon: "mdi:arrow-expand-horizontal" },
        ...others.map((kind) => ({
          value: kind,
          label: KIND_LABELS[kind],
          icon: KIND_ICONS[kind],
        })),
      ],
      (value) => {
        const entity = this.entityOf(node);
        const state = entity === undefined ? undefined : this.hass.states[entity]?.state;
        const condition =
          value === "below" || value === "above"
            ? { condition: "width", [value]: wide }
            : newCondition(value as ConditionKind, state);
        const made = addRule(node, condition);
        this.setNode(path, made.node, "");
        this.ruled = { path, index: made.index };
        this.finding = "";
        // What it asks is at the top of the options.
        void this.updateComplete.then(() => {
          const aside = this.renderRoot.querySelector("aside");
          if (aside) aside.scrollTop = 0;
        });
      },
      text,
    );
  }

  /** When a rule applies. */
  private ruleForm(path: Path, node: Node, rule: Rule) {
    const at: Path = [...path, ...rule.at, "if"];
    const single = !Array.isArray(rule.if);
    const link = this.link(at, { type: "conditions" }, rule.if);
    const set = (event: CustomEvent<{ value: unknown[] | undefined }>) => {
      event.stopPropagation();
      const list = event.detail.value ?? [];
      // Without a condition it would always apply: with its last one, the rule goes.
      if (!list.length) return this.removeRule(path, node, rule.index);
      const conditions = single && list.length === 1 ? list[0] : list;
      this.setNode(path, withRule(node, rule.index, { if: conditions }), at.join("."));
    };
    return html`${listHead("Conditions", "The changes below apply while these hold.", link)}
    ${
      d.isGiven(rule.if)
        ? this.bound(rule.if, "Conditions")
        : html`<tgs-conditions-editor
            .hass=${this.hass}
            .value=${single ? [rule.if] : rule.if}
            .entity=${this.entityOf(node)}
            .links=${this.links}
            .path=${at}
            .single=${single}
            .unfolded=${single || (rule.if as unknown[]).length === 1}
            @value-changed=${set}
          ></tgs-conditions-editor>`
    }`;
  }

  /** The options that have what is looked for in their name, under the names of their groups. */
  private foundIn(
    path: Path,
    node: Node,
    groups: (OptionGroup | typeof PLACE)[],
    type = String(node.type),
  ) {
    const { first, holds } = styledAs(type);
    const styled = groups.some((group) => (group as OptionGroup).block === "style");
    // Each under the title of the box that has it.
    const boxes = new Map(
      TABS.flatMap((tab) =>
        layoutOf(
          type,
          tab,
          (groups as OptionGroup[]).filter((group) => group.tab === tab && group.block !== "style"),
          node,
        ),
      ).flatMap(({ title, items, rare }) =>
        [...items, ...rare].flatMap((item) =>
          item.kind === "field"
            ? (JOINED[item.field.name]?.parts ?? [item.field.name]).map(
                (name) => [name, title] as const,
              )
            : [],
        ),
      ),
    );
    const found = groups.flatMap((group) => {
      if ((styled && (group as OptionGroup).block === "style") || group.title === SPOT.title)
        return [];
      const block = group.title === PLACE.title ? "grid_options" : (group as OptionGroup).block;
      // What a parameter sets as a whole has no options here.
      if (block && d.isGiven(node[block])) return [];
      const fields = group.fields.filter((field) =>
        finds(
          this.finding,
          `${group.title} ${label(field)} ${field.name} ${helpText(type, field.name, block) ?? ""}`,
          OPTION_WORDS,
        ),
      );
      return fields.map((field) => ({
        title: block ? group.title : (boxes.get(field.name) ?? group.title),
        block,
        field,
      }));
    });
    const titles = [...new Set(found.map(({ title }) => title))];
    const settings = styled && hasSetting(this.finding, holds ? undefined : first);
    const spot = finds(this.finding, `${SPOT.title}, place, position, pinned to`, OPTION_WORDS)
      ? this.spotBox(path, node, groups)
      : [];
    if (!found.length && !settings && !spot.length)
      return html`<p class="dim">No option does that.</p>`;
    const host = this.host(path, node, type);
    return html`${titles.map((title) =>
      panel(
        title,
        found
          .filter((one) => one.title === title)
          .map(({ field, block }) => lineOf(host, field, block, [], true)),
        { open: true },
      ),
    )}
    ${spot.map((box) => drawBox(this.lists, box))}
    ${settings ? this.styleSettings(path, node, type) : nothing}`;
  }

  /** What a part is drawn with before its own style, in light mode or in dark: every theme around it. */
  private aroundStyle(path: Path, node: Node, dark: boolean): Record<string, string> {
    const hass = { ...this.hass, themes: { ...themesOf(this.hass), darkMode: dark } } as Hass;
    const global = globalThemes(this.snapshot);
    const on = [this.look.tangram ?? global.look, ...(this.look.addOns ?? global.addOns)];
    const variables = { ...themeOn(hass, this.snapshot, on).variables };
    const add = (part: Node, styled: boolean) => {
      const names = themeList(this.resolve(part.theme, path));
      if (names.length) Object.assign(variables, themeOn(hass, this.snapshot, names).variables);
      const style = styled ? this.resolve(part.style, path) : undefined;
      if (isNode(style)) Object.assign(variables, styleVariables(style as StyleConfig));
    };
    for (let at = 0; at < path.length; at++) {
      const part = d.getAt(this.draft?.render, path.slice(0, at));
      if (isNode(part)) add(part, true);
    }
    add(node, false);
    return variables;
  }

  /** The groups of settings that are open, for whichever part is selected. */
  protected styleFolds: Readonly<Record<string, Listed>> = {};

  /** A part's style, as the settings of a theme: what it sets over the theme it is drawn in. */
  private styleSettings(path: Path, node: Node, type: string, only?: SettingsList["only"]) {
    const { first, holds } = styledAs(type);
    if (!first.length && node.style === undefined) return nothing;
    const rule = this.ruleAt(path);
    const at: Path = [...this.placeOf(path), "style"];
    const holder = node.style;
    const whole = rule ? nothing : this.link(at, { type: "style" }, holder);
    const head = html`<div class="theme-head">
      <h3>Theme values, for this part</h3>
      ${only ? nothing : whole}
    </div>`;
    if (d.isGiven(holder)) return html`${head}${this.bound(holder, "Style")}`;
    // In a rule, what it changes is set, and what the part always has is under it.
    const base = d.getAt(this.draft?.render, path);
    const always = rule && isNode(base) ? this.resolve(base.style, path) : undefined;
    const drawn = (dark: boolean) => ({
      ...this.aroundStyle(path, node, dark),
      ...(isNode(always) && styleVariables(always as StyleConfig)),
    });
    const under: Theme = themeOfModes(drawn(false), drawn(true));
    const own = rule ? rule.set.style : holder;
    const rawOf = (name: string) => (isNode(own) ? own[styleField(name).name] : undefined);
    return html`${head}
      <tgs-settings
        .theme=${styleAsTheme(own)}
        .under=${under}
        .underName=${rule ? "what it always has" : "the theme"}
        .editable=${true}
        .first=${first}
        .holds=${holds}
        .only=${only}
        .search=${this.finding}
        .listed=${this.listed ?? "none"}
        .cards=${this.styleFolds}
        @setting-folds=${(event: CustomEvent<Readonly<Record<string, Listed>>>) => {
          this.styleFolds = event.detail;
        }}
        .parts=${{
          given: (name: string) => d.isGiven(rawOf(name)),
          instead: (name: string) => {
            const raw = rawOf(name);
            return d.isGiven(raw) ? this.bound(raw, label(styleField(name))) : undefined;
          },
          end: (name: string) => {
            const field = styleField(name);
            const raw = rawOf(name);
            const kind = paramFor(field, raw);
            return !rule && (kind || d.isGiven(raw))
              ? this.link([...at, field.name], kind ?? { type: "string" }, raw)
              : nothing;
          },
          problem: (name: string) => styleProblem(name, rawOf(name)),
        }}
        @setting-set=${(event: CustomEvent<{ name: string; text: string }>) => {
          const { name, text } = event.detail;
          const field = styleField(name);
          this.setOption(
            path,
            withField(node, field, asStyleValue(name, text), "style"),
            "style",
            [...at, field.name].join("."),
          );
        }}
      ></tgs-settings>`;
  }

  /** The look a part has, and the add-ons on top of it, as the Themes page has them. */
  private themePicker(path: Path, node: Node): Box {
    const raw = node.theme;
    const at: Path = [...this.placeOf(path), "theme"];
    const [field] = this.themeFieldsOf();
    const kind = field && paramFor(field, raw);
    const link = this.ruleAt(path) || !kind ? nothing : this.link(at, kind, raw);
    if (d.isGiven(raw))
      return {
        title: "Theme",
        said: `Set by ${d.paramOf(raw) ?? eachText(d.itemOf(raw) ?? "")}`,
        own: 1,
        content: () => html`<div class="option">${this.bound(raw, "Theme")} ${link}</div>`,
      };
    return themeBox({
      hass: this.hass,
      snapshot: this.snapshot,
      choices: this.themeChoices,
      raw,
      dark: this.look.dark ?? themesOf(this.hass).darkMode === true,
      set: (theme) => {
        const next = { ...node, theme };
        if (theme === undefined) delete (next as Node).theme;
        this.setOption(path, next, "theme", at.join("."));
      },
      field,
      form: (theirs, value, set) => this.form(theirs, value, set),
      listed: this.unfolded.includes(THEIRS_FOLD),
      list: () => this.unfold(THEIRS_FOLD, true),
      link,
    });
  }

  private themeFieldsOf(): Field[] {
    return lookGroups(this.themeChoices)[0]!.fields;
  }

  /** The small parts a part holds, such as a button's sub-buttons, a line for each of its lists. */
  private listLines(item: TreeNode): Added[] {
    return sideLists(item).map((group) => {
      const key = `list:${group.label}`;
      const count = group.items.length;
      const content = html`<div class="option row whole on-card ${count ? "set" : ""}">
        <div class="control" role="group" aria-label=${labelFor(group.label)}>
          <tgs-fold-row
            .name=${labelFor(group.label)}
            .said=${count ? String(count) : ""}
            .add=${!count && this.editable}
            .open=${count > 0 && this.unfolded.includes(key)}
            .content=${() => this.partsIn(group)}
            @fold-toggled=${(event: CustomEvent<boolean>) => {
              event.stopPropagation();
              this.unfold(key, event.detail);
              // The first one is chosen at once.
              if (event.detail && !count && this.editable) this.askFor(group);
            }}
          ></tgs-fold-row>
        </div>
        <span class="end"></span>
      </div>`;
      return { content, set: count > 0 };
    });
  }

  /** The small parts in a list, to press or drag, and a way to add one. */
  private partsIn(group: Group & { items: TreeNode[] }): TemplateResult {
    return html`<div class="parts">
        <div .dragList=${this.dragListOf(group)}>
          ${group.items.map(
            (row) =>
              html`<div data-drag-item data-drag-label=${this.titleOf(partOf(row).item)}>
                ${this.partRow(row, undefined)}
              </div>`,
          )}
        </div>
      </div>
      ${
        this.editable
          ? html`<ha-button
              size="s"
              appearance="plain"
              aria-label=${`Add to ${labelFor(group.label).toLowerCase()}`}
              @click=${() => this.askFor(group)}
            >
              <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add
            </ha-button>`
          : nothing
      }`;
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
    const { list, index } = d.placeIn(path);
    this.selection = { kind: "node", path: [...list, index + by] };
    say(
      this.renderRoot,
      `Moved to ${index + by + 1} of ${d.itemsIn(this.draft!.render, list).length}`,
    );
  }

  private rawNode(path: Path, node: unknown) {
    return this.form({ name: "yaml", title: " ", selector: { object: {} } }, node, (value) => {
      if (isNode(value)) this.setNode(path, value, `yaml:${path.join(".")}`);
    });
  }

  private unfold(key: string, open: boolean): void {
    if (open === this.unfolded.includes(key)) return;
    this.unfolded = open ? [...this.unfolded, key] : this.unfolded.filter((other) => other !== key);
  }

  /** For the editors of values, which are elements of their own. */
  private readonly links: Links = {
    link: (at, kind, value, kinds) => this.link(at, kind, value, kinds),
    bound: (value, option) => this.bound(value, option),
    otherwise: (at, field, value) => this.otherwise(at, field, value),
    resolve: (value, at) => this.resolve(value, at),
    home: () => this.formHass,
    words: (value) => this.valueWords(value),
    around: (at) => this.aroundValue(at),
    wrap: (at) => this.wrapMenus(at, "it"),
    each: (at, kind) => this.eachMenu(at, kind),
  };

  /** A value as the preview has it: with what parameters and items give, and every item of a list. */
  protected resolve(value: unknown, at: Path = this.selectedPath): unknown {
    return this.filled(value, this.itemsAround(at));
  }
  private filled(value: unknown, items: Node): unknown {
    const name = d.paramOf(value);
    if (name !== undefined) return this.sample(name);
    const item = d.itemOf(value);
    if (item !== undefined) return d.valueOfItem(item, items) ?? (value as Node).default;
    if (Array.isArray(value)) {
      return value.flatMap((one): unknown[] => {
        const made = d.isAround(one) ? this.madeOf(one, items) : [this.filled(one, items)];
        return made.filter((each) => each !== undefined);
      });
    }
    if (!isNode(value)) return value;
    if (d.isAround(value)) return this.madeOf(value, items)[0];
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, this.filled(child, items)]),
    );
  }
  /** What a repeat, a condition or an item looked for makes in the preview. */
  private madeOf(node: Node, items: Node): unknown[] {
    const inside = (more: Node) => [this.filled(node.render, { ...items, ...more })].flat();
    if ("$if" in node) {
      const item = d.itemOf(node.$if);
      const asked =
        item === undefined ? this.sample(stringOf(node.$if)) : d.valueOfItem(item, items);
      return isMet(asked, node.is) ? inside({}) : [];
    }
    const found = this.itemsOf(node, items);
    if ("$find" in node && !found.length) return node.default == null ? [] : [node.default];
    return ("$find" in node ? found.slice(0, 1) : found).flatMap((one) =>
      inside({ [d.loopName(node)]: one }),
    );
  }

  /** The form of a repeat or a condition inside a value, and what of each item it gives. */
  private aroundValue(at: Path) {
    const node = d.getAt(this.draft?.render, at);
    if (!isNode(node)) return nothing;
    const inner: Path = [...at, "render"];
    const { render } = node;
    const plain = d.isGiven(render) || !isNode(render);
    const kind = this.kindGiven(render, inner);
    return html`${
      "$if" in node
        ? this.dependsLine(at, node)
        : html`${this.repeatLine(at, node)} ${this.repeats(at, node)}`
    }
    ${
      plain && !Array.isArray(render)
        ? html`<div class="option">
            ${
              d.isGiven(render)
                ? this.bound(render, "It gives")
                : this.form(
                    { name: "render", title: "It gives", selector: { text: {} } },
                    render,
                    (to) =>
                      this.edit(
                        { ...this.draft, render: d.setAt(this.draft?.render, inner, to ?? "") },
                        inner.join("."),
                      ),
                  )
            }
            ${this.link(inner, kind, render)}
          </div>`
        : nothing
    }`;
  }
  /** What a parameter or an item that gives a value is declared as. */
  private kindGiven(value: unknown, at: Path): Node {
    const name = d.paramOf(value);
    const item = d.itemOf(value);
    const kind =
      name === undefined
        ? this.draft &&
          d.itemsAt(this.draft, at, this.tangrams).find((one) => one.item === item)?.kind
        : this.params[name];
    return isNode(kind) ? { type: kind.type } : { type: "string" };
  }

  /** Adds each item of a list to a list of values. */
  private eachMenu(at: Path, kind: Node) {
    const draft = this.draft!;
    const type = isNode(kind.of) ? kind.of.type : kind.type;
    const lists = type === undefined ? [] : d.listsOf(draft, at, type);
    if (!lists.length) return nothing;
    return addMenu(
      "Add each item of a list",
      lists.map((list, i) => ({
        value: String(i),
        label: typeof list === "string" ? list : eachText(list.$item),
        icon: "mdi:format-list-bulleted",
      })),
      (value) => this.edit(d.addEach(this.draft!, at, lists[Number(value)]!, type)),
      "Each of a list",
    );
  }

  private menuEntries(path: Path, node: Node) {
    return html`<tgs-menu-editor
      .hass=${this.hass}
      .value=${node.menu}
      .entity=${this.entityOf(node)}
      .links=${this.links}
      .path=${[...this.placeOf(path), "menu"]}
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
  private conditional(path: Path, node: Node, name: "visibility" | "when", root = node) {
    const at = [...path, name];
    const set = (event: Change) => {
      event.stopPropagation();
      const value: unknown = event.detail.value;
      const empty = value == null || (Array.isArray(value) && value.length === 0);
      this.setNode(path, d.setAt(node, [name], empty ? undefined : value), at.join("."));
    };
    if (name === "when") {
      return html`<div class="across">
        <p class="dim">
          Other options while something holds, such as on a narrow card or while it is on.
        </p>
        ${node.when === undefined ? nothing : this.whenEditor(at, node, root, set)}
        ${this.addRuleMenu(path, node, "Add a rule")}
      </div>`;
    }
    const given = d.isGiven(node.visibility);
    return html`<div class="across">
      ${listHead("Conditions", undefined, this.link(at, { type: "conditions" }, node.visibility))}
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
      }
    </div>`;
  }

  /** The rules in their order, and any that the row over the options cannot show. */
  private whenEditor(at: Path, node: Node, root: Node, set: (event: Change) => void) {
    return html`<tgs-when-editor
      .hass=${this.hass}
      .value=${node.when}
      .entity=${this.entityOf(node)}
      .links=${this.links}
      .path=${at}
      .node=${root}
      .groups=${optionGroups(String(root.type), this.entityOf(node), this.themeChoices)}
      .fixed=${true}
      @value-changed=${set}
    ></tgs-when-editor>`;
  }

  /** One option: its field, and whether a parameter sets it. */
  private option(
    path: Path,
    node: Node,
    field: Field,
    block: string | undefined,
    extra: Extra = {},
    type = String(node.type),
  ) {
    if (!block && (field.name === "visibility" || field.name === "when")) {
      // Conditions are the component's own at every width, never the view at one.
      const own = d.getAt(this.draft?.render, path) as Node;
      // The rules of a tangram change the options of the part it draws.
      return this.conditional(
        path,
        own,
        field.name,
        own.type === "tangram" ? { ...own, type } : own,
      );
    }
    return this.optionOfPart(path, node, field, block, extra, type);
  }

  private optionOfPart(
    path: Path,
    node: Node,
    field: Field,
    block: string | undefined,
    extra: Extra,
    type: string,
  ) {
    const within: Path = block ? [block, field.name] : [field.name];
    const at: Path = [...this.placeOf(path), ...within];
    const raw = isPseudo(field, block) ? undefined : d.getAt(node, within);
    const bound = d.isGiven(raw);
    const pseudo = isPseudo(field, block);
    const place = block === "grid_options";
    const kind = pseudo || place ? undefined : paramFor(field, raw);
    const size = place
      ? sizeLine(field.name, raw, this.usualSize(path, node, field.name))
      : undefined;
    const set = (value: unknown) =>
      this.setOption(
        path,
        withField(node, field, place ? sizeOf(value) : value, block),
        block ?? optionOf(field),
        at.join("."),
      );
    const kinds = pseudo || place ? undefined : kindsOf(field, raw, set);
    const rule = this.ruleAt(path);
    const target: Target = { key: field.name, title: label(field), field, block };
    const changed = rule !== undefined && isSet(rule.set, target);
    const joined = block ? undefined : JOINED[field.name];
    if (joined) {
      const parts = joined.parts.map((name) => ({
        ...target,
        key: name,
        field: { ...field, name },
      }));
      const altered = rule !== undefined && parts.some((part) => isSet(rule.set, part));
      const first = joined.parts[0]!;
      return optionLine(
        { hass: this.hass, path: at },
        {
          ...extra,
          field,
          value: joined.read(node),
          raw: undefined,
          about: joined.about,
          classes: (rule ? altered : extra.set) ? "set" : "",
          set: (value) =>
            this.setOption(
              path,
              joined.write(node, String(value ?? extra.usual?.value)),
              joined.parts,
              at.join("."),
            ),
          end: rule
            ? this.asAlways(path, rule, parts, altered)
            : this.link([...path, first], { type: "boolean" }, node[first]),
        },
      );
    }
    const value = isNode(raw) ? raw : fieldValue(node, field, block);
    return html`${optionLine(
      {
        hass: this.hass,
        entity: this.entityOf(node),
        area: this.entityOf(node, "area"),
        links: this.links,
        path: at,
      },
      {
        ...extra,
        field: size?.field ?? field,
        value: size && !bound ? size.value : value,
        ...(size && { usual: size.usual }),
        // A line that is one text an input gives is said as any other option an input sets.
        raw: field.as === "line" ? d.givenLine(raw) : raw,
        // A line that was left out on purpose is itself again.
        set: (next) =>
          next === undefined && raw === false && field.as === "line"
            ? this.leaveOut(path, node, field, block)
            : set(next),
        about: size?.about ?? helpText(type, field.name, block),
        classes: (rule ? changed : extra.set) ? "set" : "",
        end:
          rule && (changed || !(kind || kinds))
            ? this.asAlways(path, rule, [target], changed)
            : kind || bound || kinds
              ? this.link(at, bound ? (kind ?? { type: "string" }) : kind, raw, kinds)
              : undefined,
      },
    )}
    ${this.otherwise(at, field, raw)}`;
  }

  /** Where a part's options are written: in the part, or in the rule shown. */
  private placeOf(path: Path): Path {
    const rule = this.ruleAt(path);
    return rule ? [...path, ...rule.at, "set"] : path;
  }

  /** Leaves an option as the part always has it; its room is kept, so nothing moves. */
  private asAlways(path: Path, rule: Rule, targets: readonly Target[], changed: boolean) {
    return html`<span class=${changed ? "as-always" : "as-always off"}>
      ${iconButton(
        "mdi:restore",
        `Do not change: ${targets[0]!.title}`,
        () => {
          const base = d.getAt(this.draft?.render, path);
          if (isNode(base))
            this.setNode(
              path,
              withRule(base, rule.index, {
                set: targets.reduce((set, target) => unsetTarget(set, target), rule.set),
              }),
              "",
            );
        },
        !changed,
      )}
    </span>`;
  }

  /** How wide the card that a part is in, or is, has in the preview: its width conditions read that. */
  private cardWidth(path: Path): number {
    for (let at = path; at.length; at = at.slice(0, -1)) {
      const node = d.getAt(this.draft?.render, at);
      const type = isNode(node) ? node.type : undefined;
      if (type === "tangram" || COMPONENT_LEVEL[type as keyof typeof COMPONENT_LEVEL] === "card")
        return this.drawnWidth(at) || this.width;
    }
    return this.width;
  }

  /** One option of a part changed: always, or by the rule shown. */
  private setOption(path: Path, next: Node, names: string | readonly string[], key: string): void {
    const rule = this.ruleAt(path);
    if (!rule) return this.setNode(path, next, key);
    const base = d.getAt(this.draft?.render, path);
    if (!isNode(base)) return;
    const resolve = (value: unknown) => this.resolve(value, path);
    // Left out, an option that the part has stays as it is: a rule says the other of the two.
    const said = (name: string): unknown => {
      if (next[name] !== undefined) return next[name];
      const always = base[name];
      return typeof always === "boolean"
        ? !always
        : name === "picture" && always
          ? false
          : undefined;
    };
    const changed = [names]
      .flat()
      .reduce<Node>((node, name) => setIn(node, rule.index, name, said(name), resolve), base);
    this.setNode(path, changed, key);
  }

  /** What gives an option its value, in place of its field: a parameter, or an item of a repeat. */
  private bound(value: unknown, option: string) {
    const name = d.paramOf(value);
    const item = d.itemOf(value) ?? "";
    const go = (event: Event) => {
      event.preventDefault();
      if (name !== undefined) this.selection = { kind: "param", name };
      else {
        const loops = d.loopsAt(this.draft!, this.selectedPath, this.tangrams);
        const loop = loops.findLast((one) => one.name === item.split(".")[0]);
        if (loop) this.selection = { kind: "node", path: loop.path };
      }
    };
    return html`<div class="bound">
      <ha-icon icon=${name === undefined ? "mdi:repeat" : "mdi:link-variant"}></ha-icon>
      <span class="grow"
        >${name === undefined ? "Item" : "Input"}:
        <a href="#" title=${`${option}: set by ${name ?? eachText(item)}`} @click=${go}
          >${name ?? eachText(item)}</a
        ></span
      >
    </div>`;
  }

  /** What an option is for an item that leaves out the field that sets it. */
  private otherwise(at: Path, field: Field, value: unknown) {
    const item = d.itemOf(value);
    if (item === undefined || !isNode(value)) return nothing;
    const kind = d.itemsAt(this.draft!, at, this.tangrams).find((one) => one.item === item)?.kind;
    const sure = !item.includes(".") || kind?.required === true || kind?.default !== undefined;
    if (sure && value.default === undefined) return nothing;
    return optionLine(
      { hass: this.hass, path: [...at, "default"] },
      {
        field: { ...field, title: "If it has none", required: false },
        value: value.default,
        raw: undefined,
        under: true,
        about: `${label(field)} for an item that leaves it out.`,
        usual: { words: "Nothing" },
        set: (next) => {
          const empty = next === "" || next === null || next === undefined;
          const path = [...at, "default"];
          this.edit(
            { ...this.draft, render: d.setAt(this.draft?.render, path, empty ? undefined : next) },
            path.join("."),
          );
        },
      },
    );
  }

  /** Chooses between a value of its own, in one of `kinds`, a parameter and an item of a repeat. */
  private link(at: Path, kind: Node | undefined, value: unknown, kinds?: Kinds) {
    const option = labelFor(String(at.at(-1)));
    const line = kind?.type === "text_line";
    const given = line ? d.givenLine(value) : value;
    const bound = d.paramOf(given);
    const item = d.itemOf(given);
    const own = !d.isGiven(given);
    // A line can also be one text, which any text gives.
    const fit = (param: Node) =>
      kind !== undefined && (alike(kind, param) || (line && param.type === "string"));
    const suitable = Object.entries(this.params)
      .filter(([name, param]) => name === bound || (isNode(param) && fit(param)))
      .map(([name]) => name);
    const items = [
      ...(own && kinds
        ? kinds.items.map((one) => ({ ...one, value: `~${one.value}` }))
        : [{ value: "own", label: kinds ? "One value" : "The same in every use", on: own }]),
      ...(own && kind
        ? [{ value: "new", label: "Let each use set it (a new input)", on: false }]
        : []),
      ...suitable.map((name) => ({
        value: `=${name}`,
        label: `Set by ${name}`,
        on: name === bound,
      })),
      ...(this.draft ? d.itemsAt(this.draft, at, this.tangrams) : [])
        .filter((one) => one.item === item || fit(one.kind))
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
        if (value?.startsWith("~")) kinds?.pick(value.slice(1));
        else if (value) this.choose(at, kind ?? { type: "string" }, value);
      }}
    >
      <ha-icon-button
        slot="trigger"
        class="link ${own ? "" : "on"}"
        .label=${`What sets ${option}`}
        title="What sets it"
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
    if (kind.type === "text_line" && this.chooseText(at, now, value)) return;
    if (value.startsWith("@")) {
      if (d.itemOf(now) === value.slice(1)) return;
      this.edit({ ...draft, render: d.setAt(draft.render, at, { $item: value.slice(1) }) });
    } else if (value === "own" && d.itemOf(now) !== undefined) {
      this.edit({ ...draft, render: d.setAt(draft.render, at, this.shownOf(now, at)) });
    } else if (value === "own") {
      this.edit(d.unbind(draft, at, this.sample(d.paramOf(d.getAt(draft.render, at)))));
    } else if (value === "new") {
      const { draft: next, name, sample } = d.expose(draft, at, kind, undefined, this.held);
      if (sample !== undefined) this.samples = { ...this.samples, [name]: sample };
      this.edit(next);
    } else this.edit(d.bind(draft, at, value.slice(1)));
  }

  /** The same for a line that is, or becomes, one text; false where the line as a whole is chosen for. */
  private chooseText(at: Path, now: unknown, value: string): boolean {
    const draft = this.draft!;
    const text = d.textIn(now);
    const put = (by: unknown) =>
      this.edit({ ...draft, render: d.setAt(draft.render, at, { text: by }) });
    const name = value.slice(1);
    const param = this.params[name];
    if (value.startsWith("=") && isNode(param) && param.type === "string") {
      put({ $param: name });
      return true;
    }
    if (value.startsWith("@")) {
      const found = d.itemsAt(draft, at, this.tangrams).find((one) => one.item === name);
      if (found?.kind.type !== "string") return false;
      if (d.itemOf(text?.value) !== name) put({ $item: name });
      return true;
    }
    if (!text) return false;
    if (value === "own" && d.isGiven(text.value)) {
      const shown = this.shownOf(text.value, [...at, ...text.path]);
      put(d.isGiven(shown) ? "" : (shown ?? ""));
      return true;
    }
    if (value === "new" && typeof text.value === "string") {
      const made = d.expose(
        draft,
        [...at, ...text.path],
        { type: "string" },
        String(at.at(-1)),
        this.held,
      );
      this.samples = { ...this.samples, [made.name]: made.sample };
      this.edit(made.draft);
      return true;
    }
    return false;
  }

  /** A tangram inside this one: which, and what it declares. */
  private instanceOptions(item: TreeNode, node: Node, after: readonly Box[]) {
    const { path } = item;
    const { tangrams } = this;
    // Set by a parameter, it is shown as the one the preview has.
    const by = d.paramOf(node.tangram) ?? d.itemOf(node.tangram);
    const named = stringOf(by === undefined ? node.tangram : this.sample(d.paramOf(node.tangram)));
    if (!named)
      return html`<p class="dim">
          ${by ? html`<strong>${by}</strong> sets which tangram this is.` : "No tangram is chosen."}
        </p>
        ${this.useTabs(item, node, undefined, after)}`;
    const id = idOf(named, tangrams) ?? named;
    const parsed = definitionSchema.safeParse(tangrams[id]?.definition);
    const at = [...path, "params"];
    const open = html`<a
      href="/tangram-studio/${id}"
      @click=${(event: MouseEvent) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        this.openUsed(path);
      }}
      >Open it</a
    >`;
    return html`<p class="dim">
        ${
          by
            ? html`<strong>${by}</strong> sets which tangram this is. In the preview it is
                <a href="/tangram-studio/${id}" target="_blank">${id}</a>.`
            : html`A saved tangram. ${open} to change it
              everywhere${
                this.editable
                  ? html`, or
                      <a
                        href="#"
                        @click=${(event: Event) => {
                          event.preventDefault();
                          this.separate(path);
                        }}
                        >separate it</a
                      >
                      here`
                  : nothing
              }.`
        }
      </p>
      ${parsed.success ? nothing : note("error", `There is an error in ${id}.`)}
      ${this.useTabs(
        item,
        node,
        parsed.success ? rootPart(parsed.data.render) : undefined,
        after,
        parsed.success ? Object.keys(parsed.data.params ?? {}) : [],
        () =>
          html`<tgs-params-editor
            .hass=${this.hass}
            .params=${parsed.success ? parsed.data.params : undefined}
            .value=${node.params}
            .links=${this.links}
            .path=${at}
            @value-changed=${(event: Change) => {
              event.stopPropagation();
              const { value } = event.detail;
              const params = Object.keys(value).length ? value : undefined;
              this.setNode(path, d.setAt(node, ["params"], params), at.join("."));
            }}
          ></tgs-params-editor>`,
      )}`;
  }

  /** What a use of a tangram takes: what it declares, when it is shown, and how it looks. */
  private useTabs(
    item: TreeNode,
    node: Node,
    root: Node | undefined,
    after: readonly Box[],
    params: readonly string[] = [],
    options?: () => TemplateResult,
  ) {
    const { path } = item;
    const type = typeof root?.type === "string" ? root.type : "tangram";
    const rules: Field[] = Object.hasOwn(COMPONENT_LEVEL, type)
      ? [{ name: "when", selector: { object: {} } }]
      : [];
    const groups: (OptionGroup | typeof PLACE)[] = [
      { title: "Conditions", tab: "general", fields: [...USE_CONDITIONS, ...rules] },
      ...lookGroups(this.themeChoices),
      ...(d.listOf(path).at(-1) === "cards" ? [{ ...PLACE, tab: "look" as const }] : []),
      ...(this.standsOn(path) ? [{ ...SPOT, tab: "look" as const }] : []),
    ];
    const given = isNode(node.params) ? node.params : {};
    const lists = this.listLines(item);
    const ifs = this.showIfLines(path);
    const inputs: Box = {
      title: "Inputs",
      own:
        params.filter((name) => given[name] !== undefined).length +
        lists.filter(({ set }) => set).length,
      total: params.length + lists.length,
      open: true,
      content: () => html`${options?.()}${lists.map(({ content }) => content)}`,
    };
    return this.boxed(path, node, groups, type, nothing, {
      added: { [SHOWN]: ifs.added },
      ...(ifs.said && { said: { [SHOWN]: ifs.said } }),
      before: inputs.total ? [inputs] : [],
      after,
    });
  }

  private paramInspector(name: string) {
    const param = this.params[name];
    if (!isNode(param)) return note("error", "Edit this in the YAML.");
    const set = (next: Node) => this.edit(d.setParam(this.draft!, name, next), `param:${name}`);
    const uses = d.usesOfParam(this.draft!, name);
    const value = this.shownParams[name] ?? param.default;
    return html`${this.inputHead(name, "Input", () => {
      this.edit(d.removeParam(this.draft!, name, this.sample(name)));
    })}
    ${drawBox(this.lists, {
      title: "In the preview",
      said: this.worth(value),
      own: value === undefined ? 0 : 1,
      open: true,
      content: () => this.valueForm(name),
    })}
    ${drawBox(this.lists, {
      title: "What it is",
      said: labelFor(typeWord(param.type)),
      own: 1,
      open: true,
      content: () =>
        html`${this.nameField(name, (to) => {
          this.edit(d.renameParam(this.draft!, name, to));
          if (Object.hasOwn(this.samples, name)) {
            this.samples = { ...this.samples, [to]: this.samples[name] };
          }
          this.selection = { kind: "param", name: to };
        })}
        ${this.kindFields(param, set, [name])}`,
    })}
    ${
      param.type === "list"
        ? drawBox(this.lists, {
            title: "Each item",
            said: isNode(param.of) && typeof param.of.type !== "string" ? "Fields" : "One value",
            own: 1,
            open: true,
            content: () => this.listItems(param, set, [name]),
          })
        : nothing
    }
    ${drawBox(this.lists, {
      title: "Sets",
      said: uses.length ? String(uses.length) : "Nothing yet",
      own: uses.length,
      open: true,
      content: () =>
        uses.length
          ? html`<ul class="uses">
              ${uses.map((path) => html`<li>${this.usePlace(path)}</li>`)}
            </ul>`
          : html`<p class="dim">
              Point at an option and choose it with the link beside it, or write \${${name}} inside
              a text.
            </p>`,
    })}`;
  }

  /** The heading of an input's options, as a part's. */
  private inputHead(name: string, what: string, drop: () => void): TemplateResult {
    return html`<div class="bar head named">
      <div class="bar grow">
        <h2 class="where" tabindex="-1">
          <span class="dim">${what}</span><span class="dim">›</span
          ><span class="here">${name}</span>
        </h2>
      </div>
      ${
        this.editable
          ? html`<div class="acts">
              ${iconButton("mdi:delete-outline", "Remove", () => {
                drop();
                this.selection = { kind: "node", path: [] };
              })}
            </div>`
          : nothing
      }
    </div>`;
  }

  /** An option a parameter sets, as a way to the part that has it. */
  private usePlace(path: Path) {
    const tree = d.outline(this.draft?.render, this.tangrams);
    let at = path.slice(0, -1);
    while (at.length && !findNode(tree, at)) at = at.slice(0, -1);
    const words = path
      .slice(at.length)
      .filter((one) => one !== "params")
      .map((one) => (typeof one === "number" ? String(one + 1) : labelFor(one)));
    return html`<a
      href="#"
      @click=${(event: Event) => {
        event.preventDefault();
        this.selection = { kind: "node", path: at };
      }}
      >${[...trail(tree, at).map((step) => this.stepOf(step)), ...words].join(" › ")}</a
    >`;
  }

  /** Everything that declares a parameter, or what an item of a list is, or a field of one. */
  private kindFields(param: Node, set: (next: Node) => void, at: string[]): TemplateResult {
    const data: Node = {
      ...param,
      ...(param.domain !== undefined && { domain: [param.domain].flat() }),
    };
    // Of an item that is one value there is nothing to say but what it is.
    const single = at.at(-1) === "of";
    const fields = fieldsOfParam(param).filter(
      ({ name }) =>
        !single || !["name", "group", "required", "description", "default"].includes(name),
    );
    return html`${fields.map((field) => {
      const boolean = "boolean" in (field.selector ?? {}) && !d.hasReference(data[field.name]);
      return this.form(
        this.knownDomains(field),
        boolean ? data[field.name] === true : data[field.name],
        (value) => {
          if (field.name === "type") {
            // The rest belongs to the old type.
            const { name, description, group, required } = param;
            const next: Node = { type: value };
            if (name !== undefined) next.name = name;
            if (value === "enum") next.options = ["one", "two"];
            if (value === "list") next.of = { type: "entity" };
            if (description !== undefined) next.description = description;
            if (group !== undefined) next.group = group;
            if (required !== undefined) next.required = required;
            set(next);
            return;
          }
          const empty =
            value === "" ||
            value === undefined ||
            value === null ||
            (value === false && field.name !== "default") ||
            (Array.isArray(value) && value.length === 0);
          set(d.setAt(param, [field.name], empty ? undefined : value));
        },
      );
    })}
    ${
      param.type === "list" && at.length > 1
        ? titled("Each item", this.listItems(param, set, at))
        : nothing
    }`;
  }

  /** What each item of a list parameter is: one value, or a few fields. */
  private listItems(param: Node, set: (next: Node) => void, at: string[]) {
    const of = isNode(param.of) ? param.of : { type: "entity" };
    const single = typeof of.type === "string";
    const setOf = (next: Node) => set({ ...param, of: next });
    const fields = single ? [] : Object.entries(of);
    return html`${optionRow({
      name: "Holds",
      control: listControl(
        "Holds",
        [
          { value: "one", label: "One value" },
          { value: "fields", label: "A few fields" },
        ],
        single ? "one" : "fields",
        (value) => setOf(value === "one" ? { type: "entity" } : { name: { type: "string" } }),
      ),
    })}
    ${single ? this.kindFields(of, setOf, [...at, "of"]) : nothing}
    ${fields.map(([name, field]) => {
      const kind = isNode(field) ? field : { type: "string" };
      const said = [labelFor(typeWord(kind.type)), kind.required === true ? "required" : ""];
      const key = [...at, name].join(".");
      const rename = (to: string) => {
        const now = [...at, to].join(".");
        this.unfolded = this.unfolded.map((one) => (one === key ? now : one));
        setOf(Object.fromEntries(fields.map(([k, v]) => [k === name ? to : k, v])));
      };
      return html`<div class="option row whole on-card">
        <div class="control" role="group" aria-label=${labelFor(name)}>
          <tgs-fold-row
            .name=${labelFor(name)}
            .said=${said.filter(Boolean).join(", ")}
            .open=${this.unfolded.includes(key)}
            .content=${() =>
              html`${named("Name", name, (to) => !Object.hasOwn(of, to), rename)}
              ${this.kindFields(kind, (next) => setOf({ ...of, [name]: next }), [...at, name])}`}
            @fold-toggled=${(event: CustomEvent<boolean>) => {
              event.stopPropagation();
              this.unfold(key, event.detail);
            }}
          ></tgs-fold-row>
        </div>
        <span class="end"
          >${
            fields.length === 1
              ? nothing
              : iconButton("mdi:delete-outline", `Remove ${name}`, () =>
                  setOf(Object.fromEntries(fields.filter(([k]) => k !== name))),
                )
          }</span
        >
      </div>`;
    })}
    ${
      single
        ? nothing
        : html`<ha-button
            size="s"
            appearance="plain"
            class="flush"
            @click=${() => {
              const name = d.unique("field", Object.keys(of));
              this.unfolded = [...this.unfolded, [...at, name].join(".")];
              setOf({ ...of, [name]: { type: "string" } });
            }}
          >
            <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add a field
          </ha-button>`
    }
    ${
      at.length > 1
        ? nothing
        : html`<p class="dim">
            To draw a part for each item, select it and choose this list in its Repeat box, or press
            Add and choose Repeat over a list. The link beside an option of the part then sets it by
            the item.
          </p>`
    }`;
  }

  private slotInspector(name: string) {
    const uses = d.usesOfSlot(this.draft!, name);
    return html`${this.inputHead(name, "Slot", () => {
      this.edit(d.removeSlot(this.draft!, name));
    })}
    ${this.slotForm(name, (to) => (this.selection = { kind: "slot", name: to }))}
    ${drawBox(this.lists, {
      title: "Where it is",
      said: uses.length ? String(uses.length) : "Nowhere yet",
      own: uses.length,
      open: true,
      content: () =>
        uses.length
          ? html`<ul class="uses">
              ${uses.map((path) => html`<li>${this.usePlace(path)}</li>`)}
            </ul>`
          : html`<p class="dim">Press Add over the parts and choose Slot for each use.</p>`,
    })}`;
  }

  /** What a slot takes, for its input and for the place it has in the card. */
  private slotForm(name: string, renamed: (to: string) => void) {
    const slot = this.slots[name];
    if (!isNode(slot)) return note("error", "Edit this in the YAML.");
    const fields: Field[] = [
      { name: "accepts", selector: select(SLOT_TYPES, true) },
      { name: "max", selector: { number: { min: 1, mode: "box" } } },
      { name: "required", selector: { boolean: {} } },
      { name: "description", selector: { text: {} } },
    ];
    const lines = () =>
      html`${this.nameField(name, (to) => {
        this.edit(d.renameSlot(this.draft!, name, to));
        renamed(to);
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
    return html`<p class="dim">A place that each use fills with parts of its own.</p>
      ${drawBox(this.lists, {
        title: "What it is",
        said: kindsInWords(slot.accepts),
        own: 1,
        open: true,
        content: lines,
      })}`;
  }

  private nameField(name: string, rename: (to: string) => void) {
    const taken = [...Object.keys(this.params), ...Object.keys(this.slots), ...this.held];
    return named("Name", name, (to) => !taken.includes(to), rename);
  }

  /** The domains there are to choose from, for the option of an entity that names some. */
  private knownDomains(field: Field): Field {
    if (field.name !== "domain") return field;
    const options = domainChoices(this.hass);
    return { ...field, selector: { select: { multiple: true, options, custom_value: true } } };
  }

  private aboutInspector() {
    const { draft, roots } = this;
    const instances = roots ? usesOf(this.tangram, roots, this.tangrams) : undefined;
    // Those that the library gave another name are kept by it.
    const kept = this.tangrams[HISTORY]?.tangrams ?? {};
    const olds = namesOf(this.tangram, this.tangrams)
      .slice(1)
      .filter((old) => !Object.hasOwn(kept, plainName(old)));
    const retired =
      typeof draft?.extends === "string" ? retiredIn(draft.extends, this.tangrams) : undefined;
    const level = levelOf(draft, this.tangrams);
    return html`<section class="box">
        <h2>About</h2>
        ${
          retired
            ? retiredNote(retired, this.editable ? () => this.standAlone() : undefined)
            : nothing
        }
        ${this.form(
          { name: "description", selector: { text: { multiline: true } } },
          draft?.description ?? "",
          (value) => {
            const next = { ...draft, description: value };
            if (!value) delete next.description;
            this.edit(next, "description");
          },
          "Said in the list, and in the card's editor on a dashboard.",
        )}
        ${this.form(
          {
            name: "category",
            selector: {
              select: {
                options: categoriesIn(this.tangrams),
                custom_value: true,
                mode: "dropdown",
              },
            },
          },
          draft?.category ?? "",
          (value) => {
            const next = { ...draft, category: value };
            if (!value) delete next.category;
            this.edit(next, "category");
          },
          `Where the Studio lists it: one of these, or a name of your own. Left empty, it finds its place by what it is for, now ${automaticCategory(this.tangram, this.tangrams)}.`,
        )}
        ${level === "part" ? nothing : this.pickerLine(level)} ${this.lineage()}
        ${
          olds.length
            ? html`<h3>Old names</h3>
                <p class="dim">
                  ${olds.join(", ")}. An old name is freed by itself, some minutes after the last
                  place that uses it is gone.
                </p>`
            : nothing
        }
      </section>
      <section class="box">
        <h2>
          Used in
          ${instances?.length ? html`<span class="count">${instances.length}</span>` : nothing}
        </h2>
        ${
          instances === undefined
            ? html`<p class="dim">Reading the dashboards…</p>`
            : instances.length
              ? usesList(
                  instances,
                  this.hass,
                  (value) => this.valueWords(value),
                  (place) => {
                    this.showVariant(undefined);
                    this.samples = literalOf(place);
                    this.showView("build");
                  },
                )
              : html`<p class="dim">Nowhere yet. ${toUse(this.tangram, level)}</p>`
        }
      </section>`;
  }

  /** Whether it has an entry of its own beside Home Assistant's cards; its own word goes first. */
  private pickerLine(level: Level) {
    const { draft } = this;
    const listed = listedBy(isLibrary(this.tangram, this.tangrams), this.snapshot.picker);
    return this.form(
      { name: "picker", title: "Show in the card picker", selector: { boolean: {} } },
      typeof draft?.picker === "boolean" ? draft.picker : listed,
      (value) => {
        const next = { ...draft, picker: value };
        if (value === listed) delete next.picker;
        this.edit(next, "picker");
      },
      `Its own entry among Home Assistant's ${level === "section" ? "automatic sections" : "cards"}. It is always in the Tangram entry.`,
    );
  }

  /** The tangram this one extends, and those that extend it. */
  private lineage() {
    const { tangrams } = this;
    const from = this.draft?.extends;
    const by = extendersOf(this.tangram, tangrams);
    const held = heldIn(this.tangram, tangrams);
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
    }
    ${
      held.length
        ? html`<h3>Inside these of the library</h3>
            <p class="dim">
              ${held.map((id, index) => html`${index ? ", " : ""}${link(id)}`)}: a change here is in
              them too.
            </p>`
        : nothing
    }`;
  }

  protected valueWords(value: unknown): string {
    return valueWords(value, this.hass, (asked) => this.conditionText(asked, this.selectedPath));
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
                class="whole-file"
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
        this.draft && written(this.draft, this.tangrams),
        (value) => {
          if (!isNode(value)) return;
          // The id is how dashboards find it.
          const { definition, problem } = wholeOf(
            { ...value, tangram: this.tangram },
            this.tangrams,
          );
          if (problem) this.message = { error: true, text: `Not taken: ${problem}.` };
          else this.edit(definition, "yaml");
        },
      )}`;
  }

  /**
   * One field, in the editor its value has. `at` is its place in the tangram, for the parameters
   * that give parts of it, and `node` the part it is an option of.
   */
  private form(
    field: Field,
    value: unknown,
    set: (value: unknown) => void,
    helper?: string,
    at?: Path,
    node?: Node,
  ) {
    const context = {
      hass: this.hass,
      ...(node && { entity: this.entityOf(node), area: this.entityOf(node, "area") }),
      links: at && this.links,
      path: at ?? [field.name],
    };
    return isLine(field)
      ? optionLine(context, { field, value, raw: value, set, about: helper })
      : valueEditor(context, field, value, set, helper);
  }

  // --- saving ----------------------------------------------------------------------------------
}
