import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import { styleMap } from "lit/directives/style-map.js";
import {
  PLACE,
  cardConfig,
  TABS,
  TAB_LABELS,
  fieldValue,
  isPseudo,
  lookGroups,
  optionGroups,
  paramFor,
  withField,
  type OptionGroup,
  type Tab,
} from "../editor/component-form";
import { landing, startDrag, transfer, type DropDetail } from "../editor/drag";
import "../editor/conditions-editor";
import "../editor/features-editor";
import "../editor/rows-from-editor";
import { loadHaEditor } from "../ha/adapters/ha-editors";
import "../editor/list-param-editor";
import { mapSwitch } from "../editor/map-editor";
import { isMap } from "../ha/maps";
import { mappable } from "../editor/map-model";
import { withDefaults } from "../editor/defaults";
import {
  BLOCK_FORM,
  asYaml,
  isBlock,
  labelFor,
  paramSelector,
  paramsForm,
  withTemplates,
  templateTexts,
  fromTemplateTexts,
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
import { COMPONENT_LEVEL, SECTION_CARDS, issues, type ComponentType } from "../schema/components";
import {
  PARAM_TYPE_NAMES,
  acceptedTypes,
  acceptsInWords,
  definitionSchema,
  paramSchema,
  slotKindSchema,
  type Param,
} from "../schema/tangram";
import type { Snapshot } from "../tangram/registry-client";
import {
  ALIASES,
  idOf,
  resolveInstance,
  type RegistryEntry,
  type Tangrams,
} from "../tangram/resolve";
import {
  deleteTangram,
  loadDashboards,
  messageOf,
  navigate,
  readFile,
  renameTangram,
  saveFile,
  saveTangram,
} from "./backend";
import * as d from "./draft";
import type { Draft, Group, Path, TreeNode } from "./draft";
import { givenIn } from "./list-page";
import { after, entitiesIn, mocksOf, statesOf, type MockAction, type Mocks } from "./mock";
import { LiveController, liveSwitch } from "./live";
import { Builder, type Dragged } from "./builder";
import { listFor } from "./builder-model";
import "./export-dialog";
import "./preview";
import "./states-panel";
import { WIDTHS, rangeOf, rangeText, setAt as setAtWidth, viewAt } from "./widths";
import {
  baseVariables,
  lookVariables,
  modesOf,
  pageVariables,
  themesOf,
  type Look,
} from "./themes";
import { iconButton, linkStyles, ui } from "./ui";
import {
  readTheme,
  themeChoices,
  themeVariables,
  THEME_VARIABLES,
  type ThemeChoice,
} from "../tangram/themes";
import {
  breaks,
  instancesOf,
  namesIn,
  namesOf,
  rootsOf,
  usagesOf,
  viewThemeOf,
  type Instance,
  type Root,
  type Usage,
} from "./usage";
import { diffLines, parseText, patchText } from "./yaml-text";

type Change = CustomEvent<{ value: Node }>;
type Selection =
  | { kind: "node"; path: Path }
  | { kind: "param"; name: string }
  | { kind: "slot"; name: string }
  | { kind: "about" }
  | { kind: "yaml" };

const ICONS: Record<string, string | undefined> = {
  button: "mdi:gesture-tap-button",
  sub_button: "mdi:circle-medium",
  list: "mdi:format-list-bulleted",
  row: "mdi:table-row",
  section: "mdi:view-grid-outline",
  ha_card: "mdi:home-assistant",
  heading: "mdi:format-header-pound",
  stack: "mdi:card-outline",
  divider: "mdi:minus",
  graph: "mdi:chart-line",
  forecast: "mdi:weather-partly-cloudy",
  spacer: "mdi:arrow-expand-horizontal",
  slider: "mdi:tune-variant",
  stepper: "mdi:plus-minus-variant",
  badge: "mdi:label-outline",
  icon: "mdi:emoticon-outline",
  text: "mdi:format-text",
  tangram: "mdi:puzzle-outline",
  slot: "mdi:tray-arrow-down",
  each: "mdi:repeat",
  other: "mdi:code-braces",
};
// As wide as Home Assistant's sections view makes them, measured in 2026.11 at desktop and phone
// widths: a section is 352 to 374 px, so half of one is about 180.
const PARAM_TYPES = PARAM_TYPE_NAMES;
const SLOT_TYPES = slotKindSchema.options;
const BLOCKS = ["style", "slider", "menu", "stepper", "commands"];
const MAX_UNDO = 100;
type Layout = "wide" | "medium" | "narrow";
/**
 * Widths of the page itself, without Home Assistant's sidebar: three panes need the structure
 * (270 px) and the options (400 px) beside a preview a section fits in; two need the options beside
 * a preview as wide as a phone.
 */
const WIDE = 1150;
const MEDIUM = 720;
/** What a section's or a pop-up's cards can be, as the Add menu offers them. */
const OUTSIDE_POPUPS = ["popup", "nav_bar"];

const draftKey = (id: string): string => `tangram-studio-draft:${id}`;
/** A value in a few words. */
const short = (value: unknown): string => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
};
const label = (field: Field): string => field.title ?? labelFor(field.name);

/** Edits one tangram: its outline, its options and parameters, and a live preview. */
class EditorPage extends LitElement {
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
    side: { state: true },
    menuOpen: { state: true },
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
  declare asking: { what: "save" | "delete"; places: (Usage & { error?: string })[] } | undefined;
  declare busy: boolean;
  /** Naming a copy, or a part made a tangram of its own. */
  declare naming: { what: "copy" | "part"; path: Path; type: string; id: string } | undefined;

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
  private readonly studio = new LiveController(this);
  declare namingVariant: string | undefined;
  /** Every variant at once. */
  declare sideBySide: boolean;
  /** The visual builder: presses in the preview select, and parts are dragged into place. */
  declare arranging: boolean;
  private builder: Builder | undefined;
  /** By the page's own width (S17): three panes, two with tabs on the side, or one at a time. */
  declare layout: Layout;
  /** On a phone, the pane shown. */
  declare pane: "structure" | "preview" | "options";
  /** At medium width, what the side panel shows. */
  declare side: "structure" | "options";
  /** The menu of Duplicate, Export, Rename and Delete, where they do not fit beside the rest. */
  declare menuOpen: boolean;
  private readonly sized = new ResizeObserver(([entry]) => {
    const width = entry?.contentRect.width ?? 0;
    const layout = width >= WIDE ? "wide" : width >= MEDIUM ? "medium" : "narrow";
    if (layout !== this.layout) this.layout = layout;
  });
  private baseText: string | undefined;
  /** The last text that said something. */
  private goodText: string | undefined;
  private patched: { text: string; draft: Draft; result: string | undefined } | undefined;
  /** For after the page has moved to another tangram. */
  private nextMessage: string | undefined;

  /** The saved tangram this draft started from. */
  private base: RegistryEntry | undefined;
  private past: Draft[] = [];
  private future: Draft[] = [];
  private lastEdit = { key: "", time: 0 };

  static override styles = [
    ui,
    linkStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        height: 100%;
      }
      .tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin: 8px 0;
      }
      .tabs [aria-selected="true"] {
        border-color: var(--primary-color);
        background: color-mix(in srgb, var(--primary-color) 14%, transparent);
        font-weight: 600;
      }
      .tools {
        padding: 8px 16px;
        border-bottom: 1px solid var(--divider-color);
        background: var(--card-background-color);
      }
      .messages:not(:empty) {
        padding: 8px 16px 0;
        display: grid;
        gap: 8px;
      }
      .panes {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: minmax(200px, 270px) minmax(0, 1fr) minmax(300px, 400px);
      }
      nav,
      aside,
      .stage {
        overflow: auto;
        padding: 12px 16px 32px;
      }
      nav {
        border-inline-end: 1px solid var(--divider-color);
      }
      aside {
        border-inline-start: 1px solid var(--divider-color);
        background: var(--card-background-color);
      }
      .stage {
        container-type: inline-size;
      }
      .narrow-only {
        display: none;
      }
      /* A narrow preview pane: its buttons keep their icons, and the variants become a menu. */
      @container (max-width: 900px) {
        .stage .wide-only {
          display: none;
        }
        .stage .narrow-only {
          display: revert;
        }
      }
      @container (max-width: 760px) {
        .stage .label {
          display: none;
        }
        .stage select {
          max-width: 160px;
        }
      }
      .tools {
        flex-wrap: nowrap;
      }
      .tools .grow {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .tools > button {
        flex: none;
      }
      .more {
        position: relative;
        flex: none;
      }
      .more > button {
        width: 36px;
        padding: 0;
        justify-content: center;
      }
      .more .menu {
        position: absolute;
        inset-inline-end: 0;
        top: calc(100% + 4px);
        z-index: 5;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 4px;
        min-width: 180px;
        padding: 6px;
        border: 1px solid var(--divider-color);
        border-radius: 10px;
        background: var(--card-background-color);
        box-shadow: 0 4px 16px rgb(0 0 0 / 20%);
      }
      .more .menu button {
        justify-content: flex-start;
      }
      :host([layout="medium"]) .panes {
        grid-template-columns: minmax(0, 1fr) minmax(300px, min(380px, 40%));
      }
      .sidepanel {
        display: flex;
        flex-direction: column;
        min-height: 0;
        border-inline-start: 1px solid var(--divider-color);
        background: var(--card-background-color);
      }
      .sidepanel > nav,
      .sidepanel > aside {
        flex: 1;
        min-height: 0;
        border: 0;
      }
      :host([layout="narrow"]) .panes {
        display: block;
        overflow: auto;
      }
      :host([layout="narrow"]) .panes > * {
        overflow: visible;
        border: 0;
        padding-inline: 12px;
      }
      .switch {
        display: flex;
        flex: none;
        border-bottom: 1px solid var(--divider-color);
      }
      :host([layout="narrow"]) .switch {
        border-bottom: 0;
        border-top: 1px solid var(--divider-color);
        background: var(--card-background-color);
        padding-bottom: env(safe-area-inset-bottom);
      }
      .switch button {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        height: auto;
        min-height: 48px;
        padding: 6px 4px;
        border: 0;
        border-radius: 0;
        background: none;
        color: var(--secondary-text-color);
        font-size: 12px;
      }
      :host([layout="medium"]) .switch button {
        flex-direction: row;
        justify-content: center;
        font-size: 14px;
        gap: 6px;
      }
      .switch button[aria-selected="true"] {
        color: var(--primary-color);
        font-weight: 600;
        box-shadow: inset 0 -2px var(--primary-color);
      }
      :host([layout="narrow"]) .switch button[aria-selected="true"] {
        box-shadow: inset 0 2px var(--primary-color);
      }
      .item {
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 8px;
        width: 100%;
        height: 34px;
        padding: 0 8px;
        border: 0;
        background: none;
        text-align: start;
      }
      .item ha-icon {
        --mdc-icon-size: 18px;
        flex: none;
        color: var(--secondary-text-color);
      }
      .item span {
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .item .dim {
        font-size: 12px;
        margin-inline-start: auto;
      }
      .item[aria-current="true"] {
        background: color-mix(in srgb, var(--primary-color) 18%, transparent);
      }
      .movable {
        display: flex;
        align-items: center;
      }
      .movable .item {
        flex: 1;
        min-width: 0;
      }
      .drag {
        display: flex;
        flex: none;
        padding: 4px 0;
        cursor: grab;
        touch-action: none;
        color: var(--secondary-text-color);
      }
      .drag ha-icon {
        --mdc-icon-size: 16px;
      }
      .children {
        margin-inline-start: 14px;
        padding-inline-start: 6px;
        border-inline-start: 1px solid var(--divider-color);
      }
      .diff {
        max-height: 40vh;
        overflow: auto;
        margin: 8px 0;
        font-size: 12px;
        line-height: 1.5;
      }
      .diff .added {
        background: color-mix(in srgb, var(--success-color, #43a047) 25%, transparent);
      }
      .diff .removed {
        background: color-mix(in srgb, var(--error-color) 22%, transparent);
      }
      .check {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .check input {
        height: 18px;
      }
      .group {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 2px 8px;
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      .group select,
      .add {
        margin-inline-start: auto;
        height: 26px;
        padding: 0 4px;
        font-size: 12px;
        max-width: 96px;
      }
      .frame {
        margin: 0 auto;
        max-width: 100%;
        padding: 16px;
        border: 1px dashed var(--divider-color);
        border-radius: 12px;
      }
      .frame.arranging {
        border-style: solid;
        border-color: var(--primary-color);
        cursor: default;
        touch-action: none;
        user-select: none;
      }
      .palette {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
        margin: 0 auto 8px;
        max-width: 760px;
      }
      .palette .tangrams {
        flex-basis: 100%;
        text-align: center;
      }
      .palette .tangrams summary {
        cursor: pointer;
        color: var(--secondary-text-color);
        font-size: 13px;
        margin-bottom: 6px;
      }
      .palette .chip {
        cursor: grab;
        touch-action: none;
      }
      .samples {
        max-width: 760px;
        margin: 16px auto 0;
      }
      .center {
        text-align: center;
      }
      .variants {
        margin-bottom: 12px;
        flex-wrap: wrap;
      }
      .variants input,
      .bar select {
        font: inherit;
        color: inherit;
        background: var(--card-background-color);
        border: 1px solid var(--divider-color);
        border-radius: 6px;
        padding: 4px 6px;
      }
      .side {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        justify-content: center;
      }
      .side figure {
        margin: 0;
        max-width: 100%;
      }
      .side figcaption {
        display: flex;
        align-items: baseline;
        gap: 8px;
        margin-bottom: 6px;
      }
      .link-like {
        border: 0;
        background: none;
        padding: 0;
        min-height: 0;
        font-weight: 500;
        color: var(--tgs-link-color);
      }
      .given {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        gap: 2px 8px;
        margin: 4px 0;
        font-size: 0.9em;
      }
      .given dt {
        color: var(--secondary-text-color);
      }
      .given dd {
        margin: 0;
        overflow-wrap: anywhere;
      }
      .uses li {
        margin-bottom: 10px;
      }
      /* Live is marked in the error colour, as the preview that it reaches Home Assistant from. */
      .live-switch.on {
        color: var(--error-color, #db4437);
        border-color: var(--error-color, #db4437);
      }
      .played {
        max-width: 760px;
        margin: 4px auto;
        padding-inline-start: 20px;
        color: var(--secondary-text-color);
      }
      details {
        border-top: 1px solid var(--divider-color);
      }
      summary {
        display: flex;
        align-items: center;
        min-height: 44px;
        cursor: pointer;
        font-weight: 500;
      }
      summary::before {
        content: "›";
        width: 18px;
        transition: transform 0.15s;
      }
      details[open] > summary::before {
        transform: rotate(90deg);
      }
      summary .link {
        margin: 0 0 0 auto;
      }
      label {
        display: grid;
        gap: 4px;
        margin: 10px 0;
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      label > * {
        font-size: 14px;
        color: var(--primary-text-color);
      }
      ha-form {
        display: block;
      }
      ul.uses {
        margin: 4px 0;
        padding-left: 18px;
        line-height: 1.7;
        overflow-wrap: anywhere;
      }
    `,
  ];

  /** Parts dragged in the structure land here, as one change. */
  readonly dragRoot = true;

  constructor() {
    super();
    this.addEventListener("tgs-drop", (event) => {
      const { from, to } = (event as CustomEvent<DropDetail>).detail;
      // Lists in the options panel belong to the editors there.
      if (!(event.composedPath()[0] as Element | undefined)?.closest?.("nav")) return;
      event.stopPropagation();
      if (!this.draft) return;
      this.edit({ ...this.draft, render: transfer(this.draft.render, from, to) });
      this.selection = { kind: "node", path: to };
    });
    this.selection = { kind: "node", path: [] };
    this.tab = "general";
    this.samples = {};
    this.width = 370;
    this.onlyHere = false;
    this.busy = false;
    this.unfolded = [];
    this.mocks = {};
    this.copies = {};
    this.look = {};
    this.played = [];
    this.arranging = false;
    this.layout = "wide";
    this.pane = "preview";
    this.side = "structure";
    this.menuOpen = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("beforeunload", this.leaving);
    window.addEventListener("keydown", this.keyed);
    this.sized.observe(this);
    window.addEventListener("pointerdown", this.outside, true);
    if (this.haLayout === undefined) {
      void loadHaEditor(this.hass, "hui-card-layout-editor").then((ok) => (this.haLayout = ok));
    }
  }
  /** A press outside the open menu closes it. */
  private readonly outside = (event: PointerEvent): void => {
    const menu = this.renderRoot.querySelector(".more");
    if (this.menuOpen && menu && !event.composedPath().includes(menu)) this.menuOpen = false;
  };
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sized.disconnect();
    window.removeEventListener("pointerdown", this.outside, true);
    this.builder?.dispose();
    this.builder = undefined;
    window.removeEventListener("beforeunload", this.leaving);
    window.removeEventListener("keydown", this.keyed);
  }

  private readonly leaving = (event: BeforeUnloadEvent): void => {
    if (this.dirty) event.preventDefault();
  };
  private readonly keyed = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && this.menuOpen) {
      this.menuOpen = false;
      (this.renderRoot.querySelector(".more > button") as HTMLElement | null)?.focus();
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") return;
    event.preventDefault();
    if (this.editable && this.dirty && !this.textError) void this.save();
  };

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const frame = this.arranging
      ? (this.renderRoot.querySelector(".stage .frame.arranging") as HTMLElement | null)
      : null;
    if (frame && !this.builder) this.builder = new Builder(this.builderHost);
    this.builder?.attach(frame ?? undefined);
  }

  // --- the visual builder (S11) ----------------------------------------------------------------

  private readonly builderHost = {
    tree: () => d.outline(this.draft?.render, this.snapshot.tangrams),
    render: () => this.draft?.render,
    selected: () => (this.selection.kind === "node" ? this.selection.path : undefined),
    select: (path: Path) => {
      this.selection = { kind: "node", path };
      // Beside the preview, the options follow; on a phone the preview stays, to go on arranging.
      if (this.layout === "medium") this.side = "options";
    },
    takes: (group: Group, dragged: Dragged) => this.takes(group, dragged),
    put: (dragged: Dragged, list: Path, index: number) => this.place(dragged, list, index),
    resize: (path: Path, columns: number) => this.resize(path, columns),
  };

  /** Whether a list of the draft takes this part, as its Add menu would. */
  private takes(group: Group, dragged: Dragged): boolean {
    if (dragged.tangram !== undefined) {
      const level = d.levelOf(this.draft?.render, this.snapshot.tangrams);
      return (
        dragged.tangram !== this.tangram &&
        d.fits(dragged.tangram, group.accepts, level, this.snapshot.tangrams)
      );
    }
    return this.kindsFor(group).includes(dragged.type);
  }

  /** The types of component a list of the draft takes. */
  private kindsFor(group: Group): string[] {
    const holder = d.getAt(this.draft?.render, group.key.slice(0, -1));
    // A pop-up or a group holds cards, but not a pop-up or a nav bar.
    const inPopup = isNode(holder) && (holder.type === "popup" || holder.type === "group");
    return acceptedTypes(group.accepts).filter(
      (type) => !(inPopup && OUTSIDE_POPUPS.includes(type)),
    );
  }

  private place(dragged: Dragged, list: Path, index: number): void {
    const { draft } = this;
    if (!draft) return;
    if (dragged.kind === "move") {
      const to = landing(dragged.from, list, index);
      this.edit({ ...draft, render: transfer(draft.render, dragged.from, to) });
      this.selection = { kind: "node", path: to };
      return;
    }
    const item: Node =
      dragged.tangram !== undefined
        ? this.newInstance(dragged.tangram)
        : d.starter(
            dragged.type,
            dragged.type === "sub_button" ? undefined : this.anEntity(dragged.type),
          );
    this.edit(d.insert(draft, list, item, index));
    this.selection = { kind: "node", path: [...list, index] };
  }

  /** A card's width in its section's twelve columns, from the handle on its edge. */
  private resize(path: Path, columns: number): void {
    const { draft } = this;
    if (!draft) return;
    const options = d.getAt(draft.render, [...path, "grid_options"]);
    if (d.hasReference(options)) {
      this.message = {
        text: "This card's width is set by a parameter; change it there.",
        error: true,
      };
      return;
    }
    this.edit({
      ...draft,
      render: d.setAt(draft.render, [...path, "grid_options", "columns"], columns),
    });
  }

  /** From the keyboard, or a press without a drag: into the nearest list that takes it. */
  private addFromPalette(dragged: Dragged): void {
    const tree = d.outline(this.draft?.render, this.snapshot.tangrams);
    const at = this.selection.kind === "node" ? this.selection.path : [];
    const group = listFor(tree, at, (one) => this.takes(one, dragged));
    if (!group) {
      this.message = {
        text: `Nothing here takes ${dragged.label.toLowerCase()}; select another part.`,
        error: true,
      };
      return;
    }
    this.place(dragged, group.key, group.items.length);
  }

  /** The parts that can be dragged into the preview. */
  private palette() {
    const tangrams = this.snapshot.tangrams;
    const level = d.levelOf(this.draft?.render, tangrams);
    const tree = d.outline(this.draft?.render, tangrams);
    const accepted = new Set<ComponentType>();
    const visit = (node: TreeNode) => {
      for (const group of node.groups) {
        for (const type of acceptedTypes(group.accepts)) accepted.add(type);
        group.items.forEach(visit);
      }
    };
    visit(tree);
    const kinds = [...SECTION_CARDS, ...(Object.keys(COMPONENT_LEVEL) as ComponentType[])].filter(
      (kind, index, all) => accepted.has(kind) && all.indexOf(kind) === index,
    );
    const ids = namesIn(tangrams)
      .filter((id) => id !== this.tangram)
      .filter((id) => d.fits(id, [...accepted], level, tangrams))
      .sort();
    const chip = (dragged: Dragged, icon: string | undefined) =>
      html`<button
        class="chip"
        title="Drag into the preview, or press to add to the part selected"
        @pointerdown=${(event: PointerEvent) => {
          if (event.button !== 0 || event.pointerType === "touch") return;
          event.preventDefault();
          this.builder?.drag(event, dragged);
        }}
        @click=${() => this.addFromPalette(dragged)}
      >
        <ha-icon icon=${icon ?? "mdi:shape-outline"}></ha-icon>${dragged.label}
      </button>`;
    return html`<div class="palette" role="group" aria-label="Parts to add">
      ${kinds.map((type) => chip({ kind: "new", type, label: labelFor(type) }, ICONS[type]))}
      ${
        ids.length
          ? html`<details class="tangrams">
              <summary>Tangrams (${ids.length})</summary>
              <div class="palette">
                ${ids.map((id) =>
                  chip({ kind: "new", type: "tangram", tangram: id, label: id }, ICONS.tangram),
                )}
              </div>
            </details>`
          : nothing
      }
    </div>`;
  }

  // --- the draft -------------------------------------------------------------------------------

  protected override willUpdate(changed: PropertyValues): void {
    // Going live, the demo's copies go: the preview shows the real states again.
    if (this.studio.live && Object.keys(this.copies).length) this.copies = {};
    const entry = this.entry;
    if (changed.has("tangram")) this.start(entry);
    else if (!this.draft && entry) this.start(entry);
    // Changed elsewhere, with nothing of ours to lose.
    else if (entry && this.base && !same(entry, this.base) && !this.busy && !this.dirty) {
      this.start(entry);
    }
  }

  private start(entry: RegistryEntry | undefined): void {
    this.base = entry;
    this.draft = isNode(entry?.definition) ? entry.definition : undefined;
    this.past = [];
    this.future = [];
    this.samples = {};
    this.mocks = {};
    this.copies = {};
    this.variant = undefined;
    this.played = [];
    this.sideBySide = false;
    this.selection = { kind: "node", path: [] };
    this.message = this.nextMessage === undefined ? undefined : { text: this.nextMessage };
    // Not known yet: it starts again when it is.
    if (entry) this.nextMessage = undefined;
    this.asking = undefined;
    this.naming = undefined;
    this.review = undefined;
    this.renaming = undefined;
    this.text = this.goodText = this.baseText = this.textError = undefined;
    try {
      const kept = JSON.parse(sessionStorage.getItem(draftKey(this.tangram)) ?? "null") as {
        revision?: string;
        draft: Draft;
        text?: string;
      } | null;
      if (kept && entry && entry.revision === kept.revision && this.draft) {
        this.past = [this.draft];
        this.draft = kept.draft;
        this.text = this.goodText = kept.text;
        this.message = { text: "Your unsaved changes are still here." };
      }
    } catch {
      // Storage that cannot be read holds no draft.
    }
    if (this.inFile && this.base?.writable) void this.loadText();
  }

  private async loadText(): Promise<void> {
    const { tangram } = this;
    try {
      const { text } = await readFile(this.hass, tangram);
      if (tangram !== this.tangram) return;
      this.baseText = text;
      this.text ??= text;
      this.goodText ??= text;
    } catch (error) {
      this.message = { error: true, text: messageOf(error) };
    }
  }

  private get entry(): RegistryEntry | undefined {
    const { tangrams } = this.snapshot;
    return Object.hasOwn(tangrams, this.tangram) ? tangrams[this.tangram] : undefined;
  }
  private get inFile(): boolean {
    return this.base !== undefined && this.base.origin !== "studio";
  }
  private get editable(): boolean {
    return this.base?.origin === "studio" || this.base?.writable === true;
  }
  private get dirty(): boolean {
    return (
      this.draft !== undefined &&
      (JSON.stringify(this.draft) !== JSON.stringify(this.base?.definition) ||
        this.textError !== undefined ||
        (this.baseText !== undefined && this.fileText !== this.baseText))
    );
  }

  /** Every edit goes through here. Edits of one thing in quick succession are one step to undo. */
  private edit(draft: Draft, key = ""): void {
    if (!this.draft || JSON.stringify(draft) === JSON.stringify(this.draft)) return;
    const now = Date.now();
    if (!key || key !== this.lastEdit.key || now - this.lastEdit.time > 1000) {
      this.past = [...this.past, this.draft].slice(-MAX_UNDO);
    }
    this.lastEdit = { key, time: now };
    this.future = [];
    if (key !== "text") this.dropBrokenText();
    this.put(draft);
  }
  /** An edit elsewhere on the page takes the place of text that says nothing. */
  private dropBrokenText(): void {
    if (this.textError === undefined) return;
    this.text = this.goodText;
    this.textError = undefined;
  }
  private put(draft: Draft): void {
    this.draft = draft;
    this.message = undefined;
    this.asking = undefined;
    this.review = undefined;
    try {
      if (this.dirty) {
        const kept = { revision: this.base?.revision, draft, text: this.goodText };
        sessionStorage.setItem(draftKey(this.tangram), JSON.stringify(kept));
      } else sessionStorage.removeItem(draftKey(this.tangram));
    } catch {
      // Not being able to keep the draft does not stop the editing.
    }
  }
  private step(from: Draft[], to: Draft[]): void {
    const next = from.at(-1);
    if (!next || !this.draft) return;
    to.push(this.draft);
    from.pop();
    this.lastEdit = { key: "", time: 0 };
    this.dropBrokenText();
    this.put(next);
  }

  private discard(): void {
    this.text = this.goodText = this.baseText;
    this.textError = undefined;
    this.edit(this.base?.definition as Draft);
    this.put(this.draft!);
  }

  /** The text of the file saying what the draft says, if it can be made to. */
  private get fileText(): string | undefined {
    const { text, draft } = this;
    if (text === undefined || !draft) return undefined;
    if (this.patched?.text !== text || this.patched.draft !== draft) {
      this.patched = { text, draft, result: patchText(text, draft) };
    }
    return this.patched.result;
  }

  private typed(text: string): void {
    this.text = text;
    const parsed = parseText(text);
    if ("error" in parsed) this.textError = parsed.error;
    else if (parsed.value.tangram !== this.tangram) {
      this.textError = `The id stays ${this.tangram}; use Rename to change it.`;
    } else {
      this.textError = undefined;
      this.goodText = text;
      const before = this.draft;
      this.edit(parsed.value, "text");
      // Only a comment changed.
      if (this.draft === before && before) this.put(before);
    }
  }

  private setNode(path: Path, node: unknown, key: string): void {
    this.edit({ ...this.draft, render: d.setAt(this.draft?.render, path, node) }, key);
  }

  private get params(): Node {
    return isNode(this.draft?.params) ? this.draft.params : {};
  }
  private get slots(): Node {
    return isNode(this.draft?.slots) ? this.draft.slots : {};
  }

  // --- preview ---------------------------------------------------------------------------------

  private memo: { on: unknown[]; tangrams: Tangrams; instance: Node } | undefined;
  /** The registry with this draft in it, and an instance to show; new only when they change. */
  private get shown(): { tangrams: Tangrams; instance: Node } {
    const on = [
      this.draft,
      this.samples,
      this.snapshot,
      this.roots,
      this.tangram,
      this.mocks,
      this.variant,
    ];
    if (this.memo?.on.every((value, i) => value === on[i])) return this.memo;
    const entry = { ...this.base, file: this.base?.file ?? this.tangram, definition: this.draft };
    const tangrams = { ...this.snapshot.tangrams, [this.tangram]: entry };
    const variant = this.variantOf(this.variant);
    const instance = this.instanceWith(this.samples, this.mocks, variant?.slots, !variant);
    this.memo = { on, tangrams, instance };
    return this.memo;
  }
  /** An instance to show with these sample values, made-up states and slot contents. */
  /**
   * The instance the preview shows. A variant is exactly what it says, so a parameter it leaves out
   * stays out; otherwise what the first use on a dashboard gives fills what the samples do not.
   */
  private instanceWith(samples: Node, mocks: Mocks, slots: unknown, uses: boolean): Node {
    const parsed = definitionSchema.safeParse(this.draft);
    const given = {
      ...(uses ? this.usable(givenIn(this.tangram, this.roots)) : {}),
      ...this.usable(samples),
    };
    const made = Object.keys(mocks).filter((id) => !mocks[id]!.missing);
    const instance = d.sampleInstance(parsed.success ? parsed.data : {}, this.tangram, given, [
      ...Object.keys(this.hass.states),
      ...made,
    ]);
    if (isNode(slots)) instance.slots = { ...(instance.slots as Node), ...slots };
    return instance;
  }
  /** Without values of parameters that have gone meanwhile. */
  private usable(values: Node): Node {
    return Object.fromEntries(
      Object.entries(values).filter(([name]) => Object.hasOwn(this.params, name)),
    );
  }
  /** What a parameter is worth in the preview. */
  private sample(name: string | undefined): unknown {
    if (name === undefined) return undefined;
    return (this.shown.instance.params as Node)[name];
  }

  // --- rendering -------------------------------------------------------------------------------

  override render() {
    const { draft } = this;
    if (!draft) {
      return html`<div class="messages">
        <div class="note warning">
          ${
            this.entry
              ? `${this.entry.file} does not hold a tangram that can be shown.`
              : `There is no tangram called ${this.tangram}.`
          }
        </div>
      </div>`;
    }
    const tree = d.outline(draft.render, this.snapshot.tangrams);
    const nav = html`<nav aria-label="Structure" @click=${this.picked}>
      ${this.structure(tree)}
    </nav>`;
    const stage = html`<div class="stage">${this.stage()}</div>`;
    const aside = html`<aside aria-label="Options">${this.inspector(tree)}</aside>`;
    const { layout } = this;
    return html`${this.tools()}
      <div class="messages">${this.messages()}</div>
      ${
        layout === "wide"
          ? html`<div class="panes">${nav}${stage}${aside}</div>`
          : layout === "medium"
            ? html`<div class="panes">
                ${stage}
                <div class="sidepanel">
                  ${this.switcher(["structure", "options"], this.side, (one) => (this.side = one))}
                  ${this.side === "structure" ? nav : aside}
                </div>
              </div>`
            : html`<div class="panes">
                  ${this.pane === "structure" ? nav : this.pane === "options" ? aside : stage}
                </div>
                ${this.switcher(
                  ["structure", "preview", "options"],
                  this.pane,
                  (one) => (this.pane = one),
                )}`
      }`;
  }

  /** A part picked in the structure shows its options, where they are not beside it. */
  private readonly picked = (event: Event): void => {
    if (this.layout === "wide") return;
    const item = event
      .composedPath()
      .some((element) => element instanceof HTMLElement && element.matches("button.item"));
    if (!item) return;
    if (this.layout === "medium") this.side = "options";
    else this.pane = "options";
  };

  /** Tabs between panes, named after what is selected where that helps. */
  private switcher<T extends "structure" | "preview" | "options">(
    panes: T[],
    current: T,
    choose: (pane: T) => void,
  ) {
    const icons = {
      structure: "mdi:file-tree-outline",
      preview: "mdi:eye-outline",
      options: "mdi:tune-variant",
    };
    const names = { structure: "Structure", preview: "Preview", options: "Options" };
    return html`<div class="switch" role="tablist" aria-label="Panes">
      ${panes.map(
        (pane) =>
          html`<button role="tab" aria-selected=${pane === current} @click=${() => choose(pane)}>
            <ha-icon icon=${icons[pane]}></ha-icon><span>${names[pane]}</span>
          </button>`,
      )}
    </div>`;
  }

  private tools() {
    const { editable, dirty, busy } = this;
    return html`<div class="bar tools">
      ${
        editable
          ? html`<button
                class="primary"
                title="Ctrl+S"
                ?disabled=${!dirty || busy || this.textError !== undefined}
                @click=${() => this.save()}
              >
                Save
              </button>
              <button ?disabled=${!dirty || busy} @click=${() => this.discard()}>
                Discard changes
              </button>`
          : nothing
      }
      ${iconButton("mdi:undo", "Undo", () => this.step(this.past, this.future), !this.past.length)}
      ${iconButton(
        "mdi:redo",
        "Redo",
        () => this.step(this.future, this.past),
        !this.future.length,
      )}
      <span class="grow dim">
        ${
          dirty && editable
            ? "Not saved"
            : this.base?.origin === "shipped"
              ? "Standard, read-only"
              : this.inFile
                ? `In ${this.base?.file ?? "a file"}`
                : "Saved"
        }
      </span>
      ${
        this.layout === "wide"
          ? this.more()
          : html`<span class="more">
              <button
                class="icon"
                aria-label="More"
                title="More"
                aria-haspopup="true"
                aria-expanded=${this.menuOpen}
                @click=${() => (this.menuOpen = !this.menuOpen)}
              >
                <ha-icon icon="mdi:dots-vertical"></ha-icon>
              </button>
              ${
                this.menuOpen
                  ? html`<div class="menu" @click=${this.closeMenu}>${this.more()}</div>`
                  : nothing
              }
            </span>`
      }
      <tgs-export-dialog
        .hass=${this.hass}
        .tangrams=${this.exportable()}
        .tangram=${this.tangram}
      ></tgs-export-dialog>
    </div>`;
  }

  /** Duplicate, export, rename and delete: beside the rest when there is room, else in a menu. */
  private more() {
    const { editable, dirty, busy } = this;
    return html`<button
        @click=${() =>
          (this.naming = {
            what: "copy",
            path: [],
            type: "",
            // A copy of a shipped one cannot keep the std_ that marks them.
            id: d.unique(
              this.tangram.startsWith("std_")
                ? this.tangram.replace(/^std_/, "my_")
                : `${this.tangram}_copy`,
              namesIn(this.snapshot.tangrams),
            ),
          })}
      >
        <ha-icon icon="mdi:content-copy"></ha-icon>Duplicate
      </button>
      <button
        title="As text to share, without the entity ids of this house"
        @click=${() =>
          (this.renderRoot.querySelector("tgs-export-dialog") as { open(): void } | null)?.open()}
      >
        <ha-icon icon="mdi:export"></ha-icon>Export
      </button>
      ${
        editable
          ? html`<button
              ?disabled=${busy || dirty}
              title=${dirty ? "Save or discard your changes first" : "Give it another id"}
              @click=${() => (this.renaming = { id: this.tangram, update: false })}
            >
              Rename
            </button>`
          : nothing
      }
      ${
        editable && !this.inFile
          ? html`<button class="danger" ?disabled=${busy} @click=${() => this.askDelete()}>
              Delete
            </button>`
          : nothing
      }`;
  }

  private readonly closeMenu = (): void => {
    this.menuOpen = false;
  };

  /** The tangrams to export from: this one as it is on the page, saved or not. */
  private exportable(): Tangrams {
    const tangrams = this.snapshot.tangrams;
    const here = tangrams[this.tangram];
    if (!here || !this.draft) return tangrams;
    const next: Tangrams = { ...tangrams, [this.tangram]: { ...here, definition: this.draft } };
    next[ALIASES] = tangrams[ALIASES];
    return next;
  }

  private messages() {
    const { message, asking, naming, entry } = this;
    const foreign = this.editable && entry?.revision !== this.base?.revision && !this.busy;
    return html`${
      this.editable
        ? nothing
        : this.base?.origin === "shipped"
          ? html`<div class="note">
              <strong>${this.tangram}</strong> ships with Tangram Studio and is updated with it, so
              the Studio does not change it. Use it on a dashboard as it is, or duplicate it to make
              your own. You can try things out here.
            </div>`
          : html`<div class="note">
              <strong>${this.base?.file}</strong> is a link to a file elsewhere, so the Studio does
              not change it. You can try things out here, and keep them by duplicating it.
            </div>`
    }
    ${
      foreign
        ? html`<div class="note warning" role="alert">
            <p>
              ${
                entry
                  ? "Someone else saved this tangram while you were editing it."
                  : "This tangram was deleted while you were editing it."
              }
              Saving would overwrite their work, so it is not possible; duplicate yours to keep it.
            </p>
            ${
              entry
                ? html`<button
                    @click=${() => {
                      sessionStorage.removeItem(draftKey(this.tangram));
                      this.start(entry);
                    }}
                  >
                    Drop mine and load theirs
                  </button>`
                : nothing
            }
          </div>`
        : nothing
    }
    ${
      asking
        ? html`<div class="note warning" role="alert">
            <p>
              ${
                asking.what === "save"
                  ? "Saving this would break places that work now:"
                  : asking.places.length
                    ? "Deleting this tangram leaves an error in these places:"
                    : "This tangram is not used anywhere. Delete it?"
              }
            </p>
            <ul>
              ${asking.places.map(
                ({ where, url, error }) =>
                  html`<li>
                    <a href=${url} target="_blank">${where}</a>${error ? `: ${error}` : ""}
                  </li>`,
              )}
            </ul>
            <div class="bar">
              <button
                class="danger"
                @click=${() => (asking.what === "save" ? this.store() : this.delete())}
              >
                ${asking.what === "save" ? "Save anyway" : "Delete"}
              </button>
              <button @click=${() => (this.asking = undefined)}>Cancel</button>
            </div>
          </div>`
        : nothing
    }
    ${this.reviewNote()} ${this.renameNote()}
    ${
      naming
        ? html`<div class="note">
            <p>
              ${
                naming.what === "copy"
                  ? "Copy what is on this page to a new tangram called:"
                  : "Make this part a tangram of its own, used here and wherever you like, called:"
              }
            </p>
            <div class="bar">
              <input
                aria-label="Id"
                .value=${naming.id}
                @input=${(event: Event) => {
                  naming.id = d.slug((event.target as HTMLInputElement).value);
                }}
                @keydown=${(event: KeyboardEvent) => {
                  if (event.key === "Enter") void this.named();
                }}
              />
              <button class="primary" ?disabled=${this.busy} @click=${() => this.named()}>
                Create
              </button>
              <button @click=${() => (this.naming = undefined)}>Cancel</button>
            </div>
          </div>`
        : nothing
    }
    ${
      message
        ? html`<div class="note ${message.error ? "error" : ""}" role="status">
            ${message.text}
          </div>`
        : nothing
    }`;
  }

  private reviewNote() {
    const { review } = this;
    if (review === undefined) return nothing;
    const lines = diffLines(this.baseText ?? "", review);
    return html`<div class="note">
      <p>This is what changes in <strong>${this.base?.file}</strong>:</p>
      <pre class="diff">
${lines.map((line) =>
          line === "gap"
            ? html`<span class="dim"> …</span> `
            : html`<span class=${line.kind}>${MARK[line.kind]}${line.text}</span> `,
        )}</pre>
      <div class="bar">
        <button class="primary" ?disabled=${this.busy} @click=${() => this.store()}>
          Write the file
        </button>
        <button @click=${() => (this.review = undefined)}>Cancel</button>
      </div>
    </div>`;
  }

  private renameNote() {
    const { renaming, roots } = this;
    if (!renaming) return nothing;
    const { tangrams } = this.snapshot;
    const uses = roots ? usagesOf(this.tangram, roots, tangrams) : [];
    const open = uses.filter(({ fixed }) => !fixed);
    const fixed = uses.filter((use) => use.fixed);
    const list = (places: Usage[]) =>
      html`<ul>
        ${places.map(
          ({ where, url }) => html`<li><a href=${url} target="_blank">${where}</a></li>`,
        )}
      </ul>`;
    return html`<div class="note">
      <p>
        The old name keeps working for as long as anything uses it, and is then free again.
        ${uses.length ? nothing : "Nothing uses this tangram."}
      </p>
      ${
        open.length
          ? html`<label class="check">
                <input
                  type="checkbox"
                  .checked=${renaming.update}
                  @change=${(event: Event) => {
                    const update = (event.target as HTMLInputElement).checked;
                    this.renaming = { ...renaming, update };
                  }}
                />
                <span
                  >Change these places to the new name too. This edits those dashboards, the ones in
                  use included.</span
                >
              </label>
              ${list(open)}`
          : nothing
      }
      ${
        fixed.length
          ? html`<p>These are kept in YAML that the Studio does not change:</p>
              ${list(fixed)}`
          : nothing
      }
      <div class="bar">
        <input
          aria-label="New id"
          .value=${renaming.id}
          @input=${(event: Event) => {
            renaming.id = d.slug((event.target as HTMLInputElement).value);
          }}
          @keydown=${(event: KeyboardEvent) => {
            if (event.key === "Enter") void this.rename();
          }}
        />
        <button class="primary" ?disabled=${this.busy} @click=${() => this.rename()}>Rename</button>
        <button @click=${() => (this.renaming = undefined)}>Cancel</button>
      </div>
    </div>`;
  }

  private async rename(): Promise<void> {
    const { renaming, tangram: old } = this;
    if (!renaming || this.busy || this.dirty) return;
    const { id, update } = renaming;
    if (!id || id === old) return;
    this.busy = true;
    try {
      const { revision = "" } = this.base!;
      const { changed, failed } = await renameTangram(this.hass, old, id, revision, update);
      sessionStorage.removeItem(draftKey(old));
      const done = changed === 1 ? "1 place was changed." : `${changed} places were changed.`;
      const said = [
        `${old} is called ${id} now.`,
        update ? done : "",
        failed.length ? `Not changed: ${failed.join("; ")}.` : "",
      ];
      this.nextMessage = said.filter(Boolean).join(" ");
      this.renaming = undefined;
      // Already on its way there if the old name led to the new one.
      if (this.tangram === old) navigate(`/tangram-studio/${id}`, true);
      else {
        this.message = { text: this.nextMessage };
        this.nextMessage = undefined;
      }
      this.roots = rootsOf(await loadDashboards(this.hass));
    } catch (error) {
      this.message = { error: true, text: messageOf(error) };
    } finally {
      this.busy = false;
    }
  }

  private stage() {
    const { tangrams, instance } = this.shown;
    const parsed = definitionSchema.safeParse(this.draft);
    const all = parsed.success ? paramsForm(parsed.data) : [];
    const isList = (name: string) => parsed.success && parsed.data.params?.[name]?.type === "list";
    const fields = all.filter(({ name }) => !isList(name));
    const lists = all.filter(({ name }) => isList(name));
    const given = (instance.params ?? {}) as Node;
    const data = withDefaults(parsed.success ? parsed.data.params : {}, given);
    const resolved = resolveInstance(instance, tangrams);
    const entities = resolved.ok ? entitiesIn(resolved.config) : [];
    const mocked = Object.keys(this.mocks).length > 0;
    return html`<div class="bar" style="margin-bottom: 8px">
        ${WIDTHS.map(
          ({ label: name, width, title }) =>
            html`<button
              aria-pressed=${this.width === width}
              title=${title}
              @click=${() => (this.width = width)}
            >
              ${name}
            </button>`,
        )}
        <button
          aria-pressed=${this.onlyHere}
          aria-label="Only at this width"
          title="Options changed in the inspector apply only at the width shown"
          @click=${() => (this.onlyHere = !this.onlyHere)}
        >
          <ha-icon icon="mdi:arrow-expand-horizontal"></ha-icon
          ><span class="label">Only at this width</span>
        </button>
        ${
          this.editable
            ? html`<button
                aria-pressed=${this.arranging}
                aria-label="Arrange"
                title="Press a part in the preview to select it, drag it to move it, drag a card's edge to set its width"
                @click=${() => (this.arranging = !this.arranging)}
              >
                <ha-icon icon="mdi:cursor-move"></ha-icon><span class="label">Arrange</span>
              </button>`
            : nothing
        }
        ${this.lookTools()} ${liveSwitch(this.studio.live)}
      </div>
      ${this.variantsBar()}
      ${this.sideBySide && Object.keys(this.variants).length ? this.allVariants(tangrams) : this.single(tangrams, instance)}

      <p class="dim center">
        ${
          this.arranging && this.editable && !this.sideBySide
            ? "Arranging: a press selects a part, a drag moves it, the handle on a selected card's edge sets its width."
            : this.variant !== undefined
              ? "A variant is always a demo: presses change only its made-up states."
              : this.studio.live
                ? mocked
                  ? "Live: pressing things here really does them, except on made-up states."
                  : "Live: pressing things here really does them."
                : "Demo: presses change only the preview's copies of the entities, never Home Assistant."
        }
        ${
          Object.keys(this.copies).length && !this.studio.live && this.variant === undefined
            ? html`<button class="link-like" @click=${() => (this.copies = {})}>
                Back to the real states
              </button>`
            : nothing
        }
      </p>
      ${
        this.played.length
          ? html`<ul class="played" aria-live="polite">
              ${this.played.map(
                (action) =>
                  html`<li>
                    ${action.entity ? html`<strong>${action.entity}</strong>` : nothing}
                    ${action.text}${action.after || !action.entity ? "" : ", which changes nothing here"}
                  </li>`,
              )}
            </ul>`
          : nothing
      }
      ${
        parsed.success
          ? nothing
          : html`<div class="note error" role="alert">
              <ul>
                ${issues(parsed.error).map((error) => html`<li>${error}</li>`)}
              </ul>
            </div>`
      }
      ${
        all.length
          ? html`<div class="samples">
              <h3>Try it with</h3>
              <ha-form
                .hass=${this.hass}
                .data=${templateTexts(fields, data)}
                .schema=${withTemplates(fields, data)}
                .computeLabel=${label}
                @value-changed=${(event: Change) => {
                  event.stopPropagation();
                  this.samples = fromTemplateTexts(fields, data, {
                    ...data,
                    ...(event.detail.value as Node),
                  });
                }}
              ></ha-form>
              ${lists.map(
                ({ name }) =>
                  html`<h4>${label({ name })}</h4>
                    <tgs-list-param-editor
                      .hass=${this.hass}
                      .param=${parsed.success ? parsed.data.params![name] : undefined}
                      .name=${name}
                      .value=${data[name]}
                      .path=${["params", name]}
                      @value-changed=${(event: Change) => {
                        event.stopPropagation();
                        this.samples = { ...data, [name]: event.detail.value };
                      }}
                    ></tgs-list-param-editor>`,
              )}
            </div>`
          : nothing
      }
      <div class="samples">
        <h3>Entity states</h3>
        <p class="dim">
          Show any entity as unavailable, unknown, missing, with a long name, or in a state you make
          up. Only this preview sees them. Templates, and conditions in Home Assistant's own format,
          are worked out by Home Assistant, from the real states.
        </p>
        <tgs-states-panel
          .hass=${this.hass}
          .entities=${entities}
          .mocks=${this.mocks}
          @mocks-changed=${(event: CustomEvent<Mocks>) => (this.mocks = event.detail)}
        ></tgs-states-panel>
      </div>`;
  }

  // --- look and variants -------------------------------------------------------------------------

  private single(tangrams: Tangrams, instance: Node) {
    const arranging = this.arranging && this.editable;
    return html`${arranging ? this.palette() : nothing}
      <div
        class=${arranging ? "frame arranging" : "frame"}
        style=${styleMap({ width: `${this.width + 34}px`, ...this.lookStyle() })}
      >
        <tgs-studio-preview
          .hass=${this.hass}
          .tangrams=${tangrams}
          .instance=${instance}
          .mocks=${this.shownMocks}
          ?builder=${arranging}
          ?demo=${this.variant !== undefined}
          @mock-action=${(event: CustomEvent<MockAction>) => this.play(event.detail)}
        ></tgs-studio-preview>
      </div>`;
  }

  private variantMemo:
    { on: unknown[]; shown: { name: string; instance: Node; mocks: Mocks }[] } | undefined;
  private allVariants(tangrams: Tangrams) {
    const on = [this.draft, this.snapshot, this.roots, this.hass.states];
    if (!this.variantMemo?.on.every((value, i) => value === on[i])) {
      const shown = Object.entries(this.variants).map(([name, variant]) => {
        const mocks = isNode(variant.states) ? mocksOf(variant.states, this.hass.states) : {};
        const samples = isNode(variant.params) ? variant.params : {};
        return { name, mocks, instance: this.instanceWith(samples, mocks, variant.slots, false) };
      });
      this.variantMemo = { on, shown };
    }
    return html`<div class="side">
      ${this.variantMemo.shown.map(
        ({ name, instance, mocks }) =>
          html`<figure>
            <figcaption>
              <button
                class="link-like"
                @click=${() => {
                  this.sideBySide = false;
                  this.showVariant(name);
                }}
              >
                ${name}
              </button>
              <span class="dim">${String(this.variants[name]?.description ?? "")}</span>
            </figcaption>
            <div
              class="frame"
              style=${styleMap({ width: `${this.width + 34}px`, ...this.lookStyle() })}
            >
              <tgs-studio-preview
                .hass=${this.hass}
                .tangrams=${tangrams}
                .instance=${instance}
                .mocks=${mocks}
                quiet
                demo
                @mock-action=${(event: CustomEvent<MockAction>) =>
                  (this.played = [event.detail, ...this.played].slice(0, 5))}
              ></tgs-studio-preview>
            </div>
          </figure>`,
      )}
    </div>`;
  }

  private lookTools() {
    const themes = themesOf(this.hass);
    const viewTheme = this.viewTheme();
    const names = Object.keys(themes.themes ?? {})
      .filter((name) => name !== viewTheme)
      .sort((a, b) => a.localeCompare(b));
    const { dark, modes } = this.shownLook();
    return html`<span class="grow"></span>
      <select
        aria-label="Theme"
        .value=${live(this.look.theme ?? "")}
        @change=${(event: Event) => {
          const value = (event.target as HTMLSelectElement).value;
          this.look = { ...this.look, theme: value === "" ? undefined : value };
        }}
      >
        <option value="">
          ${viewTheme ? `Its views' theme: ${viewTheme}` : "This page's theme"}
        </option>
        <option value="_page" ?hidden=${!viewTheme}>This page's theme</option>
        <option value="default">Home Assistant</option>
        ${names.map((name) => html`<option value=${name}>${name}</option>`)}
      </select>
      ${this.tangramThemes()}
      ${(["light", "dark"] as const).map(
        (mode) =>
          html`<button
            aria-pressed=${dark === (mode === "dark")}
            aria-label=${mode === "dark" ? "Dark" : "Light"}
            ?disabled=${!modes.includes(mode)}
            title=${modes.includes(mode) ? "" : "This theme has no " + mode + " mode"}
            @click=${() => (this.look = { ...this.look, dark: mode === "dark" })}
          >
            <ha-icon
              icon=${mode === "dark" ? "mdi:weather-night" : "mdi:white-balance-sunny"}
            ></ha-icon
            ><span class="label">${mode === "dark" ? "Dark" : "Light"}</span>
          </button>`,
      )}`;
  }

  /** Which of this library's themes the previews show, the global one unless another is chosen. */
  private tangramThemes() {
    const themes = this.snapshot.themes ?? {};
    const global = this.snapshot.theme;
    const label = (id: string) => {
      const name = (themes[id]?.definition as { name?: unknown } | undefined)?.name;
      return typeof name === "string" && name ? name : id;
    };
    return html`<select
      aria-label="Tangram theme"
      .value=${live(this.look.tangram ?? "_global")}
      @change=${(event: Event) => {
        const value = (event.target as HTMLSelectElement).value;
        this.look = { ...this.look, tangram: value === "_global" ? undefined : value };
      }}
    >
      <option value="_global">${global ? `Global: ${label(global)}` : "No tangram theme"}</option>
      ${global ? html`<option value="">No tangram theme</option>` : nothing}
      ${Object.keys(themes)
        .sort()
        .map((id) => html`<option value=${id}>${label(id)}</option>`)}
    </select>`;
  }

  /**
   * The Home Assistant theme of the views this tangram is on, when they share one that this Home
   * Assistant has: the previews show it unless another is chosen, as the dashboard shows the cards.
   */
  private viewTheme(): string | undefined {
    if (!this.roots) return undefined;
    const theme = viewThemeOf(this.tangram, this.roots, this.snapshot.tangrams);
    return theme && themesOf(this.hass).themes?.[theme] ? theme : undefined;
  }

  /** The look as shown: a theme with one mode only is always shown in that mode. */
  private shownLook(): { theme: string | undefined; dark: boolean; modes: string[] } {
    const themes = themesOf(this.hass);
    const theme = this.look.theme === "_page" ? undefined : (this.look.theme ?? this.viewTheme());
    const own = theme && theme !== "default" ? themes.themes?.[theme] : undefined;
    const modes: string[] = own ? modesOf(own) : ["light", "dark"];
    let dark = this.look.dark ?? Boolean(themes.darkMode);
    if (!modes.includes(dark ? "dark" : "light")) dark = modes[0] === "dark";
    return { theme, dark, modes };
  }

  private lookStyle(): Record<string, string> {
    const themes = themesOf(this.hass);
    const { theme, dark } = this.shownLook();
    const vars = lookVariables({ theme, dark }, themes, baseVariables(), pageVariables());
    // A chosen tangram theme over the global one; "" takes every variable back to its default.
    const chosen = this.look.tangram;
    if (chosen !== undefined) {
      const { theme: own } = chosen ? readTheme(this.snapshot, chosen) : {};
      const set = own ? themeVariables(own, dark) : {};
      for (const name of THEME_VARIABLES)
        vars[`--tangram-${name}`] = set[`--tangram-${name}`] ?? "initial";
    }
    return Object.keys(vars).length
      ? {
          ...vars,
          background: "var(--primary-background-color)",
          color: "var(--primary-text-color)",
        }
      : {};
  }

  private get variants(): Record<string, Node> {
    const variants = this.draft?.variants;
    return isNode(variants) ? (variants as Record<string, Node>) : {};
  }
  private variantOf(name: string | undefined): Node | undefined {
    return name === undefined ? undefined : this.variants[name];
  }

  private showVariant(name: string | undefined): void {
    const variant = this.variantOf(name);
    this.variant = name;
    this.samples = isNode(variant?.params) ? variant.params : {};
    this.mocks = isNode(variant?.states) ? mocksOf(variant.states, this.hass.states) : {};
    this.copies = {};
    this.played = [];
  }

  /** The samples and mocks as a variant: parameters only where they differ from the defaults. */
  private asVariant(description: unknown): Node {
    const declared = isNode(this.draft?.params) ? (this.draft.params as Record<string, Param>) : {};
    const defaults = withDefaults(declared, {});
    const params = Object.fromEntries(
      Object.entries(this.usable(this.samples)).filter(
        ([name, value]) => JSON.stringify(value) !== JSON.stringify(defaults[name]),
      ),
    );
    const states = statesOf(this.mocks, this.hass.states);
    const slots = this.variantOf(this.variant)?.slots;
    return Object.fromEntries(
      Object.entries({ description, params, slots, states }).filter(
        ([, value]) => value !== undefined && (!isNode(value) || Object.keys(value).length > 0),
      ),
    );
  }

  private keepVariant(name: string): void {
    if (!this.draft) return;
    const before = this.variantOf(name);
    const variants = { ...this.variants, [name]: this.asVariant(before?.description) };
    this.edit({ ...this.draft, variants }, `variant:${name}`);
    this.variant = name;
    this.namingVariant = undefined;
  }

  private dropVariant(name: string): void {
    if (!this.draft) return;
    const variants = { ...this.variants };
    delete variants[name];
    const draft: Draft = { ...this.draft, variants };
    if (Object.keys(variants).length === 0) delete draft.variants;
    this.edit(draft);
    this.showVariant(undefined);
  }

  private variantsBar() {
    const names = Object.keys(this.variants);
    const current = this.variantOf(this.variant);
    const changed =
      current !== undefined &&
      JSON.stringify(this.asVariant(current.description)) !== JSON.stringify(current);
    const anything =
      Object.keys(this.mocks).length > 0 || Object.keys(this.usable(this.samples)).length > 0;
    const naming = this.namingVariant;
    return html`<div class="bar variants" role="group" aria-label="Variants">
      <span class="wide-only bar">
        <button
          aria-pressed=${this.variant === undefined}
          @click=${() => this.showVariant(undefined)}
        >
          As it is
        </button>
        ${names.map(
          (name) =>
            html`<button
              aria-pressed=${this.variant === name}
              title=${String(this.variants[name]?.description ?? "")}
              @click=${() => this.showVariant(name)}
            >
              ${name}
            </button>`,
        )}
      </span>
      ${
        names.length
          ? html`<select
              class="narrow-only"
              aria-label="Variant"
              .value=${live(this.variant ?? "")}
              @change=${(event: Event) => {
                const value = (event.target as HTMLSelectElement).value;
                this.showVariant(value === "" ? undefined : value);
              }}
            >
              <option value="">As it is</option>
              ${names.map((name) => html`<option value=${name}>${name}</option>`)}
            </select>`
          : nothing
      }
      ${
        names.length
          ? html`<button
              aria-pressed=${this.sideBySide}
              aria-label="All at once"
              title="Show every variant at once"
              @click=${() => (this.sideBySide = !this.sideBySide)}
            >
              <ha-icon icon="mdi:view-grid-outline"></ha-icon><span class="label">All at once</span>
            </button>`
          : nothing
      }
      <span class="grow"></span>
      ${
        !this.editable || this.sideBySide
          ? nothing
          : naming !== undefined
            ? html`<form
                class="bar"
                @submit=${(event: Event) => {
                  event.preventDefault();
                  if (naming.trim()) this.keepVariant(naming.trim());
                }}
              >
                <input
                  aria-label="Name of the variant"
                  placeholder="Name"
                  .value=${live(naming)}
                  @input=${(event: Event) =>
                    (this.namingVariant = (event.target as HTMLInputElement).value)}
                />
                <button class="primary" ?disabled=${!naming.trim()}>
                  ${Object.hasOwn(this.variants, naming.trim()) ? "Replace" : "Keep"}
                </button>
                <button type="button" @click=${() => (this.namingVariant = undefined)}>
                  Cancel
                </button>
              </form>`
            : html`${
                  changed
                    ? html`<button @click=${() => this.keepVariant(this.variant!)}>
                        Update ${this.variant}
                      </button>`
                    : nothing
                }
                <button
                  ?disabled=${!anything}
                  title=${anything ? "" : "Set parameters or entity states first"}
                  @click=${() => (this.namingVariant = "")}
                >
                  Keep as a variant
                </button>
                ${
                  this.variant !== undefined
                    ? iconButton("mdi:delete-outline", `Remove the variant ${this.variant}`, () =>
                        this.dropVariant(this.variant!),
                      )
                    : nothing
                }`
      }
    </div>`;
  }

  private play(action: MockAction): void {
    this.played = [action, ...this.played].slice(0, 5);
    if (!action.after || !action.entity) return;
    // A made-up state changes; in a demo, a real entity's copy does, and the entity stays real.
    if (Object.hasOwn(this.mocks, action.entity))
      this.mocks = {
        ...this.mocks,
        [action.entity]: after(this.mocks[action.entity], action.after),
      };
    else
      this.copies = {
        ...this.copies,
        [action.entity]: after(this.copies[action.entity], action.after),
      };
  }

  private shownMemo?: { on: unknown[]; mocks: Mocks };
  /** What the preview shows: the made-up states, over a demo's copies. */
  private get shownMocks(): Mocks {
    const copies = this.studio.live || this.variant !== undefined ? {} : this.copies;
    const on = [copies, this.mocks];
    if (!this.shownMemo?.on.every((value, i) => value === on[i]))
      this.shownMemo = {
        on,
        mocks: Object.keys(copies).length ? { ...copies, ...this.mocks } : this.mocks,
      };
    return this.shownMemo.mocks;
  }

  // --- structure -------------------------------------------------------------------------------

  private structure(tree: TreeNode) {
    const current = this.selection;
    const entry = (selection: Selection, icon: string, text: string, note = "") =>
      html`<button
        class="item"
        aria-current=${JSON.stringify(selection) === JSON.stringify(current)}
        aria-label=${note ? `${text}, ${note}` : nothing}
        @click=${() => (this.selection = selection)}
      >
        <ha-icon icon=${icon}></ha-icon><span>${text}</span><span class="dim">${note}</span>
      </button>`;
    const unused = (uses: Path[]) => (uses.length ? "" : "not used");
    return html`<h2 class="small">Component</h2>
      ${this.branch(tree)}
      <h2 class="small bar">
        Parameters
        <button class="add" @click=${() => this.addParam()}>Add</button>
      </h2>
      ${
        Object.keys(this.params).length
          ? nothing
          : html`<p class="dim">
              None: every use is the same. Use the link beside an option to let each use set it.
            </p>`
      }
      ${Object.entries(this.params).map(([name, param]) =>
        entry(
          { kind: "param", name },
          "mdi:link-variant",
          name,
          unused(d.usesOfParam(this.draft!, name)) || (isNode(param) ? String(param.type) : ""),
        ),
      )}
      ${Object.keys(this.slots).length ? html`<h2 class="small">Slots</h2>` : nothing}
      ${Object.entries(this.slots).map(([name, slot]) =>
        entry(
          { kind: "slot", name },
          ICONS.slot!,
          name,
          unused(d.usesOfSlot(this.draft!, name)) ||
            (isNode(slot) ? acceptsInWords(slot.accepts) : ""),
        ),
      )}
      <h2 class="small">Tangram</h2>
      ${entry({ kind: "about" }, "mdi:information-outline", "About and uses")}
      ${entry({ kind: "yaml" }, "mdi:code-braces", "YAML")}`;
  }

  private branch(item: TreeNode): TemplateResult {
    const { path, kind, type } = item;
    const current =
      this.selection.kind === "node" &&
      JSON.stringify(this.selection.path) === JSON.stringify(path);
    const button = html`<button
      class="item"
      aria-current=${current}
      @click=${() => (this.selection = { kind: "node", path })}
    >
      <ha-icon icon=${ICONS[kind === "component" ? type : kind] ?? ICONS.other!}></ha-icon>
      <span>${this.titleOf(item)}</span>
    </button>`;
    // In a list, it can be dragged to another place in it or in a list that takes the same parts.
    const movable = typeof path.at(-1) === "number";
    return html`${
      movable
        ? html`<div class="movable">
            <span class="drag" aria-hidden="true" title="Drag to move" @pointerdown=${startDrag}>
              <ha-icon icon="mdi:drag"></ha-icon>
            </span>
            ${button}
          </div>`
        : button
    }
    ${item.groups.map(
      (group) =>
        html`<div class="children">
          <div class="group">${labelFor(group.label)}${this.adder(group)}</div>
          <div .dragList=${{ path: group.key, kind: group.accepts }}>
            ${group.items.map(
              (child) =>
                html`<div data-drag-item data-drag-label=${this.titleOf(child)}>
                  ${this.branch(child)}
                </div>`,
            )}
          </div>
        </div>`,
    )}`;
  }

  private titleOf({ kind, type, node }: TreeNode): string {
    if (kind === "slot") return `Slot: ${type}`;
    if (kind === "each" && isNode(node)) {
      if (typeof node.$if === "string") return `If ${node.$if} is given`;
      const source = isNode(node.$each) ? `${String(node.$each.$item)}` : String(node.$each);
      return `For each ${String(node.as ?? source)} in ${source}`;
    }
    if (!isNode(node)) return "Something else";
    if (kind === "tangram") return String(node.tangram ?? "Tangram");
    if (type === "ha_card" && isNode(node.card)) {
      return `${String(node.card.type)}${node.card.heading ? `: ${stringOf(node.card.heading)}` : ""}`;
    }
    const entity = this.sample(d.paramOf(node.entity)) ?? node.entity;
    const text =
      stringOf(node.name) ||
      (isNode(node.title) ? stringOf(node.title.text) : "") ||
      (typeof entity === "string"
        ? stringOf(this.hass.states[entity]?.attributes.friendly_name) || entity
        : "");
    return text ? `${labelFor(type)}: ${text}` : labelFor(type);
  }

  /** What can be put into a list of the component. */
  private adder(group: Group) {
    const kinds = this.kindsFor(group);
    const level = d.levelOf(this.draft?.render, this.snapshot.tangrams);
    const ids = namesIn(this.snapshot.tangrams)
      .filter((id) => id !== this.tangram)
      .filter((id) => d.fits(id, group.accepts, level, this.snapshot.tangrams))
      .sort();
    return html`<select
      aria-label="Add to ${labelFor(group.label)}"
      .value=${""}
      @change=${(event: Event) => {
        const select = event.target as HTMLSelectElement;
        const [what, value = ""] = select.value.split(":");
        select.value = "";
        if (what) this.add(group, what, value);
      }}
    >
      <option value="">Add…</option>
      ${kinds.map((kind) => html`<option value="new:${kind}">${labelFor(kind)}</option>`)}
      ${
        ids.length
          ? html`<optgroup label="Tangrams">
              ${ids.map((id) => html`<option value="tangram:${id}">${id}</option>`)}
            </optgroup>`
          : nothing
      }
      <option value="slot:">Slot, filled in by each use</option>
    </select>`;
  }

  private add(group: Group, what: string, value: string): void {
    const { draft } = this;
    if (!draft) return;
    const items = d.getAt(draft.render, group.key);
    const path = [...group.key, Array.isArray(items) ? items.length : 0];
    if (what === "slot") this.edit(d.addSlot(draft, group.key, group.accepts));
    else {
      const item: Node =
        what === "tangram"
          ? this.newInstance(value)
          : d.starter(value, value === "sub_button" ? undefined : this.anEntity(value));
      this.edit(d.insert(draft, group.key, item));
    }
    this.selection = { kind: "node", path };
  }

  private anEntity(type: string): string | undefined {
    const domain =
      type === "row" || type === "list" || type === "badges" || type === "graph"
        ? "sensor."
        : type === "forecast"
          ? "weather."
          : "light.";
    return Object.keys(this.hass.states).find((id) => id.startsWith(domain));
  }

  /** A tangram to put inside, with what it needs filled in. */
  private newInstance(id: string): Node {
    const parsed = definitionSchema.safeParse(this.snapshot.tangrams[id]?.definition);
    if (!parsed.success) return { type: "tangram", tangram: id };
    const { params } = d.sampleInstance(parsed.data, id, {}, Object.keys(this.hass.states));
    return {
      type: "tangram",
      tangram: id,
      ...(Object.keys(params as Node).length > 0 && { params }),
    };
  }

  private addParam(): void {
    const name = d.unique("parameter", Object.keys(this.params));
    this.edit(d.setParam(this.draft!, name, { type: "string" }));
    this.selection = { kind: "param", name };
  }

  // --- inspector -------------------------------------------------------------------------------

  private inspector(tree: TreeNode): TemplateResult {
    const { selection } = this;
    switch (selection.kind) {
      case "param":
        return Object.hasOwn(this.params, selection.name)
          ? this.paramInspector(selection.name)
          : this.nodeInspector(tree);
      case "slot":
        return Object.hasOwn(this.slots, selection.name)
          ? this.slotInspector(selection.name)
          : this.nodeInspector(tree);
      case "about":
        return this.aboutInspector();
      case "yaml":
        return this.yamlInspector();
      case "node":
        return this.nodeInspector(findNode(tree, selection.path) ?? tree);
    }
  }

  private nodeInspector(item: TreeNode): TemplateResult {
    const { path, kind, type } = item;
    const list = path.at(-2);
    const inList = typeof path.at(-1) === "number";
    const head = html`<div class="bar">
      <h2 class="grow">${this.titleOf(item)}</h2>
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
          : nothing
      }
    </div>`;
    if (kind === "slot") {
      return html`${head}
        <p class="dim">What each use puts in the slot appears here.</p>
        <button @click=${() => (this.selection = { kind: "slot", name: type })}>
          Edit the slot
        </button>`;
    }
    if (kind === "each") {
      return html`${head}
        <p class="dim">
          ${
            isNode(item.node) && "$if" in item.node
              ? "Shown only when each use gives the parameter."
              : "Repeated once per item of the list. Read the item with { $item: name.field } in YAML."
          }
        </p>
        ${this.rawNode(path, item.node)}`;
    }
    if (kind === "other") return html`${head}${this.rawNode(path, item.node)}`;
    const node = item.node as Node;
    const body =
      kind === "tangram"
        ? this.instanceOptions(path, node)
        : html`${path.length === 0 ? this.rootType(type) : nothing}
          ${this.tabbed(path, node, type, list === "cards")}`;
    return html`${head}${body}
    ${
      kind === "component" && path.length > 0
        ? html`<details>
            <summary>Reuse</summary>
            <button
              @click=${() =>
                (this.naming = {
                  what: "part",
                  path,
                  type,
                  id: d.unique(`${this.tangram}_${type}`, namesIn(this.snapshot.tangrams)),
                })}
            >
              Make it a tangram of its own
            </button>
          </details>`
        : nothing
    }
    ${this.fold("YAML of this part", html`<summary>YAML of this part</summary>`, () =>
      this.rawNode(path, node),
    )}`;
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
    return html`<div class="tabs" role="tablist" aria-label="Options">
        ${tabs.map(
          (one) =>
            html`<button role="tab" aria-selected=${one === tab} @click=${() => (this.tab = one)}>
              ${TAB_LABELS[one]}
            </button>`,
        )}
      </div>
      ${
        this.onlyHere
          ? html`<p class="note">
              Options changed here apply only while the card is ${rangeText(range)}, as a condition
              under Conditions. Parts added, moved or removed apply at every width.
            </p>`
          : nothing
      }
      ${shown.map((group, index) => this.group(path, node, group, index === 0))}`;
  }

  /** Its entity, or its area: its own, or the sample of the parameter that gives it. */
  private entityOf(node: Node, key: "entity" | "area" = "entity"): string | undefined {
    const value = this.sample(d.paramOf(node[key])) ?? node[key];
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

  private rootType(type: string) {
    return html`<label>
      Component
      <select
        @change=${(event: Event) => {
          const next = (event.target as HTMLSelectElement).value;
          const entity = d.getAt(this.draft?.render, ["entity"]);
          const render = d.starter(next, this.anEntity(next));
          if (entity !== undefined && "entity" in render) render.entity = entity;
          this.edit({
            ...this.draft,
            level: d.levelOf(render, this.snapshot.tangrams),
            render,
          });
        }}
      >
        ${Object.keys(COMPONENT_LEVEL).map(
          (other) =>
            html`<option value=${other} ?selected=${other === type}>${labelFor(other)}</option>`,
        )}
      </select>
    </label>`;
  }

  private group(path: Path, node: Node, group: OptionGroup | typeof PLACE, open: boolean) {
    const block = group.title === PLACE.title ? "grid_options" : (group as OptionGroup).block;
    const holder = block ? node[block] : node;
    const bound = block ? d.paramOf(holder) : undefined;
    // The link for the whole block is the first line inside: a control in a summary would be
    // a control inside a control.
    const summary = html`<summary>${group.title}</summary>`;
    const whole =
      block && BLOCKS.includes(block) && !(group as OptionGroup).more
        ? html`<div class="bar whole">
            <span class="grow dim"
              >All of ${block === "style" ? "its style" : group.title.toLowerCase()}</span
            >
            ${this.link([...path, block], { type: block }, bound)}
          </div>`
        : nothing;
    if (bound !== undefined) {
      return html`<details open>
        ${summary} ${whole}
        <div class="option">${this.bound(bound, group.title)}</div>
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
    link: (at, kind, param) => this.link(at, kind, param),
    bound: (param, option) => this.bound(param, option),
    resolve: (value) => this.resolve(value),
  };
  private resolve(value: unknown): unknown {
    const name = d.paramOf(value);
    if (name !== undefined) return this.sample(name);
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
      return html`<h3>While conditions hold</h3>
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
    const param = d.paramOf(node.visibility);
    return html`<div class="bar">
        <h3 class="grow">Shown only while</h3>
        ${this.link(at, { type: "conditions" }, param)}
      </div>
      ${
        param === undefined
          ? html`<tgs-conditions-editor
              .hass=${this.hass}
              .value=${node.visibility}
              .entity=${this.entityOf(node)}
              .links=${this.links}
              .path=${at}
              @value-changed=${set}
            ></tgs-conditions-editor>`
          : this.bound(param, labelFor(name))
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
    const bound = d.paramOf(raw);
    const kind =
      isPseudo(field, block) || block === "grid_options" ? undefined : paramFor(field, raw);
    // What a field cannot show is edited as YAML.
    const special =
      asYaml(field, raw) || d.hasReference(raw) || (block === "grid_options" && raw === "full");
    const shown: Field = special ? { ...field, selector: { object: {} } } : field;
    const key = at.join(".");
    const plain: Field = { ...field, selector: { object: {} } };
    const set = (value: unknown) =>
      this.setOption(path, withField(node, plain, value, block), block ?? field.name, key);
    if (!block && field.name === "features" && bound === undefined) {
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
        ${kind ? this.link(at, kind, bound) : nothing}
      </div>`;
    }
    if (!block && isMaker(field.name) && bound === undefined) {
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
    return html`<div class="option">
      ${
        bound === undefined
          ? this.form(shown, special ? raw : fieldValue(node, field, block), (value) =>
              this.setOption(path, withField(node, shown, value, block), block ?? field.name, key),
            )
          : this.bound(bound, label(field))
      }
      ${
        bound === undefined && !isPseudo(field, block) && block !== "grid_options"
          ? mapSwitch(field, raw, set)
          : nothing
      }
      ${kind || bound !== undefined ? this.link(at, kind ?? { type: "string" }, bound) : nothing}
    </div>`;
  }

  /** One option of a part changed: at every width, or only at the one shown. */
  private setOption(path: Path, next: Node, name: string, key: string): void {
    if (!this.onlyHere) return this.setNode(path, next, key);
    const base = d.getAt(this.draft?.render, path);
    if (!isNode(base)) return;
    this.setNode(path, setAtWidth(base, rangeOf(this.width), name, next[name]), key);
  }

  private bound(name: string, option: string) {
    return html`<div class="bound">
      <ha-icon icon="mdi:link-variant"></ha-icon>
      <span class="grow"
        >${option}: set by
        <a
          href="#"
          @click=${(event: Event) => {
            event.preventDefault();
            this.selection = { kind: "param", name };
          }}
          >${name}</a
        ></span
      >
    </div>`;
  }

  /** Chooses between a value of its own and a parameter, new or declared. */
  private link(at: Path, kind: Node, bound: string | undefined) {
    const option = labelFor(String(at.at(-1)));
    const suitable = Object.entries(this.params)
      .filter(([name, param]) => name === bound || (isNode(param) && alike(kind, param)))
      .map(([name]) => name);
    return html`<span class="link ${bound === undefined ? "" : "on"}" title="Parameter">
      <ha-icon icon=${bound === undefined ? "mdi:link-variant-plus" : "mdi:link-variant"}></ha-icon>
      <select
        aria-label="Parameter for ${option}"
        @click=${(event: Event) => event.stopPropagation()}
        @change=${(event: Event) => {
          const select = event.target as HTMLSelectElement;
          const { value } = select;
          select.value = bound === undefined ? "own" : `=${bound}`;
          this.choose(at, kind, value);
        }}
      >
        <option value="own" ?selected=${bound === undefined}>The same in every use</option>
        ${
          bound === undefined
            ? html`<option value="new">Let each use set it (new parameter)</option>`
            : nothing
        }
        ${suitable.map(
          (name) =>
            html`<option value="=${name}" ?selected=${name === bound}>Set by ${name}</option>`,
        )}
      </select>
    </span>`;
  }

  private choose(at: Path, kind: Node, value: string): void {
    const draft = this.draft!;
    if (value === "own") {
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
    const id = idOf(String(node.tangram), tangrams) ?? String(node.tangram);
    const parsed = definitionSchema.safeParse(tangrams[id]?.definition);
    const given = isNode(node.params) ? node.params : {};
    const declared = parsed.success ? (parsed.data.params ?? {}) : {};
    const shown = withDefaults(declared, given);
    const fields = parsed.success ? paramsForm(parsed.data) : [];
    return html`<p class="dim">
        A use of <a href="/tangram-studio/${id}" target="_blank">${id}</a>. Changing that tangram
        changes this too.
      </p>
      ${parsed.success ? nothing : html`<div class="note error">There is an error in ${id}.</div>`}
      ${fields.map((field) => {
        const param = declared[field.name]!;
        const at = [...path, "params", field.name];
        const bound = d.paramOf(given[field.name]);
        const special = d.hasReference(given[field.name]) || asYaml(field, given[field.name]);
        const kind = kindOf(param);
        return html`<div class="option">
          ${
            bound === undefined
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
              : this.bound(bound, label(field))
          }
          ${this.link(at, kind, bound)}
        </div>`;
      })}
      ${this.group(path, node, { title: "Conditions", fields: [VISIBILITY] }, false)}
      ${lookGroups(this.themeChoices).map((group) => this.group(path, node, group, false))}`;
  }

  private paramInspector(name: string) {
    const param = this.params[name];
    if (!isNode(param)) return html`<div class="note error">Edit this in the YAML.</div>`;
    const set = (next: Node) => this.edit(d.setParam(this.draft!, name, next), `param:${name}`);
    const fields = fieldsOfParam(param);
    const uses = d.usesOfParam(this.draft!, name);
    const data: Node = {
      ...param,
      ...(param.domain !== undefined && { domain: [param.domain].flat() }),
    };
    return html`<div class="bar">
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
              YAML.
            </p>`
      }`;
  }

  /** What each item of a list parameter is: one value, or a few fields. */
  private listItems(param: Node, set: (next: Node) => void) {
    const of = isNode(param.of) ? param.of : { type: "entity" };
    const single = typeof of.type === "string";
    const types = PARAM_TYPES.map((value) => ({ value, label: labelFor(value) }));
    const typeSelect = (value: unknown, label: string, change: (type: string) => void) =>
      html`<select
        aria-label=${label}
        .value=${String(value)}
        @change=${(event: Event) => change((event.target as HTMLSelectElement).value)}
      >
        ${types.map(
          (t) =>
            html`<option value=${t.value} ?selected=${t.value === String(value)}>
              ${t.label}
            </option>`,
        )}
      </select>`;
    const setOf = (next: Node) => set({ ...param, of: next });
    const fields = single ? [] : Object.entries(of);
    return html`<h3>Each item</h3>
      <div class="bar">
        <select
          aria-label="Each item is"
          .value=${single ? "one" : "fields"}
          @change=${(event: Event) => {
            const one = (event.target as HTMLSelectElement).value === "one";
            setOf(one ? { type: "entity" } : { name: { type: "string" } });
          }}
        >
          <option value="one">One value</option>
          <option value="fields">A few fields</option>
        </select>
        ${single ? typeSelect(of.type, "Type of each item", (type) => setOf({ type })) : nothing}
      </div>
      ${fields.map(
        ([name, field]) =>
          html`<div class="bar">
            <input
              aria-label="Field name"
              .value=${name}
              @change=${(event: Event) => {
                const to = d.slug((event.target as HTMLInputElement).value);
                if (!to || to === name || Object.hasOwn(of, to)) return;
                setOf(Object.fromEntries(fields.map(([k, v]) => [k === name ? to : k, v])));
              }}
            />
            ${typeSelect(isNode(field) ? field.type : "", `Type of ${name}`, (type) =>
              setOf({ ...of, [name]: { type } }),
            )}
            <label class="check">
              <input
                type="checkbox"
                .checked=${isNode(field) && field.required === true}
                @change=${(event: Event) => {
                  const required = (event.target as HTMLInputElement).checked;
                  const next = { ...(isNode(field) ? field : {}) } as Node;
                  if (required) next.required = true;
                  else delete next.required;
                  setOf({ ...of, [name]: next });
                }}
              />Required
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
          : html`<button
              class="wide"
              @click=${() => setOf({ ...of, [d.unique("field", Object.keys(of))]: { type: "string" } })}
            >
              <ha-icon icon="mdi:plus"></ha-icon>Add a field
            </button>`
      }
      ${this.form(
        { name: "of", title: "Each item, in full (YAML)", selector: { object: {} } },
        of,
        (value) => isNode(value) && setOf(value),
      )}
      <p class="dim">
        Repeat a part once per item with { $each: name, render: ... } in YAML, and read the item
        with { $item: name.field }.
      </p>`;
  }

  private slotInspector(name: string) {
    const slot = this.slots[name];
    if (!isNode(slot)) return html`<div class="note error">Edit this in the YAML.</div>`;
    const fields: Field[] = [
      { name: "accepts", selector: select(SLOT_TYPES, true) },
      { name: "max", selector: { number: { min: 1, mode: "box" } } },
      { name: "required", selector: { boolean: {} } },
      { name: "description", selector: { text: {} } },
    ];
    return html`<div class="bar">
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
    return html`<label>
      Name
      <input
        .value=${name}
        @change=${(event: Event) => {
          const input = event.target as HTMLInputElement;
          const to = d.slug(input.value);
          if (!to || to === name || taken.includes(to)) input.value = name;
          else rename(to);
        }}
      />
    </label>`;
  }

  private aboutInspector() {
    const { draft, roots } = this;
    const instances = roots ? instancesOf(this.tangram, roots, this.snapshot.tangrams) : undefined;
    const olds = namesOf(this.tangram, this.snapshot.tangrams).slice(1);
    return html`<h2>About</h2>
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
        { name: "level", selector: select(["primitive", "card", "section"]) },
        draft?.level,
        (value) => this.edit({ ...draft, level: value }),
      )}
      <p class="dim">A tangram holds others of its own level or below.</p>
      <h3>Used in</h3>
      ${
        instances === undefined
          ? html`<p class="dim">Reading the dashboards…</p>`
          : instances.length
            ? html`<ul class="uses">
                ${instances.map((place) => this.use(place))}
              </ul>`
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
      <h3>To use it</h3>
      <p class="dim">
        Add a Tangram card to a dashboard and choose ${this.tangram}, or add it to another tangram
        here.
      </p>`;
  }

  /** One place it is used: what that place sets itself, and a way to see it so. */
  private use(place: Instance) {
    const own = Object.entries(place.params);
    const literal = Object.fromEntries(
      own.filter(([, value]) => !JSON.stringify(value).includes('"$param"')),
    );
    const slots = Object.keys(place.slots);
    return html`<li>
      <a href=${place.url} target="_blank">${place.where}</a>${place.as ? `, as ${place.as}` : ""}
      ${
        own.length || slots.length
          ? html`<dl class="given">
              ${own.map(
                ([name, value]) =>
                  html`<dt>${name}</dt>
                    <dd>${short(value)}</dd>`,
              )}
              ${slots.map(
                (name) =>
                  html`<dt>${name}</dt>
                    <dd class="dim">slot, ${(place.slots[name] as unknown[]).length} filled</dd>`,
              )}
            </dl>`
          : html`<p class="dim">Everything from the tangram.</p>`
      }
      ${
        Object.keys(literal).length
          ? html`<button
              @click=${() => {
                this.showVariant(undefined);
                this.samples = literal;
              }}
            >
              Preview it like this
            </button>`
          : nothing
      }
    </li>`;
  }

  private yamlInspector() {
    if (this.inFile && this.base?.writable) {
      const shown = this.textError === undefined ? this.fileText : this.text;
      return html`<h2>${this.base.file}</h2>
        ${
          this.textError === undefined
            ? nothing
            : html`<div class="note error" role="alert">${this.textError}</div>`
        }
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
    return html`<h2>YAML</h2>
      <p class="dim">The same format as a file in the tangram folder.</p>
      ${this.form({ name: "yaml", title: " ", selector: { object: {} } }, this.draft, (value) => {
        // The id is how dashboards find it.
        if (isNode(value)) this.edit({ ...value, tangram: this.tangram }, "yaml");
      })}`;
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

  private async save(): Promise<void> {
    const { draft } = this;
    if (!draft || this.busy) return;
    const parsed = definitionSchema.safeParse(draft);
    if (!parsed.success) {
      this.message = { error: true, text: issues(parsed.error).join("; ") };
      return;
    }
    this.busy = true;
    try {
      const { tangrams, instance } = this.shown;
      const roots = rootsOf(await loadDashboards(this.hass));
      this.roots = roots;
      const entities = Object.keys(this.hass.states);
      const places: (Usage & { error?: string })[] = breaks(
        roots,
        this.snapshot.tangrams,
        tangrams,
        entities,
      );
      const result = resolveInstance(instance, tangrams);
      if (!result.ok && !places.length) {
        places.push({
          where: "The preview",
          url: location.pathname,
          error: result.errors.join("; "),
        });
      }
      if (places.length) {
        this.asking = { what: "save", places };
        return;
      }
    } finally {
      this.busy = false;
    }
    await this.store();
  }

  private async store(): Promise<void> {
    const draft = this.draft!;
    this.asking = undefined;
    const text = this.inFile ? this.fileText : undefined;
    if (this.inFile && text === undefined) {
      this.message = {
        error: true,
        text: "These changes cannot be put into the text of the file without losing its layout. Make them in its YAML, or duplicate it.",
      };
      return;
    }
    // Nothing is written to a file that was not shown first.
    if (text !== undefined && this.review !== text) {
      this.review = text;
      return;
    }
    this.busy = true;
    try {
      const { revision: from } = this.base!;
      const revision =
        text === undefined
          ? await saveTangram(this.hass, draft, from)
          : await saveFile(this.hass, this.tangram, text, from ?? "", draft);
      this.base = { ...this.base!, definition: draft, revision };
      this.review = undefined;
      if (text !== undefined) this.text = this.goodText = this.baseText = text;
      sessionStorage.removeItem(draftKey(this.tangram));
      this.message = { text: "Saved. Every use of it has changed." };
    } catch (error) {
      this.review = undefined;
      this.message = { error: true, text: messageOf(error) };
    } finally {
      this.busy = false;
    }
  }

  private async named(): Promise<void> {
    const { naming, draft } = this;
    if (!naming || !draft || this.busy) return;
    const { id } = naming;
    this.busy = true;
    try {
      if (naming.what === "copy") {
        await saveTangram(this.hass, { ...draft, tangram: id });
        // The changes are in the copy now.
        sessionStorage.removeItem(draftKey(this.tangram));
        this.naming = undefined;
        this.draft = this.base?.definition as Draft;
        navigate(`/tangram-studio/${id}`);
        return;
      }
      const parts = d.extract(draft, naming.path, id, naming.type, this.snapshot.tangrams);
      if (!parts) {
        this.message = { error: true, text: "A part with a slot in it cannot be taken out." };
        return;
      }
      await saveTangram(this.hass, parts.definition);
      this.naming = undefined;
      this.edit(parts.draft);
      this.message = { text: `${id} is a tangram now. Save to use it here.` };
    } catch (error) {
      this.message = { error: true, text: messageOf(error) };
    } finally {
      this.busy = false;
    }
  }

  private async askDelete(): Promise<void> {
    const roots = rootsOf(await loadDashboards(this.hass));
    this.asking = { what: "delete", places: usagesOf(this.tangram, roots, this.snapshot.tangrams) };
  }

  private async delete(): Promise<void> {
    this.busy = true;
    try {
      await deleteTangram(this.hass, this.tangram, this.base?.revision ?? "");
      sessionStorage.removeItem(draftKey(this.tangram));
      this.draft = undefined;
      navigate("/tangram-studio");
    } catch (error) {
      this.message = { error: true, text: messageOf(error) };
    } finally {
      this.busy = false;
    }
  }
}
customElements.define("tgs-editor-page", EditorPage);

const same = (a: RegistryEntry, b: RegistryEntry): boolean =>
  a.revision === b.revision &&
  (a.revision !== undefined || JSON.stringify(a.definition) === JSON.stringify(b.definition));

const MARK = { same: "  ", added: "+ ", removed: "- " };

const VISIBILITY: Field = { name: "visibility", selector: { object: {} } };

/** The parameter that can be passed on to this one. */
const kindOf = (param: Param): Node =>
  Object.fromEntries(
    Object.entries(param).filter(([key]) => key !== "default" && key !== "required"),
  );

const stringOf = (value: unknown): string => (typeof value === "string" ? value : "");

const select = (options: readonly string[], multiple = false): Record<string, unknown> => ({
  select: {
    mode: "dropdown",
    ...(multiple ? { multiple } : {}),
    options: options.map((value) => ({ value, label: labelFor(value) })),
  },
});

/** Whether a declared parameter can set an option that wants this kind. */
function alike(kind: Node, param: Node): boolean {
  if (kind.type === param.type) {
    return (
      kind.type !== "enum" ||
      (Array.isArray(param.options) &&
        Array.isArray(kind.options) &&
        param.options.every((option) => (kind.options as unknown[]).includes(option)))
    );
  }
  return kind.type === "string" && param.type === "template";
}

function findNode(tree: TreeNode, path: Path): TreeNode | undefined {
  if (JSON.stringify(tree.path) === JSON.stringify(path)) return tree;
  for (const group of tree.groups) {
    for (const item of group.items) {
      const found = findNode(item, path);
      if (found) return found;
    }
  }
  return undefined;
}

function fieldsOfParam(param: Node): Field[] {
  const type = String(param.type);
  const number = { number: { mode: "box", step: "any" } };
  const fields: Field[] = [
    { name: "type", selector: select(PARAM_TYPES) },
    { name: "description", selector: { text: {} } },
    { name: "required", selector: { boolean: {} } },
  ];
  if (type === "number")
    fields.push({ name: "min", selector: number }, { name: "max", selector: number });
  if (type === "entity") {
    fields.push({
      name: "domain",
      title: "Only these domains",
      selector: { text: { multiple: true } },
    });
  }
  if (type === "enum") {
    fields.push({ name: "options", selector: { text: { multiple: true } } });
  }
  if (type === "list") {
    const count = { number: { min: 0, mode: "box", step: 1 } };
    fields.push(
      { name: "min", title: "At least", selector: count },
      { name: "max", title: "At most", selector: count },
      { name: "default", selector: { object: {} } },
    );
    return fields;
  }
  const parsed = paramSchema.safeParse(param);
  if (!parsed.success) return fields;
  const valid: Param = parsed.data;
  if (isBlock(valid)) {
    const names = BLOCK_FORM[valid.type]()
      .flatMap((f) => (f.schema ? f.schema : [f]))
      .map((f) => f.name);
    fields.push(
      {
        name: "options",
        title: "Only these options",
        selector: {
          select: {
            multiple: true,
            mode: "list",
            options: names.map((value) => ({ value, label: labelFor(value) })),
          },
        },
      },
      { name: "default", selector: { object: {} } },
    );
  } else {
    fields.push({
      name: "default",
      selector: paramSelector(valid),
      ...(valid.type === "conditions" && { conditions: true }),
    });
  }
  return fields;
}

/** A section of one column span, as the cards of a section tangram are laid out. */
const SECTION = { type: "grid" };
