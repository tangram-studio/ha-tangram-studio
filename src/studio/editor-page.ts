import { define } from "../define";
import { layoutStyles } from "../editor/rows";
import { html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import { styleMap } from "lit/directives/style-map.js";
import { landing, startDrag, transfer, type DragList, type DropDetail } from "../editor/drag";
import { standIn } from "../editor/place-model";
import type { Place } from "../schema/components";
import "../editor/conditions-editor";
import "../editor/features-editor";
import { provideStates } from "../ha/adapters/states-context";
import "../editor/list-param-editor";
import "../editor/params-editor";
import { withDefaults } from "../editor/defaults";
import { drawBox } from "../editor/options-panel";
import { optionRow } from "../editor/rows";
import { switchName } from "../editor/spoken";
import { labelFor } from "../editor/forms";
import type { Hass } from "../ha/types";
import { isLive } from "../schema/found";
import { repeatWords } from "../editor/filter-model";
import { isNode, type Node } from "../schema/check";
import { same as sameValue } from "../schema/same";
import type { PartPiece } from "./piece-options";
import { COMPONENT_LEVEL, issues } from "../schema/components";
import { ICONS, capital, kindName, kindsInWords, nounOf, severalOf } from "../editor/parts-model";
import { acceptedTypes, definitionSchema, impliedType, type Param } from "../schema/tangram";
import {
  idOf,
  resolveInstance,
  sourcesIn,
  type RegistryEntry,
  type Sources,
  type Tangrams,
} from "../tangram/resolve";
import { levelOf, wrongLevel } from "../tangram/level";
import {
  baseOf,
  changesOf,
  isOriginal,
  isStandard,
  plainName,
  putBack,
  rebased,
  wholeOf,
  withChanged,
  without,
  withoutOwn,
  written,
  type Change as Difference,
} from "../tangram/extend";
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
import { LEVEL_NAME, useLabel } from "./browse";
import * as d from "./draft";
import type { Draft, Group, Path, TreeNode } from "./draft";
import {
  PRESET_LABELS,
  after,
  entitiesIn,
  mockedHome,
  mocksOf,
  shownPreset,
  statesOf,
  type MockAction,
  type Mocks,
} from "./mock";
import { LiveController, setLive } from "./live";
import { Builder, asDragged, type Dragged } from "./builder";
import { draftPathOf, findNode, findParent } from "./builder-model";
import {
  cardsIn,
  isSide,
  listToAddTo,
  mainLists,
  markedFor,
  partOf,
  sideLists,
  startsFolded,
} from "./parts";
import { dropFresh, freshOf, keepFresh, openFresh } from "./fresh";
import { keepSeen, seenOf } from "./seen";
import { beginning } from "./trip";
import { likely } from "../ha/likely";
import {
  besideOf,
  grown,
  holdersOf,
  inList,
  leadsTo,
  passedOn,
  replaced,
  separate,
  typeOf,
  wrapIn,
  type Grow,
} from "./grow";
import "./part-picker";
import type { Asking, PartPicker } from "./part-picker";
import { canSave, inFile, inOrder, isChanged, isFresh, textOf, withWork, type Work } from "./work";
import { takeAsked } from "./pending";
import { editLibrary, heldIn, nameToUse, yoursIn } from "./library";
import "./export-dialog";
import "./use-dialog";
import "./preview";
import { stateWords } from "./states-panel";
import { ruleText, drawnBy, rulesOf } from "./rules";
import { WIDTHS } from "./widths";
import { baseVariables, lookVariables, modesOf, pageVariables, themesOf } from "./themes";
import {
  docsLink,
  pressable,
  iconButton,
  linkStyles,
  menuButton,
  type MenuItem,
  moreMenu,
  note,
  radios,
  tick,
  toggle,
  ui,
} from "./ui";
import { headerStyles } from "./header-styles";
import { themeBoxStyles } from "./theme-box";
import { editorStyles } from "./editor-page-styles";
import { usesStyles } from "./uses";
import { EditorInspector } from "./editor-inspector";
import {
  type Change,
  type Selection,
  MAX_UNDO,
  CARD,
  WIDE,
  MEDIUM,
  OUTSIDE_POPUPS,
  behindKey,
  draftKey,
  eachText,
  same,
  hasOwnUndo,
  stringOf,
} from "./editor-helpers";

import {
  DARK_DEFAULTS,
  globalThemes,
  globalThemeShown,
  isAddOn,
  themeIds,
  themeLabel,
  THEME_VARIABLES,
  variablesOf,
  splitTheme,
} from "../tangram/themes";
import { oldNames } from "../tangram/history";
import { typed } from "./typed";
import {
  breaks,
  choicesIn,
  firstUse,
  namesIn,
  rootsOf,
  usagesOf,
  viewThemeOf,
  type Usage,
} from "./usage";
import { diffStyles, diffView } from "./diff";
import { parseText, patchText } from "./yaml-text";
import { SHOW_TABS, tabsOnPath } from "../components/tabs-model";

/** What goes around parts and says how often they are drawn; `add` and `putIn` take these. */
const AROUND: MenuItem[] = [
  {
    value: "filter:",
    label: "Repeat by a filter",
    icon: "mdi:filter-outline",
  },
  { value: "areas:", label: "Repeat for each area", icon: "mdi:sofa-outline" },
  { value: "floors:", label: "Repeat for each floor", icon: "mdi:floor-plan" },
  { value: "each:", label: "Repeat over a list", icon: ICONS.each! },
];
/** What a part is put in, where "a" and its noun do not say it. */
const IN_A: Record<string, string | undefined> = { tabs: "tabs", badges: "a row of badges" };

/** What stands around a card among all the variants, and what the options need beside two columns. */
const ROUND = 34;
const OPTIONS = 660;

/** What the page shows: the tangram being built, or one of its views across the page. */
type View = "build" | "about" | "yaml";

/** Whether nothing on the page has the focus, through shadow roots. */
const focusLost = (): boolean => {
  let at: Element | null = document.activeElement;
  while (at?.shadowRoot) {
    if (!at.shadowRoot.activeElement) return true;
    at = at.shadowRoot.activeElement;
  }
  return !at || at === document.body;
};

/** What the preview is drawn with: with another one, the pieces of a part can be others. */
const DRAWN_WITH = new Set([
  ...["draft", "selection", "variant", "look", "samples", "mocks", "copies", "testing", "pane"],
  ...["sideBySide", "width", "snapshot", "layout"],
]);

/** Edits one tangram: its outline, its options and inputs, and a live preview. */
class EditorPage extends EditorInspector {
  private readonly studio = new LiveController(this);
  private builder: Builder | undefined;
  /** How wide the page is. */
  private across = 0;
  private readonly sized = new ResizeObserver(([entry]) => {
    const width = entry?.contentRect.width ?? 0;
    this.across = width;
    if (this.sideBySide) this.requestUpdate();
    const layout = width >= WIDE ? "wide" : width >= MEDIUM ? "medium" : "narrow";
    if (layout !== this.layout) this.layout = layout;
  });
  protected baseText: string | undefined;
  /** The last text that said something. */
  protected goodText: string | undefined;
  /** Unsaved changes to what somebody has saved since. */
  private behind: Node | undefined;
  private patched: { text: string; draft: Draft; result: string | undefined } | undefined;
  /** For after the page has moved to another tangram. */
  private nextMessage: string | undefined;

  private past: Draft[] = [];
  private future: Draft[] = [];
  private lastEdit = { key: "", time: 0 };

  static override styles = [
    ui,
    linkStyles,
    headerStyles,
    ...themeBoxStyles,
    usesStyles,
    layoutStyles,
    diffStyles,
    editorStyles,
  ];

  /** Parts dragged in the structure land here, as one change. */
  readonly dragRoot = true;

  constructor() {
    super();
    this.addEventListener("tgs-drop", (event) => {
      const { from, to } = (event as CustomEvent<DropDetail>).detail;
      const list = event.composedPath()[0] as Element | undefined;
      if (list?.closest?.(".variants")) {
        event.stopPropagation();
        this.moveVariant(Number(from[1]), Number(to[1]));
        return;
      }
      // Lists in the options panel belong to the editors there.
      if (!list?.closest?.(".parts")) return;
      event.stopPropagation();
      this.carry(from, to);
    });
    this.selection = { kind: "node", path: [] };
    this.tab = "general";
    this.samples = {};
    this.width = 370;
    this.ruled = undefined;
    this.busy = false;
    this.unfolded = [];
    this.listed = undefined;
    this.boxes = {};
    this.pieces = [];
    this.mocks = {};
    this.copies = {};
    this.look = {};
    this.played = [];
    this.testing = false;
    this.finding = "";
    this.layout = "wide";
    this.pane = "card";
    this.trail = [];
    this.askLeave = false;
  }

  /** Whether what the previews look like can be chosen, over the card. */
  private looking = false;
  private showLooks(on: boolean): void {
    this.looking = on;
    this.requestUpdate();
    if (!on) this.renderRoot.querySelector<HTMLElement>(".look-button")?.focus();
  }

  /** Whether the list of variants is open. */
  private over = false;
  private openPopover(): void {
    this.over = !this.over;
    this.requestUpdate();
    if (this.over)
      void this.updateComplete.then(() =>
        this.renderRoot.querySelector<HTMLElement>('.list .item[aria-current="true"]')?.focus(),
      );
  }
  /** Closed by a choice or a key, the focus goes back to its button. */
  private closePopover(): void {
    const button = this.renderRoot.querySelector<HTMLElement>(
      ".look:has(> .popover) > :first-child",
    );
    this.over = false;
    this.requestUpdate();
    button?.focus();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("pointerdown", this.outside, true);
    window.addEventListener("beforeunload", this.leaving);
    window.addEventListener("keydown", this.keyed);
    window.addEventListener("resize", this.placeLook);
    window.addEventListener("scroll", this.placeLook, true);
    this.sized.observe(this);
    // The pickers of the inputs read the made-up states too.
    this.sampled = provideStates(this, () => this.formHass.states);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("pointerdown", this.outside, true);
    setLive(false);
    this.sized.disconnect();
    this.lookingFor.forEach(clearTimeout);
    this.builder?.dispose();
    this.builder = undefined;
    this.sampled?.dispose();
    this.sampled = undefined;
    window.removeEventListener("beforeunload", this.leaving);
    window.removeEventListener("keydown", this.keyed);
    window.removeEventListener("resize", this.placeLook);
    window.removeEventListener("scroll", this.placeLook, true);
  }

  /** Shows the open popover under its button, inside the window. */
  private readonly placeLook = (): void => {
    const popover = this.renderRoot.querySelector<HTMLElement>(".look > .popover");
    if (!popover) return;
    if (!popover.matches(":popover-open")) popover.showPopover();
    const button = popover.parentElement!.getBoundingClientRect();
    const { offsetWidth: width } = popover;
    const start = getComputedStyle(this).direction === "rtl" ? button.right - width : button.left;
    const top = button.bottom + 4;
    popover.style.left = `${Math.max(8, Math.min(start, window.innerWidth - width - 8))}px`;
    popover.style.top = `${top}px`;
    popover.style.maxHeight = `${window.innerHeight - top - 8}px`;
  };

  /** A press outside the open popover closes it. */
  private readonly outside = (event: PointerEvent): void => {
    const look = this.renderRoot.querySelector(".look > .popover")?.parentElement;
    if (!look || event.composedPath().includes(look)) return;
    this.over = false;
    this.requestUpdate();
  };

  private readonly leaving = (event: BeforeUnloadEvent): void => {
    if ((this.fresh ? this.touched : this.dirty) || this.others.length) event.preventDefault();
  };
  private readonly keyed = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && this.over) {
      this.closePopover();
      return;
    }
    const key = event.key.toLowerCase();
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    if (key === "s") {
      event.preventDefault();
      if (this.savable && !this.textError) void this.save();
      return;
    }
    const redo = key === "y" || (key === "z" && event.shiftKey);
    // A field undoes its own typing, and a dialog is not the draft.
    if ((!redo && key !== "z") || hasOwnUndo(event.composedPath())) return;
    event.preventDefault();
    if (redo) this.redo();
    else this.undo();
  };

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // Not what a use further out gives it, nor what a variant does.
    if (
      (changed.has("samples") || changed.has("mocks")) &&
      !["tangram", "variant"].some((key) => changed.has(key)) &&
      this.entry &&
      !this.fresh &&
      !this.trail.length &&
      this.variant === undefined
    )
      keepSeen(this.tangram, this);
    this.placeLook();
    // Another part's options start at their top, with nothing explained.
    if (changed.has("selection") && !sameValue(changed.get("selection"), this.selection)) {
      const options = this.renderRoot.querySelector("aside");
      if (options && !this.samePart) options.scrollTop = 0;
      this.samePart = false;
      for (const row of options?.querySelectorAll("[helped]") ?? []) row.removeAttribute("helped");
    }
    // A part selected in a tab shows that tab in the preview.
    if (changed.has("selection") && this.selection.kind === "node") {
      const names = tabsOnPath(this.draft?.render, this.selection.path);
      if (names.length) window.dispatchEvent(new CustomEvent(SHOW_TABS, { detail: names }));
    }
    // What was pressed to come here is gone, and with it the focus: it goes on where the work is.
    if (!this.landed && this.draft) {
      this.landed = true;
      if (this.layout !== "narrow" && focusLost())
        this.renderRoot.querySelector<HTMLElement>("aside h2")?.focus();
    }
    // What stands in the way of the focus is gone with some changes: a row, a button, a menu.
    else if (["draft", "selection", "busy", "testing"].some((key) => changed.has(key)))
      this.refocus();
    if (this.draft && changed.has("draft") && !this.selectedAfter.has(this.draft))
      this.selectedAfter.set(this.draft, this.selection);
    const frame = this.renderRoot.querySelector<HTMLElement>(".frame.building");
    if (frame && !this.builder) this.builder = new Builder(this.builderHost);
    this.builder?.attach(frame ?? undefined);
    // Other states come all the time, and change no name of a piece.
    if ([...changed.keys()].some((key) => DRAWN_WITH.has(String(key)))) this.lookAgain();
    const { states } = this.formHass;
    if (states !== this.sampledOf) this.sampled?.update();
    this.sampledOf = states;
  }
  private sampled: { update(): void; dispose(): void } | undefined;
  private sampledOf: Hass["states"] | undefined;

  private lookingFor: ReturnType<typeof setTimeout>[] = [];
  /** By keyboard one goes on from the options, where what had the focus went with the change. */
  private refocus(): void {
    this.lookingFor.forEach(clearTimeout);
    if (this.layout === "narrow") return;
    // At once, and again after a menu or a dialog has closed.
    this.lookingFor = [100, 500].map((wait) =>
      setTimeout(() => {
        if (focusLost())
          this.renderRoot.querySelector<HTMLElement>("aside h2")?.focus({ preventScroll: true });
      }, wait),
    );
  }

  private reading = 0;
  /** Which pieces the part selected has, and what shapes the one chosen, once all is drawn. */
  private lookAgain(): void {
    cancelAnimationFrame(this.reading);
    this.reading = requestAnimationFrame(() => {
      this.reading = requestAnimationFrame(() => {
        const { builder, selection } = this;
        if (!builder || selection.kind !== "node" || !this.isConnected) return;
        const pieces = builder.partPieces();
        if (!sameValue(pieces, this.pieces)) this.pieces = pieces;
        const { path, piece } = selection;
        const names = piece && builder.shaping();
        if (!names) return;
        const before = this.shaping;
        const of = JSON.stringify([path, piece]);
        // A line stays while its piece is selected, though a change made it do nothing.
        const all = [...new Set([...(before?.of === of ? before.names : []), ...names])];
        if (before?.of !== of || !sameValue(all, before.names)) this.shaping = { of, names: all };
      });
    });
  }

  // --- the visual builder (S11) ----------------------------------------------------------------

  private sourcesMemo?: { on: Node; of: Tangrams; found: Sources };
  private treeMemo?: { on: unknown[]; tree: TreeNode };
  /** The draft's parts. */
  private get tree(): TreeNode {
    const on = [this.draft?.render, this.tangrams];
    if (!this.treeMemo?.on.every((value, i) => value === on[i]))
      this.treeMemo = { on, tree: d.outline(this.draft?.render, this.tangrams) };
    return this.treeMemo.tree;
  }
  private readonly builderHost = {
    tree: () => this.tree,
    render: () => this.draft?.render,
    sources: () => {
      const { shown } = this;
      if (this.sourcesMemo?.on !== shown.instance || this.sourcesMemo.of !== shown.tangrams)
        this.sourcesMemo = {
          on: shown.instance,
          of: shown.tangrams,
          found: sourcesIn(shown.instance, shown.tangrams),
        };
      return this.sourcesMemo.found;
    },
    title: (node: TreeNode) => this.titleOf(node),
    selected: () => (this.selection.kind === "node" ? this.selection.path : undefined),
    // On a phone the card stays, to go on building; its options are a tab away.
    piece: () => (this.selection.kind === "node" ? this.selection.piece : undefined),
    select: (path: Path, piece?: PartPiece) =>
      (this.selection = { kind: "node", path, ...(piece && { piece }) }),
    takes: (group: Group, dragged: Dragged) => this.takes(group, dragged),
    put: (dragged: Dragged, list: Path, index: number) => this.place(dragged, list, index),
    stand: (dragged: Dragged, place: Place, list?: Path) => {
      if (!list) return this.stand(dragged.from, place);
      const { list: own, index } = d.placeIn(dragged.from);
      const from = [...own, index];
      const items = d.getAt(this.draft?.render, list);
      const goal = landing(from, list, Array.isArray(items) ? items.length : 0);
      this.carry(from, goal, place);
    },
    resize: (path: Path, columns: number) => this.resize(path, columns),
    editable: () => this.editable,
    adds: (path: Path) => {
      const item = findNode(this.tree, path);
      return item !== undefined && this.besides(item).length > 0;
    },
    add: (path: Path, after: boolean) => {
      const item = findNode(this.tree, path);
      if (item) this.askBeside(item, after);
    },
  };

  /** Whether a list of the draft takes this part, as its Add menu would. */
  private takes(group: Group, dragged: Dragged): boolean {
    if (dragged.holds) return dragged.holds.every((one) => this.takes(group, one));
    if (dragged.tangram !== undefined) {
      return this.goesIn(dragged.tangram) && d.fits(dragged.tangram, group.accepts, this.tangrams);
    }
    return this.kindsFor(group).includes(dragged.type);
  }

  protected override listsFor(node: TreeNode): { label: string; go: () => void }[] {
    const from = inList(this.draft?.render, node.path);
    const whole = findNode(this.tree, from) ?? node;
    const own = JSON.stringify(d.placeIn(from).list);
    const found: { label: string; go: () => void }[] = [];
    const dragged = asDragged(whole, this.titleOf(node));
    if (dragged.stays) return found;
    const visit = (holder: TreeNode): void => {
      // Not into itself.
      if (JSON.stringify(holder.path) === JSON.stringify(from)) return;
      for (const group of holder.groups) {
        if (JSON.stringify(group.key) === own || !this.takes(group, dragged)) continue;
        found.push({
          label: `${this.titleOf(holder)} › ${group.label}`,
          go: () => this.place(dragged, group.key, group.items.length),
        });
      }
      d.childrenOf(holder).forEach(visit);
    };
    visit(this.tree);
    return found;
  }

  /** The types of component a list of the draft takes. */
  private kindsFor(group: Group): string[] {
    // The parts of a repeat are what the list around it takes.
    const key = d.listOf([...group.key, 0]);
    const holder = d.getAt(this.draft?.render, key.slice(0, -1));
    // A pop-up, a group or a tab holds cards, but not a pop-up or a nav bar.
    const inPopup =
      (isNode(holder) && (holder.type === "popup" || holder.type === "group")) ||
      d.listOf(key.slice(0, -1)).at(-1) === "tabs";
    // What an attribute lists makes rows, and nothing else.
    const around = group.key.lastIndexOf("render");
    const ofRows =
      around > 0 &&
      d.liveKind(d.getAt(this.draft?.render, group.key.slice(0, around))) === "attribute";
    return acceptedTypes(group.accepts).filter(
      (type) => !(inPopup && OUTSIDE_POPUPS.includes(type)) && (!ofRows || type === "row"),
    );
  }

  private place(dragged: Dragged, list: Path, index: number): void {
    const { list: own, index: at } = d.placeIn(dragged.from);
    const from = [...own, at];
    this.carry(from, landing(from, list, index));
  }

  /**
   * Moves the part at `from`, in its list, to `to`, where it is once it has been taken out; on a
   * canvas it stands in a `place`.
   */
  private carry(part: Path, goal: Path, place?: Place): void {
    const { draft } = this;
    if (!draft) return;
    let [from, to] = [part, goal];
    const whole = d.withCondition(draft.render, part);
    if (whole.length < part.length) {
      const { list, index } = d.placeIn(whole);
      from = [...list, index];
      to = landing(from, goal.slice(0, -1), Number(goal.at(-1)));
    }
    if (this.strays(from, to.slice(0, -1))) return;
    const render = transfer(draft.render, from, to);
    this.edit({ ...draft, render: (place && standIn(render, to, place)) ?? render });
    this.selection = { kind: "node", path: to };
  }

  /** Puts a part where it was let go on the canvas or the picture it is on. */
  private stand(part: Path, place: Place): void {
    const { draft } = this;
    if (!draft) return;
    const render = standIn(draft.render, part, place);
    if (render) this.edit({ ...draft, render });
    else
      this.message = {
        text: "Where this part stands is set by an input or a template; change it in its options.",
        error: true,
      };
  }

  /** Whether a part cannot go to a list, as it uses the item of a repeat that is not around it. */
  private strays(from: Path, list: Path): boolean {
    const own = from.slice(0, -1);
    const one = !Array.isArray(d.getAt(this.draft!.render, own));
    const does = d.leavesLoop(this.draft!, one ? own : from, list, this.tangrams);
    if (does)
      this.message = {
        text: "This part uses the item of the repeat it is in, so it stays there. Move the whole repeat, or give its options values of their own first.",
        error: true,
      };
    return does;
  }

  /** A card's width in its section's twelve columns, from the handle on its edge. */
  private resize(path: Path, columns: number): void {
    const { draft } = this;
    if (!draft) return;
    const node = d.getAt(draft.render, path);
    // Each card a repeat or a condition makes has the width of the one in it.
    const card = d.isAround(node) ? [...path, "render"] : path;
    const options = d.getAt(draft.render, [...card, "grid_options"]);
    if (d.hasReference(options)) {
      this.message = {
        text: "This card's width is set by an input; change it there.",
        error: true,
      };
      return;
    }
    this.edit({
      ...draft,
      render: d.setAt(draft.render, [...card, "grid_options", "columns"], columns),
    });
  }

  // --- the draft -------------------------------------------------------------------------------

  protected override willUpdate(changed: PropertyValues): void {
    // Going live, the demo's copies go: the preview shows the real states again.
    if (this.studio.live && Object.keys(this.copies).length) this.copies = {};
    const entry = this.entry;
    if (changed.has("tangram")) this.arrive(changed.get("tangram") as string | undefined);
    else if (!this.draft && entry) this.start(entry);
    // What it extends has changed and it has not: what we changed goes over the new one.
    else if (this.dirty && entry && changed.get("snapshot")) this.rebase(entry, changed);
    // Changed elsewhere, with nothing of ours to lose.
    else if (entry && this.base && !same(entry, this.base) && !this.busy && !this.dirty) {
      this.start(entry);
    }
    this.openVariant();
    // Choosing a part or an input goes on building.
    if (changed.has("selection") && !changed.has("testing")) this.testing = false;
    // A part is selected, never what finds the one item it is drawn for.
    if (this.selection.kind === "node") {
      const { path } = this.selection;
      const item = findNode(this.tree, path);
      if (item?.inner) this.selection = { kind: "node", path: partOf(item).item.path };
      // Out of a repeat, a part is where the repeat was.
      else if (!item && path.at(-1) === "render")
        this.selection = { kind: "node", path: path.slice(0, -1) };
    }
  }

  /** Takes over what it extends as it is now, or the draft would undo that change when saved. */
  private rebase(entry: RegistryEntry, changed: PropertyValues): void {
    const { base } = this;
    const before = (changed.get("snapshot") as { tangrams: Tangrams }).tangrams;
    if (!base || entry.revision !== base.revision || same(entry, base) || this.busy) return;
    const now = this.snapshot.tangrams;
    const over = (draft: Draft): Draft => rebased(draft, before, now) as Draft;
    this.base = entry;
    if (this.draft) this.draft = over(this.draft);
    this.past = this.past.map(over);
    this.future = this.future.map(over);
  }

  /** What the tangram's first use gives it, if it is used. */
  private get first(): ReturnType<typeof firstUse> {
    const on = [this.tangram, this.roots, this.tangrams];
    if (!this.firstMemo?.on.every((value, i) => value === on[i]))
      this.firstMemo = { on, use: firstUse(this.tangram, this.roots, this.tangrams) };
    return this.firstMemo.use;
  }
  private firstMemo?: { on: unknown[]; use: ReturnType<typeof firstUse> };

  /** The tangram whose first view is settled: a use's values, a variant or the samples. */
  private opened: unknown;
  /**
   * A tangram that is used nowhere, or only with something it needs left out or not in this house,
   * opens on its first variant, rather than on values the Studio picks from the house; only before
   * anything is changed, and once the uses are known.
   */
  private openVariant(): void {
    if (!this.draft || !this.roots || this.opened === this.base) return;
    this.opened = this.base;
    const variant = Object.keys(this.variants)[0];
    const untouched =
      this.variant === undefined &&
      !Object.keys(this.samples).length &&
      !Object.keys(this.mocks).length;
    const use = this.first;
    const parsed = definitionSchema.safeParse(this.draft);
    const enough = use && !(parsed.success && d.unusable(parsed.data, use, this.hass.states));
    if (variant !== undefined && untouched && !enough) this.showVariant(variant);
  }

  private start(entry: RegistryEntry | undefined): void {
    const fresh = entry ? undefined : freshOf(this.tangram);
    this.base = fresh ? { file: "Not saved yet", origin: "studio", definition: undefined } : entry;
    this.draft = fresh?.definition ?? (isNode(entry?.definition) ? entry.definition : undefined);
    this.past = [];
    this.future = [];
    const seen = fresh ?? (entry && seenOf(this.tangram));
    this.samples = seen?.samples ?? {};
    this.mocks = seen?.mocks ?? {};
    this.copies = {};
    this.variant = undefined;
    this.played = [];
    this.together(false);
    this.selection = { kind: "node", path: fresh?.at ?? [] };
    const said = this.nextMessage ?? fresh?.message;
    this.message = said === undefined ? undefined : { text: said };
    // Not known yet: it starts again when it is.
    if (entry) this.nextMessage = undefined;
    this.closeDialogs();
    this.text = this.goodText = this.baseText = this.textError = undefined;
    try {
      const kept = JSON.parse(sessionStorage.getItem(draftKey(this.tangram)) ?? "null") as {
        revision?: string;
        draft: Draft;
        text?: string;
      } | null;
      if (kept && entry && entry.revision === kept.revision && this.draft) {
        this.past = [this.draft];
        this.draft = wholeOf(kept.draft, this.tangrams).definition as Draft;
        this.text = this.goodText = kept.text;
        this.message = { text: "Your unsaved changes are still here." };
      } else if (kept && entry && isNode(kept.draft)) {
        // It was saved by someone else meanwhile, and the page loaded again.
        sessionStorage.setItem(
          behindKey(this.tangram),
          JSON.stringify(wholeOf(kept.draft, this.tangrams).definition),
        );
        sessionStorage.removeItem(draftKey(this.tangram));
      }
    } catch {
      // Storage that cannot be read holds no draft.
    }
    this.behind = this.behindNow();
    // One that says another level than what it draws draws nothing until that goes.
    if (this.draft && wrongLevel(this.draft, this.tangrams) && this.editable) {
      this.message = {
        text: `It says it is a ${String(this.draft.level)}, but what it draws is a ${levelOf(this.draft, this.tangrams)}. That line is taken out: save it to put it right.`,
      };
      this.past = [...this.past, this.draft];
      this.draft = without(this.draft, "level");
    }
    if (this.inFile && this.base?.writable) void this.loadText();
    if (entry && this.draft) {
      const part = beginning(this.tangram);
      if (part && d.getAt(this.draft.render, part) !== undefined)
        this.selection = { kind: "node", path: part };
      const asked = takeAsked(this.tangram);
      if (asked === "copy") this.duplicate();
      else if (asked === "rename") this.renaming = { id: this.tangram, update: false };
      else if (asked === "delete") void this.askDelete();
      else if (asked === "keep") {
        this.standAlone();
        void this.save();
      }
    }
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
    const { tangrams } = this;
    return Object.hasOwn(tangrams, this.tangram) ? tangrams[this.tangram] : undefined;
  }
  protected override get inFile(): boolean {
    return inFile(this);
  }
  protected override get editable(): boolean {
    return canSave(this);
  }

  /** What the draft extends, whole; undefined where it extends nothing. */
  private get parent(): Node | undefined {
    return baseOf(this.draft?.extends, this.tangrams);
  }
  private get changes(): Difference[] {
    const { draft, parent } = this;
    return draft && parent ? changesOf(draft, parent) : [];
  }
  /** Everything as in what it extends, as one step to undo. */
  private backToParent(): void {
    const { draft, parent } = this;
    if (draft && parent) this.edit({ ...parent, tangram: draft.tangram, extends: draft.extends });
  }
  private get dirty(): boolean {
    return (
      this.draft !== undefined &&
      (JSON.stringify(this.draft) !== JSON.stringify(this.base?.definition) ||
        this.textError !== undefined ||
        (this.baseText !== undefined && this.fileText !== this.baseText))
    );
  }

  /** The other open tangrams with changes to save: those gone through to get here, or used there. */
  private get others(): string[] {
    const from = this.trail[0]?.tangram ?? this.tangram;
    return [...this.open].flatMap(([id, work]) =>
      isChanged(work) &&
      canSave(work) &&
      (this.trail.some(({ tangram }) => tangram === id) || leadsTo(from, id, this.everything))
        ? [id]
        : [],
    );
  }
  /** Every tangram as it is open, those that are not saved yet too. */
  private get everything(): Tangrams {
    const out: Tangrams = { ...this.tangrams };
    for (const [id, { base, draft }] of this.open)
      if (base && !base.definition) out[id] = { ...base, definition: draft };
    if (this.draft) out[this.tangram] = { ...(this.base ?? { file: "" }), definition: this.draft };
    return out;
  }
  private get savable(): boolean {
    return (this.editable && this.dirty) || this.others.length > 0;
  }

  /** Every edit goes through here. Edits of one thing in quick succession are one step to undo. */
  protected override edit(draft: Draft, key = ""): void {
    if (!this.draft || JSON.stringify(draft) === JSON.stringify(this.draft)) return;
    const now = Date.now();
    if (!key || key !== this.lastEdit.key || now - this.lastEdit.time > 1000) {
      this.past = [...this.past, this.draft].slice(-MAX_UNDO);
    }
    this.lastEdit = { key, time: now };
    this.selectedBefore.set(this.draft, this.selection);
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
    if (this.fresh) {
      const touched = this.touched || this.past.length > 0;
      // Those of a variant come from it again.
      const samples = this.variant === undefined ? this.samples : {};
      const mocks = this.variant === undefined ? this.mocks : {};
      const { from } = this;
      const kept = { definition: draft, samples, mocks, touched, ...(from && { from }) };
      keepFresh(this.tangram, kept);
      return;
    }
    try {
      if (this.dirty) {
        // Only what differs from what it extends, which may be another by the time it is read.
        const own = written(draft, this.snapshot.tangrams);
        const kept = { revision: this.base?.revision, draft: own, text: this.goodText };
        sessionStorage.setItem(draftKey(this.tangram), JSON.stringify(kept));
      } else sessionStorage.removeItem(draftKey(this.tangram));
    } catch {
      // Not being able to keep the draft does not stop the editing.
    }
  }
  /** What was selected when a draft was changed into the next, and once it had been made. */
  private readonly selectedBefore = new WeakMap<Draft, Selection>();
  private readonly selectedAfter = new WeakMap<Draft, Selection>();

  /** What a new tangram was made around, which undoing its first step goes back to. */
  private get from(): string | undefined {
    return this.fresh ? freshOf(this.tangram)?.from : undefined;
  }
  private get undoable(): boolean {
    return this.past.length > 0 || this.from !== undefined;
  }
  private undo(): void {
    const { from } = this;
    if (this.past.length) this.step(this.past, this.future);
    else if (from !== undefined) {
      dropFresh(this.tangram);
      this.draft = undefined;
      navigate(`/tangram-studio/${from}`);
    }
  }
  private redo(): void {
    this.step(this.future, this.past);
  }
  private step(from: Draft[], to: Draft[]): void {
    const next = from.at(-1);
    if (!next || !this.draft) return;
    const selected = (from === this.past ? this.selectedBefore : this.selectedAfter).get(next);
    to.push(this.draft);
    from.pop();
    this.lastEdit = { key: "", time: 0 };
    this.dropBrokenText();
    this.put(next);
    if (selected && !this.testing && this.viewOf() === "build") this.selection = selected;
  }

  private discard(): void {
    this.text = this.goodText = this.baseText;
    this.textError = undefined;
    this.edit(this.base?.definition as Draft);
    this.put(this.draft!);
  }

  /** The text of the file saying what the draft says, if it can be made to. */
  protected override get fileText(): string | undefined {
    const { text, draft } = this;
    if (text === undefined || !draft) return undefined;
    if (this.patched?.text !== text || this.patched.draft !== draft) {
      const said = parseText(text);
      const { tangrams } = this.snapshot;
      const own = written(draft, tangrams, "value" in said ? said.value : undefined);
      this.patched = { text, draft, result: patchText(text, own) };
    }
    return this.patched.result;
  }

  protected override typed(text: string): void {
    this.text = text;
    const parsed = parseText(text);
    if ("error" in parsed) this.textError = parsed.error;
    else if (parsed.value.tangram !== this.tangram) {
      this.textError = `The id stays ${this.tangram}; use Rename to change it.`;
    } else {
      const { definition, problem } = wholeOf(parsed.value, this.tangrams);
      if (problem) {
        this.textError = `${problem[0]!.toUpperCase()}${problem.slice(1)}.`;
        return;
      }
      this.textError = undefined;
      this.goodText = text;
      const before = this.draft;
      this.edit(definition, "text");
      // Only a comment changed.
      if (this.draft === before && before) this.put(before);
    }
  }

  protected override setNode(path: Path, node: unknown, key: string): void {
    this.edit({ ...this.draft, render: d.setAt(this.draft?.render, path, node) }, key);
  }

  protected override get params(): Node {
    return isNode(this.draft?.params) ? this.draft.params : {};
  }
  protected override get held(): readonly string[] {
    const from = this.draft?.extends;
    const id = typeof from === "string" ? idOf(from, this.tangrams) : undefined;
    if (id === undefined) return [];
    const { params, slots } = oldNames(id, this.tangrams);
    return [...Object.keys(params), ...Object.keys(slots)];
  }
  protected override standAlone(): void {
    const { draft } = this;
    if (!draft) return;
    this.edit(without(draft, "extends"));
    this.message = {
      text: `${this.tangram} is whole now, and needs nothing of the library's. Save to keep it so.`,
    };
  }
  protected override get slots(): Node {
    return isNode(this.draft?.slots) ? this.draft.slots : {};
  }

  // --- preview ---------------------------------------------------------------------------------

  private ids?: string[];
  /** The house's entities, the likeliest to show something first; in one order while the page is open. */
  private get entityIds(): string[] {
    const { states } = this.hass;
    if (this.ids?.length !== Object.keys(states).length) this.ids = likely(states);
    return this.ids!;
  }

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
    const tangrams = withChanged(this.tangrams, this.tangram, entry);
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
  private get toUse(): Node {
    return this.instanceWith(this.samples, {}, undefined, true);
  }
  private instanceWith(samples: Node, mocks: Mocks, slots: unknown, uses: boolean): Node {
    const parsed = definitionSchema.safeParse(this.draft);
    const use = uses ? this.first : undefined;
    const given = {
      ...this.usable(use?.params ?? {}),
      ...this.usable(samples),
    };
    const made = Object.keys(mocks).filter((id) => !mocks[id]!.missing);
    const instance = d.sampleInstance(
      parsed.success ? parsed.data : {},
      this.tangram,
      given,
      [...this.entityIds, ...made],
      this.variant === undefined ? use?.slots : undefined,
    );
    if (isNode(slots)) instance.slots = { ...(instance.slots as Node), ...slots };
    return instance;
  }
  /**
   * The values the inputs now hold. One left empty is kept as empty, so that the first use's
   * value does not come back in its place.
   */
  private tryWith(values: Node): void {
    if (this.sideBySide) {
      // In every variant, in place of what it gives itself.
      const now = this.shown.instance.params as Node;
      const names = Object.keys(this.params).filter((name) => !sameValue(values[name], now[name]));
      const tried = Object.fromEntries(names.map((name) => [name, values[name]]));
      this.tried = { ...this.tried, ...tried };
    }
    const empty = Object.keys(this.params).map((name) => [name, undefined]);
    this.samples = { ...Object.fromEntries(empty), ...values };
  }
  /**
   * While a tangram is new, its entity input takes the kind of whichever entity it is shown with: it
   * starts with a light, and becomes one for switches by picking a switch.
   */
  private anyKind(declared: Record<string, Param>, name: string): Record<string, Param> {
    const param = declared[name];
    if (!this.fresh || param?.type !== "entity") return declared;
    const any = { ...param };
    delete any.domain;
    return { ...declared, [name]: any };
  }
  private followKind(name: string, value: unknown): void {
    const param = this.params[name];
    if (!this.fresh || !isNode(param) || param.type !== "entity" || typeof value !== "string")
      return;
    const domain = value.split(".")[0]!;
    if (param.domain === undefined || [param.domain].flat().includes(domain)) return;
    this.edit(d.setParam(this.draft!, name, { ...param, domain }));
  }
  /** Without values of parameters that have gone meanwhile. */
  private usable(values: Node): Node {
    return Object.fromEntries(
      Object.entries(values).filter(([name]) => Object.hasOwn(this.params, name)),
    );
  }
  protected override get shownParams(): Node {
    return (this.shown.instance.params ?? {}) as Node;
  }
  /** What a parameter is worth in the preview: what it is given there, else its default. */
  protected override sample(name: string | undefined): unknown {
    if (name === undefined) return undefined;
    const param = this.params[name];
    const given = (this.shown.instance.params as Node)[name];
    return given ?? (isNode(param) ? param.default : undefined);
  }

  // --- rendering -------------------------------------------------------------------------------

  override render() {
    const { draft } = this;
    if (!draft) {
      return html`<div class="bar tools">${this.lead}</div>
        <div class="missing">
          ${note(
            "warning",
            this.entry
              ? this.entry.problem
                ? `${this.entry.file}: ${this.entry.problem}`
                : `${this.entry.file} does not hold a tangram that can be shown.`
              : `There is no tangram called ${this.tangram}.`,
          )}
        </div>`;
    }
    const { tree } = this;
    const view = this.viewOf();
    const together = this.sideBySide && Object.keys(this.variants).length > 0;
    const both = this.layout !== "narrow";
    const card = html`<div class="stage">${this.stage(tree, together)}</div>`;
    const options = html`<aside aria-label="Options">
      <div class="options">${this.inspector(tree)}</div>
    </aside>`;
    return html`${this.tools()} ${this.messages()} ${this.askDialog()} ${this.nameDialog()}
      ${this.reviewDialog()} ${this.renameDialog()} ${this.saveDialog()} ${this.leaveDialog()}
      <tgs-part-picker
        .hass=${this.hass}
        .tangrams=${this.tangrams}
        .roots=${this.roots}
      ></tgs-part-picker>
      ${
        view !== "build"
          ? html`<div class="view">
              <div class="bar back">
                <ha-button size="s" appearance="plain" @click=${() => this.showView("build")}>
                  <ha-icon slot="start" icon="mdi:arrow-left"></ha-icon>Back to the card
                </ha-button>
              </div>
              ${this.inspector(tree)}
            </div>`
          : html`<div
                class=${both ? "panes both" : "panes"}
                style=${styleMap({ "--card": `${this.columnWidth(together)}px` })}
              >
                ${both || this.pane === "card" ? card : nothing}
                ${
                  !both && this.pane === "options"
                    ? html`<div class="in-sight" inert>
                        ${this.single(this.shown.tangrams, this.shown.instance)}
                      </div>`
                    : nothing
                }
                ${both || this.pane === "options" ? options : nothing}
              </div>
              ${this.layout === "narrow" ? this.switcher() : nothing}`
      }`;
  }

  /** The page's view: building the tangram, or its About and uses or YAML across the page. */
  private viewOf(): View {
    const { kind } = this.selection;
    return kind === "about" || kind === "yaml" ? kind : "build";
  }

  /** The part selected before a view was opened, selected again when building resumes. */
  private building: Selection = { kind: "node", path: [] };

  protected override showView(view: View): void {
    if (view === this.viewOf()) return;
    if (this.viewOf() === "build") this.building = this.selection;
    this.selection = view === "build" ? this.building : { kind: view };
  }

  /** On a phone, a part picked in the list of parts shows its options. */
  private readonly picked = (event: Event): void => {
    if (this.layout !== "narrow") return;
    const item = event
      .composedPath()
      .some((element) => element instanceof HTMLElement && element.matches("button.item"));
    if (item) this.pane = "options";
  };

  /** On a phone, one of the two at a time. */
  private switcher() {
    const panes = [
      { value: "card" as const, label: "Card", icon: "mdi:card-outline" },
      { value: "options" as const, label: "Options", icon: "mdi:tune-variant" },
    ];
    return html`<div class="switch" role="group" aria-label="Panes">
      ${panes.map(
        ({ value, label, icon }) =>
          html`<button
            aria-pressed=${value === this.pane ? "true" : "false"}
            @click=${() => (this.pane = value)}
          >
            <ha-icon icon=${icon}></ha-icon><span>${label}</span>
          </button>`,
      )}
    </div>`;
  }

  private tools() {
    const { editable, dirty, busy } = this;
    const { toUse, fresh } = this;
    const used = resolveInstance(toUse, this.shown.tangrams);
    const wide = this.layout === "wide";
    const level = levelOf(this.draft, this.tangrams);
    const use = useLabel(level);
    const phone = this.layout === "narrow";
    const shipped = this.base?.origin === "shipped";
    const plain = plainName(this.tangram);
    // One of the library's is used by its plain name, so that it can be made yours.
    const name = shipped ? nameToUse(this.tangram, this.tangrams) : this.tangram;
    const readOnly = shipped
      ? isOriginal(this.tangram, this.tangrams)
        ? `${this.tangram} is in the library, and stays as it ships. ${plain} is yours to change.`
        : `${this.tangram} ships with Tangram Studio and is updated with it, so it stays as it is. What you edit is saved as one of yours.`
      : `${this.base?.file ?? "Its file"} is a link to a file elsewhere, so the Studio does not change it. Try things out here, and keep them by duplicating it.`;
    const undo = () => this.undo();
    const redo = () => this.redo();
    const leave = () => (fresh ? this.leave() : this.discard());
    return html`<div class="bar tools">
      ${
        phone
          ? nothing
          : html`<button class="skip" @click=${() => this.toOptions()}>Skip to the options</button>`
      }
      ${this.lead}
      <span class="grow dim status" title=${editable ? nothing : readOnly}>
        ${LEVEL_NAME[level]} ·
        ${
          editable
            ? dirty
              ? fresh
                ? "Not saved yet"
                : "Not saved"
              : this.others.length
                ? `${this.others.length > 1 ? "Others are" : `${this.others[0]} is`} not saved`
                : this.base?.origin === "standard"
                  ? "Saving makes it yours"
                  : "Saved"
            : wide
              ? "Read-only"
              : html`<ha-icon icon="mdi:lock-outline" aria-label="Read-only"></ha-icon>`
        }
      </span>
      ${
        phone
          ? nothing
          : html`${iconButton("mdi:undo", "Undo", undo, !this.undoable)}
            ${iconButton("mdi:redo", "Redo", redo, !this.future.length)}`
      }
      ${
        phone
          ? nothing
          : wide
            ? html`<ha-button
                appearance="plain"
                ?disabled=${dirty}
                title=${dirty ? "Save your changes first" : level === "part" ? "Add it to one of your tangrams" : "Add it to one of your dashboards"}
                @click=${() => this.useDialog()}
              >
                <ha-icon slot="start" icon="mdi:view-dashboard-edit-outline"></ha-icon>${use}
              </ha-button>`
            : iconButton(
                "mdi:view-dashboard-edit-outline",
                dirty ? "Save your changes first" : use,
                () => this.useDialog(),
                dirty,
              )
      }
      ${moreMenu(
        [
          // On a phone the row has the name and Save, and all the rest is here.
          ...(phone
            ? [
                { value: "undo", label: "Undo", icon: "mdi:undo", disabled: !this.undoable },
                { value: "redo", label: "Redo", icon: "mdi:redo", disabled: !this.future.length },
                ...(editable
                  ? [
                      {
                        value: "discard",
                        label: "Discard changes",
                        icon: "mdi:close",
                        disabled: !dirty || busy,
                      },
                    ]
                  : []),
                {
                  value: "use",
                  label: use,
                  icon: "mdi:view-dashboard-edit-outline",
                  disabled: dirty,
                },
              ]
            : []),
          {
            value: "view:about",
            label: "About and uses",
            icon: this.viewOf() === "about" ? "mdi:check" : "mdi:information-outline",
          },
          {
            value: "view:yaml",
            label: "YAML",
            icon: this.viewOf() === "yaml" ? "mdi:check" : "mdi:code-braces",
          },
          ...(editable && !fresh
            ? [{ value: "copy", label: "Duplicate", icon: "mdi:content-copy" }]
            : []),
          { value: "export", label: "Export", icon: "mdi:export" },
          ...(editable && this.parent
            ? [
                {
                  value: "back",
                  label: isStandard(this.tangram, this.draft)
                    ? "Back to the library's"
                    : `Back to ${String(this.draft?.extends)}`,
                  icon: "mdi:restore",
                  disabled: busy || !this.changes.length,
                },
              ]
            : []),
          ...(editable && !fresh
            ? [
                {
                  value: "rename",
                  label: "Rename",
                  icon: "mdi:rename-outline",
                  disabled: busy || dirty,
                },
              ]
            : []),
          ...(editable && !fresh && !this.inFile && this.base?.origin !== "standard"
            ? [
                {
                  value: "delete",
                  label: "Delete",
                  icon: "mdi:delete-outline",
                  disabled: busy,
                  danger: true,
                },
              ]
            : []),
        ],
        (value) => {
          if (value === "view:about" || value === "view:yaml")
            this.showView(this.viewOf() === value.slice(5) ? "build" : (value.slice(5) as View));
          else if (value === "undo") undo();
          else if (value === "redo") redo();
          else if (value === "discard") leave();
          else if (value === "use") this.useDialog();
          else if (value === "copy") this.duplicate();
          else if (value === "export")
            (this.renderRoot.querySelector("tgs-export-dialog") as { open(): void } | null)?.open();
          else if (value === "rename") this.renaming = { id: this.tangram, update: false };
          else if (value === "back") this.backToParent();
          else if (value === "delete") void this.askDelete();
        },
      )}
      ${
        editable
          ? html`${
                phone
                  ? nothing
                  : html`<ha-button appearance="plain" ?disabled=${!dirty || busy} @click=${leave}>
                      Discard
                    </ha-button>`
              }
              <ha-button
                title="Ctrl+S"
                ?disabled=${!this.savable || busy || this.textError !== undefined}
                @click=${() => this.save()}
              >
                Save${fresh || this.others.length ? "…" : ""}
              </ha-button>`
          : shipped
            ? this.adding()
            : html`<ha-button @click=${() => this.duplicate()}>Duplicate</ha-button>`
      }
      <tgs-export-dialog
        .hass=${this.hass}
        .tangrams=${this.exportable()}
        .themes=${this.snapshot.themes}
        .tangram=${this.tangram}
      ></tgs-export-dialog>
      <tgs-use-dialog
        .tangram=${name}
        .hass=${this.hass}
        .level=${level}
        .instance=${{ ...toUse, tangram: name }}
        .made=${used.ok ? entitiesIn(used.config).filter((id) => !this.hass.states[id]) : []}
      ></tgs-use-dialog>
    </div>`;
  }

  private landed = false;
  /** By keyboard, past the card and its parts: to the tabs of the selected part's options. */
  private toOptions(): void {
    const options = this.renderRoot.querySelector("aside");
    (
      options?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ??
      options?.querySelector<HTMLElement>("input, button")
    )?.focus();
  }

  private useDialog(): void {
    (this.renderRoot.querySelector("tgs-use-dialog") as { open(): void } | null)?.open();
  }

  /** One of the library's is not changed here: what is edited is yours once it is saved. */
  private adding() {
    return html`<ha-button
      @click=${() => editLibrary(this.tangram, this.tangrams, yoursIn(this.tangrams, this.roots))}
      >Edit</ha-button
    >`;
  }

  private duplicate(): void {
    this.naming = {
      what: "copy",
      path: [],
      type: "",
      id: d.unique(`${plainName(this.tangram)}_copy`, namesIn(this.tangrams)),
      follow: this.base?.origin === "shipped" || isStandard(this.tangram, this.draft),
    };
  }

  /** The tangrams to export from: this one as it is on the page, saved or not. */
  private exportable(): Tangrams {
    const tangrams = this.tangrams;
    const here = tangrams[this.tangram] ?? this.base;
    if (!here || !this.draft) return tangrams;
    return withChanged(tangrams, this.tangram, { ...here, definition: this.draft });
  }

  private messages() {
    const { message, entry } = this;
    const foreign = this.editable && entry?.revision !== this.base?.revision && !this.busy;
    const { behind } = this;
    if (!foreign && !message && !behind) return nothing;
    const drop = () => {
      sessionStorage.removeItem(behindKey(this.tangram));
      this.behind = undefined;
    };
    return html`<div class="messages">
      ${
        behind
          ? note(
              "warning",
              html`This tangram was saved elsewhere after you changed it here. This is how it is
                now; your unsaved changes can be opened as a copy.
                <div class="bar">
                  <ha-button appearance="plain" @click=${drop}>Discard mine</ha-button>
                  <ha-button
                    appearance="plain"
                    @click=${() => {
                      drop();
                      openFresh(namesIn(this.tangrams), {
                        definition: behind,
                        samples: {},
                        touched: true,
                        message: `Your unsaved changes to ${this.tangram}, as a copy.`,
                      });
                    }}
                  >
                    Open as a copy
                  </ha-button>
                </div>`,
            )
          : nothing
      }
      ${
        foreign
          ? note(
              "warning",
              html`${
                entry
                  ? "Someone else saved this tangram while you were editing it."
                  : "This tangram was deleted while you were editing it."
              }
              Saving would overwrite their work, so it is not possible; duplicate yours to keep it.
              ${
                entry
                  ? html`<ha-button
                      slot="action"
                      appearance="plain"
                      @click=${() => {
                        sessionStorage.removeItem(draftKey(this.tangram));
                        this.start(entry);
                      }}
                    >
                      Drop mine and load theirs
                    </ha-button>`
                  : nothing
              }`,
            )
          : nothing
      }
      ${
        message
          ? html`<ha-alert
              alert-type=${message.error ? "error" : "info"}
              role=${message.error ? "alert" : "status"}
              dismissable
              @alert-dismissed-clicked=${() => (this.message = undefined)}
              >${message.text}</ha-alert
            >`
          : nothing
      }
    </div>`;
  }

  /** Home Assistant's dialog, open for as long as `open`; Escape or Cancel calls `cancel`. */
  private dialog(
    open: boolean,
    title: string,
    body: unknown,
    yes: { label: string; run: () => void; danger?: boolean; disabled?: boolean },
    cancel: () => void,
    width: "small" | "medium" | "large" = "medium",
  ) {
    return html`<ha-dialog
      .open=${open}
      .headerTitle=${title}
      width=${width}
      @closed=${(event: Event) => {
        if (event.target === event.currentTarget) cancel();
      }}
    >
      ${body}
      <ha-dialog-footer slot="footer">
        <ha-button slot="secondaryAction" appearance="plain" @click=${cancel}>Cancel</ha-button>
        <ha-button
          slot="primaryAction"
          variant=${yes.danger ? "danger" : "brand"}
          ?disabled=${yes.disabled ?? false}
          @click=${yes.run}
          >${yes.label}</ha-button
        >
      </ha-dialog-footer>
    </ha-dialog>`;
  }

  private askDialog() {
    const { asking } = this;
    const save = asking?.what === "save";
    return this.dialog(
      asking !== undefined,
      save ? "Save anyway?" : `Delete ${this.tangram}?`,
      html`<p>
          ${
            save
              ? "Saving this would break places that work now:"
              : asking?.places.length
                ? asking.standard
                  ? "The library's takes its place here, without your changes:"
                  : "Deleting this tangram leaves an error in these places:"
                : "This tangram is not used anywhere."
          }
        </p>
        <ul>
          ${counted(asking?.places ?? []).map(
            ({ where, url, error, count }) =>
              html`<li>
                <a href=${url} target="_blank">${where}</a
                >${count > 1 ? `, ${count} uses` : ""}${error ? `: ${error}` : ""}
              </li>`,
          )}
        </ul>`,
      {
        label: save ? "Save anyway" : "Delete",
        danger: true,
        disabled: this.busy,
        run: () => void (save ? this.store(this.storing) : this.delete()),
      },
      () => (this.asking = undefined),
    );
  }

  private nameDialog() {
    const { naming } = this;
    return this.dialog(
      naming !== undefined,
      naming?.what === "copy" ? `Duplicate ${this.tangram}` : "Make it a tangram",
      html`<p>
          ${
            naming?.what === "copy"
              ? "Copy what is on this page to a new tangram called:"
              : "Make this part a tangram of its own, used here and wherever you like, called:"
          }
        </p>
        <ha-input
          autofocus
          label="Id"
          .value=${typed(naming?.id ?? "")}
          @input=${(event: Event) => {
            if (naming) naming.id = d.slug((event.target as HTMLInputElement).value);
          }}
          @keydown=${(event: KeyboardEvent) => {
            if (event.key === "Enter") void this.named();
          }}
        ></ha-input>
        ${
          naming?.what === "copy"
            ? tick(
                html`Extend ${this.tangram}: what you do not change in the copy keeps following it.`,
                naming.follow ?? false,
                (follow) => {
                  this.naming = {
                    ...naming,
                    follow,
                  };
                },
              )
            : nothing
        }`,
      { label: "Create", disabled: this.busy, run: () => void this.named() },
      () => (this.naming = undefined),
      "small",
    );
  }

  private reviewDialog() {
    const { review } = this;
    const files = review ?? [];
    const one = files.length === 1 ? files[0]!.file : undefined;
    return this.dialog(
      review !== undefined,
      one === undefined ? `Write ${files.length} files?` : `Write ${one}?`,
      files.map(
        ({ file, before, text }) =>
          html`<p>This is what changes in <strong>${file}</strong>:</p>
            ${diffView(before, text)}`,
      ),
      {
        label: files.length > 1 ? "Write the files" : "Write the file",
        disabled: this.busy,
        run: () => void this.store(this.storing, true),
      },
      () => (this.review = undefined),
      "large",
    );
  }

  /** What to save, and what a new one is called. */
  private saveDialog() {
    const { saving } = this;
    const rows = saving?.rows ?? [];
    // Another than the one on the page is never saved without saying so.
    const several = rows.length > 1 || (rows.length === 1 && rows[0]!.id !== this.tangram);
    const named = rows.find(({ id, on }) => on && this.workOf(id) && isFresh(this.workOf(id)!));
    const id = d.slug(saving?.name ?? "");
    const taken = named !== undefined && Object.hasOwn(this.snapshot.tangrams, id);
    const ready = rows.some(({ on }) => on) && (!named || (id !== "" && !taken)) && !this.busy;
    const run = () => {
      if (!saving || !ready) return;
      this.saving = undefined;
      const ids = rows.filter(({ on }) => on).map((row) => row.id);
      void this.check({ ids, ...(named && { name: id }) });
    };
    const isNew = (row: string) => isFresh(this.workOf(row) ?? { base: undefined });
    return this.dialog(
      saving !== undefined,
      several ? "Save your changes" : "Save as a tangram",
      html`${
        rows.some((row) => isNew(row.id))
          ? html`<ha-input
                autofocus
                label="Name"
                .value=${typed(saving?.name ?? "")}
                ?disabled=${!named}
                @input=${(event: Event) => {
                  if (saving)
                    this.saving = { ...saving, name: (event.target as HTMLInputElement).value };
                }}
                @keydown=${(event: KeyboardEvent) => {
                  if (event.key === "Enter") run();
                }}
              ></ha-input>
              <p class="dim" role="status">
                ${
                  taken
                    ? `There already is a tangram called ${id}.`
                    : id
                      ? `Dashboards refer to it as ${id}.`
                      : "Dashboards refer to it by this name."
                }
              </p>`
          : nothing
      }
      ${
        several
          ? rows.map((row, index) =>
              tick(
                html`${isNew(row.id) ? html`The new tangram` : html`<strong>${row.id}</strong>, everywhere it is used`}`,
                row.on,
                (on) => {
                  this.saving = {
                    ...saving!,
                    rows: rows.map((one, at) => (at === index ? { ...one, on } : one)),
                  };
                },
              ),
            )
          : nothing
      }`,
      { label: "Save", disabled: !ready, run },
      () => (this.saving = undefined),
      "small",
    );
  }

  private renameDialog() {
    const { renaming, roots } = this;
    const { tangrams } = this;
    const uses = renaming && roots ? usagesOf(this.tangram, roots, tangrams) : [];
    // Dashboards are the user's: listed, never changed from here. The alias keeps them working.
    const inTangram = ({ url }: Usage) => url.startsWith("/tangram-studio/");
    const dashboards = uses.filter((use) => !inTangram(use));
    const open = uses.filter((use) => inTangram(use) && !use.fixed);
    const fixed = uses.filter((use) => inTangram(use) && use.fixed);
    const list = (places: Usage[]) =>
      html`<ul>
        ${counted(places).map(
          ({ where, url, count }) =>
            html`<li>
              <a href=${url} target="_blank">${where}</a>${count > 1 ? `, ${count} uses` : ""}
            </li>`,
        )}
      </ul>`;
    return this.dialog(
      renaming !== undefined,
      `Rename ${this.tangram}`,
      html`<ha-input
          autofocus
          label="New name"
          .value=${live(renaming?.id ?? "")}
          @input=${(event: Event) => {
            if (renaming)
              this.renaming = {
                ...renaming,
                id: (event.target as HTMLInputElement).value,
              };
          }}
          @keydown=${(event: KeyboardEvent) => {
            if (event.key === "Enter") void this.rename();
          }}
        ></ha-input>
        <p>
          The old name keeps working for as long as anything uses it, and is then free again.
          ${uses.length ? nothing : "Nothing uses this tangram."}
        </p>
        ${
          open.length && renaming
            ? html`${tick(
                "Change these tangrams to the new name too.",
                renaming.update,
                (update) => {
                  this.renaming = { ...renaming, update };
                },
              )}
              ${list(open)}`
            : nothing
        }
        ${
          dashboards.length
            ? html`<p>
                  These dashboards keep using the old name. Change them to the new one when you
                  like:
                </p>
                ${list(dashboards)}`
            : nothing
        }
        ${
          fixed.length
            ? html`<p>These are kept in YAML that the Studio does not change:</p>
                ${list(fixed)}`
            : nothing
        }`,
      {
        label: "Rename",
        disabled: this.busy || [undefined, "", this.tangram].includes(d.slug(renaming?.id ?? "")),
        run: () => void this.rename(),
      },
      () => (this.renaming = undefined),
    );
  }

  private async rename(): Promise<void> {
    const { renaming, tangram: old } = this;
    if (!renaming || this.busy || this.dirty) return;
    const { update } = renaming;
    const id = d.slug(renaming.id);
    if (!id || id === old) return;
    this.busy = true;
    try {
      // One of the library's that is only used so far is kept from now on.
      const {
        revision = await saveTangram(this.hass, { tangram: old, extends: this.draft!.extends }),
      } = this.base!;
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

  /**
   * The left column: as wide as the card needs, or as two where all variants and the options fit. One
   * more pixel for the line beside it, or a card in the middle starts at half a pixel and is blurred.
   */
  private columnWidth(together: boolean): number {
    const two = 2 * (this.width + ROUND) + 24 + 48 + 1;
    if (together && this.across - two >= OPTIONS) return two;
    return Math.max(CARD, this.width + 84) + 1;
  }

  /**
   * The left column: the card, built on or tested, in a place of its own, and under it its parts and
   * what each use fills in. Each keeps its place, whatever the card is and whatever is done with it.
   */
  private stage(tree: TreeNode, together: boolean) {
    const { tangrams, instance } = this.shown;
    const parsed = definitionSchema.safeParse(this.draft);
    const testing = this.testing && !together;
    return html`<div class="bar stage-tools" role="group" aria-label="How the card is shown">
        ${this.widthMenu()} ${this.lookMenu()}
        <span class="grow"></span>
        ${this.modes()}
        ${pressable(
          "Test",
          "mdi:flask-outline",
          testing,
          () => this.test(!testing),
          testing
            ? "Go on building"
            : "Test: press the card as on a dashboard, and make up the states of its entities",
        )}
      </div>
      ${this.looks()} ${this.variantStrip()}
      <div class=${together ? "canvas all" : "canvas"}>
        ${together ? this.allVariants(tangrams) : this.single(tangrams, instance)}
        ${
          parsed.success
            ? nothing
            : note(
                "error",
                html`<ul>
                  ${issues(parsed.error).map((error) => html`<li>${error}</li>`)}
                </ul>`,
              )
        }
      </div>
      <div class="scroll">${this.partList(tree)} ${this.inputs()} ${this.changed()}</div>`;
  }

  protected override test(on: boolean): void {
    // One preview is tested: every variant at once gives way to the one last shown.
    this.testing = on;
    this.together(false);
    if (on) return;
    // What presses did ends with the test; what was made up stays, and says so.
    setLive(false);
    this.copies = {};
    this.played = [];
  }

  /** Testing, in place of the options: what presses do, and the states to make up. */
  protected override testPanel(): TemplateResult {
    const { tangrams, instance } = this.shown;
    const { live } = this.studio;
    const resolved = resolveInstance(instance, tangrams);
    const last = this.played[0];
    const demo = this.variant !== undefined;
    const said = last
      ? `${last.text}${last.after || !last.entity ? "" : ", which changes nothing here"}`
      : "Nothing pressed yet";
    const made = Object.keys(this.mocks).length;
    const none = !Object.keys(this.copies).length || live || demo;
    return html`<div class="bar head">
        <h2 class="where grow" tabindex="-1">Test</h2>
        <ha-button size="s" appearance="plain" @click=${() => this.test(false)}>Done</ha-button>
      </div>
      <p class="dim">
        Press the card as on a dashboard.
        ${docsLink("studio/preview/#what-a-press-does", "How it works")}
      </p>
      ${drawBox(this.lists, {
        title: "Presses",
        own: 1,
        said: live && !demo ? "Live" : "Only in this preview",
        open: true,
        content: () =>
          html`${optionRow({
              name: "Live",
              about: `Presses really act in Home Assistant${made ? ", except on made-up states" : ""}. Off, they change only the preview's copies of the entities.`,
              classes: live && !demo ? "set" : "",
              control: html`<ha-switch
                .checked=${live && !demo}
                ?disabled=${demo}
                @change=${(event: Event) => setLive((event.target as HTMLInputElement).checked)}
                >${switchName("Live")}</ha-switch
              >`,
            })}
            ${optionRow({
              name: "Last press",
              control: html`<p
                class="played ${last ? "" : "dim"}"
                aria-live="polite"
                title=${this.played.map((action) => `${action.entity ?? ""} ${action.text}`.trim()).join("\n")}
              >
                ${last?.entity ? html`<strong>${last.entity}</strong>` : nothing} ${said}
              </p>`,
            })}
            <ha-button
              class="flush"
              size="s"
              appearance="plain"
              title="Forget what presses changed in this preview"
              ?disabled=${none}
              @click=${() => {
                this.copies = {};
                this.played = [];
              }}
              >Back to the real states</ha-button
            >`,
      })}
      ${drawBox(this.lists, {
        title: "Entity states",
        own: 1,
        said: made ? `${made} made up` : "All real",
        open: true,
        content: () =>
          html`<p class="dim">Only this preview sees what you make up here.</p>
            <tgs-states-panel
              .hass=${this.hass}
              .entities=${resolved.ok ? entitiesIn(resolved.config) : []}
              .mocks=${this.mocks}
              @mocks-changed=${(event: CustomEvent<Mocks>) => (this.mocks = event.detail)}
            ></tgs-states-panel>`,
      })}`;
  }

  // --- look and variants -------------------------------------------------------------------------

  private single(tangrams: Tangrams, instance: Node) {
    const building = !this.testing;
    const parsed = definitionSchema.safeParse(this.draft);
    const missing = parsed.success ? d.lacking(parsed.data, instance) : [];
    if (missing.length) {
      return html`<p class="dim center">
        Nothing in this house fits ${missing.join(", ")}: pick one under Inputs to see it.
      </p>`;
    }
    return html`<div
        class=${building ? "frame building" : "frame"}
        style=${styleMap({ width: `${this.width + 34}px`, ...this.lookStyle() })}
      >
        <tgs-studio-preview
          .hass=${this.hass}
          .tangrams=${building ? this.asRuled(tangrams) : tangrams}
          .instance=${instance}
          .mocks=${this.shownMocks}
          ?builder=${building}
          .explain=${this.explain}
          ?demo=${this.variant !== undefined}
          @mock-action=${(event: CustomEvent<MockAction>) => this.play(event.detail)}
        ></tgs-studio-preview>
      </div>
      ${building && this.variant === undefined ? this.shownAs() : nothing}`;
  }

  /** An error about a part of this tangram: the part's name, which selects it, and what is wrong. */
  private readonly explain = (error: string): unknown => {
    const file = `${this.base?.file ?? ""}: `;
    if (!error.startsWith(file)) return error;
    const [, place, said] = /^([\w$]+(?:\.[\w$]+)*): (.*)$/s.exec(error.slice(file.length)) ?? [];
    if (!place || !said) return error.slice(file.length);
    const steps = place.split(".").map((step) => (/^\d+$/.test(step) ? Number(step) : step));
    // From before the parts were filled in, the way starts at `render`; from after, in what was drawn.
    const written = steps[0] === "render";
    const way = written ? steps.slice(1) : steps;
    let at = written ? way : draftPathOf(this.draft?.render, way);
    while (at.length && !findNode(this.tree, at)) at = at.slice(0, -1);
    const item = findNode(this.tree, at);
    if (!item) return error.slice(file.length);
    // What is left of the way is an option of that part.
    const option = way.slice(at.length).join(".");
    return html`<a
        href="#"
        @click=${(event: Event) => {
          event.preventDefault();
          this.selection = { kind: "node", path: at };
        }}
        >${this.titleOf(item)}</a
      >: ${option ? `${option}: ` : nothing}${said}`;
  };

  /** What is made up in the card while it is built on, with the way back to what is real. */
  private shownAs() {
    const ids = Object.keys(this.mocks).filter((id) => Object.hasOwn(this.hass.states, id));
    if (!ids.length) return nothing;
    const back = () =>
      (this.mocks = Object.fromEntries(
        Object.entries(this.mocks).filter(([id]) => !ids.includes(id)),
      ));
    const said = ids.map((id) => {
      const mock = this.mocks[id]!;
      const real = this.hass.states[id];
      const kind = shownPreset(mock, real);
      const words =
        kind === "custom" && mock.state !== undefined
          ? stateWords(this.hass, id, mock.state)
          : PRESET_LABELS[kind];
      return `${this.worth(id)}: ${words}`;
    });
    return html`<div class="shown-as">
      <span class="dim">Shown as</span>
      <span class="as" title=${said.join("\n")}>${said.join(", ")}</span>
      <ha-button size="s" appearance="plain" @click=${back}>Show the real state</ha-button>
    </div>`;
  }

  private ruledMemo: { on: unknown[]; tangrams: Tangrams } | undefined;
  /** The part whose rule is being changed is drawn as if that held, whatever its width is now. */
  private asRuled(tangrams: Tangrams): Tangrams {
    const { ruled, draft, selection } = this;
    const entry = tangrams[this.tangram];
    if (!ruled || !entry || selection.kind !== "node" || !sameValue(selection.path, ruled.path))
      return tangrams;
    const rule = this.ruleAt(ruled.path);
    if (!rule) return tangrams;
    const on = [tangrams, ruled];
    if (!this.ruledMemo?.on.every((value, i) => value === on[i])) {
      const node = drawnBy(d.getAt(draft?.render, ruled.path) as Node, rule.index);
      const definition = { ...draft, render: d.setAt(draft?.render, ruled.path, node) };
      const next = withChanged(tangrams, this.tangram, { ...entry, definition });
      this.ruledMemo = { on, tangrams: next };
    }
    return this.ruledMemo!.tangrams;
  }

  private variantMemo:
    { on: unknown[]; shown: { name: string; instance: Node; mocks: Mocks }[] } | undefined;
  private allVariants(tangrams: Tangrams) {
    const on = [this.draft, this.snapshot, this.roots, this.hass.states, this.tried];
    if (!this.variantMemo?.on.every((value, i) => value === on[i])) {
      const shown = Object.entries(this.variants).map(([name, variant]) => {
        const mocks = isNode(variant.states) ? mocksOf(variant.states, this.hass.states) : {};
        const samples = { ...(isNode(variant.params) && variant.params), ...this.tried };
        return { name, mocks, instance: this.instanceWith(samples, mocks, variant.slots, false) };
      });
      this.variantMemo = { on, shown };
    }
    return html`<div class="side" style=${styleMap({ "--column": `${this.width + ROUND}px` })}>
      ${this.variantMemo.shown.map(
        ({ name, instance, mocks }) =>
          html`<figure>
            <figcaption>
              <ha-button size="s" appearance="plain" @click=${() => this.pickVariant(name)}>
                ${name}
              </ha-button>
              <span class="dim">${String(this.variants[name]?.description ?? "")}</span>
            </figcaption>
            <div
              class="frame"
              style=${styleMap({ width: `${this.width + ROUND}px`, ...this.lookStyle() })}
            >
              <tgs-studio-preview
                .hass=${this.hass}
                .tangrams=${tangrams}
                .instance=${instance}
                .mocks=${mocks}
                quiet
                demo
                @mock-action=${(event: CustomEvent<MockAction>) => {
                  if (!event.detail.step) this.played = [event.detail, ...this.played].slice(0, 5);
                }}
              ></tgs-studio-preview>
            </div>
          </figure>`,
      )}
    </div>`;
  }

  /** The width the preview is drawn at. */
  private widthMenu() {
    const shown = WIDTHS.find(({ width }) => width === this.width);
    return menuButton(
      "Width",
      shown?.label ?? "Width",
      136,
      [
        ...WIDTHS.map(({ label, width }) => ({
          value: String(width),
          label,
          checked: this.width === width,
        })),
      ],
      (value) => {
        this.width = Number(value) as typeof this.width;
      },
      "mdi:arrow-left-right",
      true,
    );
  }

  /** How the previews look: the tangram theme, and the add-ons on top of it. */
  private lookMenu() {
    return html`<ha-button
      size="s"
      appearance=${this.looking ? "filled" : "plain"}
      variant=${this.looking ? "brand" : "neutral"}
      class="compact look-button"
      aria-label="Theme"
      title="Theme"
      aria-expanded=${this.looking ? "true" : "false"}
      @click=${() => this.showLooks(!this.looking)}
    >
      <ha-icon slot="start" icon="mdi:palette-outline"></ha-icon>
    </ha-button>`;
  }

  /** Over the card and not on it: it stays open while one look after another is tried. */
  private looks() {
    if (!this.looking) return nothing;
    return html`<div
      class="look-panel"
      role="group"
      aria-label="Theme"
      @keydown=${(event: KeyboardEvent) => {
        if (event.key === "Escape" && !event.defaultPrevented) this.showLooks(false);
      }}
    >
      ${this.ownThemes()} ${this.tangramThemes()} ${this.lookAddOns()}
    </div>`;
  }

  /** Light or dark, as on the Studio's other pages. */
  private modes() {
    const { dark, modes } = this.shownLook();
    return html`<div class="modes" role="group" aria-label="Mode">
      ${(["light", "dark"] as const).map(
        (mode) =>
          html`<span title=${modes.includes(mode) ? "" : `This theme has no ${mode} mode`}
            >${toggle(
              mode === "dark" ? "Dark" : "Light",
              dark === (mode === "dark"),
              () => (this.look = { ...this.look, dark: mode === "dark" }),
              undefined,
              !modes.includes(mode),
            )}</span
          >`,
      )}
    </div>`;
  }

  /** Which look the previews show: the one used everywhere unless another is chosen. */
  private tangramThemes() {
    const themes = this.snapshot.themes ?? {};
    const global = globalThemes(this.snapshot);
    const label = (id: string) => themeLabel(themes, id);
    return radios(
      "Tangram theme",
      this.look.tangram ?? "_global",
      [
        { value: "_global", label: `Global: ${label(global.look)}` },
        ...themeIds(themes)
          .filter((id) => !isAddOn(themes[id]))
          .map((id) => ({ value: id, label: label(id) })),
      ],
      (value) => (this.look = { ...this.look, tangram: value === "_global" ? undefined : value }),
    );
  }

  /** Which add-ons go on top: those on everywhere unless others are chosen. */
  private lookAddOns() {
    const themes = this.snapshot.themes ?? {};
    const addOns = themeIds(themes).filter((id) => isAddOn(themes[id]));
    if (!addOns.length) return nothing;
    return html`<tgs-add-ons
      .choices=${this.themeChoices.filter(({ addOn }) => addOn)}
      .on=${this.look.addOns ?? globalThemes(this.snapshot).addOns}
      @add-ons-changed=${(event: CustomEvent<string[]>) =>
        (this.look = { ...this.look, addOns: event.detail })}
    ></tgs-add-ons>`;
  }

  /** The parts with a look of their own, which the one chosen here does not change: a way to each. */
  private ownThemes() {
    const themes = this.snapshot.themes ?? {};
    const addOns = themeIds(themes).filter((id) => isAddOn(themes[id]));
    const own: { item: TreeNode; look: string }[] = [];
    const visit = (item: TreeNode): void => {
      const raw = isNode(item.node) ? this.resolve(item.node.theme, item.path) : undefined;
      const { look } = splitTheme(raw, addOns);
      if (typeof look === "string") own.push({ item, look: themeLabel(themes, look) });
      else d.childrenOf(item).forEach(visit);
    };
    visit(this.tree);
    return own.map(
      ({ item, look }) =>
        html`<button
          class="own-theme"
          title="It keeps this look, whichever is chosen here. Press to change it"
          @click=${() => {
            this.selection = { kind: "node", path: item.path };
            this.tab = "look";
            this.boxes = { ...this.boxes, Theme: "usual" };
          }}
        >
          <ha-icon icon="mdi:palette-swatch-outline"></ha-icon>
          <span>${this.titleOf(item)} has its own theme: <b>${look}</b></span>
          <ha-icon icon="mdi:chevron-right"></ha-icon>
        </button>`,
    );
  }

  /**
   * The Home Assistant theme of the views this tangram is on, when they share one that this Home
   * Assistant has: the previews show it, as the dashboard shows the cards.
   */
  private viewTheme(): string | undefined {
    if (!this.roots) return undefined;
    const theme = viewThemeOf(this.tangram, this.roots, this.tangrams);
    return theme && themesOf(this.hass).themes?.[theme] ? theme : undefined;
  }

  /** The look as shown: a theme with one mode only is always shown in that mode. */
  private shownLook(): { theme: string | undefined; dark: boolean; modes: string[] } {
    const themes = themesOf(this.hass);
    const theme = this.viewTheme();
    const own = theme ? themes.themes?.[theme] : undefined;
    const modes: string[] = own ? modesOf(own) : ["light", "dark"];
    let dark = this.look.dark ?? Boolean(themes.darkMode);
    if (!modes.includes(dark ? "dark" : "light")) dark = modes[0] === "dark";
    return { theme, dark, modes };
  }

  private lookStyle(): Record<string, string> {
    const themes = themesOf(this.hass);
    const { theme, dark } = this.shownLook();
    const vars = lookVariables({ theme, dark }, themes, baseVariables(), pageVariables());
    // A chosen look in place of the global one, and the add-ons over either.
    const chosen = this.look.tangram;
    const global = globalThemes(globalThemeShown() ? this.snapshot : undefined);
    const addOns = this.look.addOns ?? global.addOns;
    const set = (names: string | string[] | undefined) => variablesOf(this.snapshot, names, dark);
    const apart = Object.keys(vars).length > 0;
    if (apart)
      for (const [name, value] of Object.entries(DARK_DEFAULTS))
        vars[name] = dark ? value : "initial";
    if (chosen !== undefined) {
      for (const name of THEME_VARIABLES) vars[`--tangram-${name}`] = "initial";
      Object.assign(vars, set(chosen), set(addOns));
    } else if (apart || this.look.addOns) {
      // The global tangram theme is declared on the page's root, where a value such as
      // `var(--secondary-background-color)` is worked out in the page's mode; declared again
      // here, it follows the theme and mode shown.
      // An add-on switched off here leaves nothing of what it sets there.
      const off = Object.keys(set(global.addOns)).map((name) => [name, "initial"]);
      Object.assign(vars, Object.fromEntries(off), set(global.look), set(addOns));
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

  protected override showVariant(name: string | undefined): void {
    const variant = this.variantOf(name);
    this.variant = name;
    const seen = name === undefined && !this.fresh ? seenOf(this.tangram) : undefined;
    this.samples = isNode(variant?.params) ? variant.params : (seen?.samples ?? {});
    this.mocks = isNode(variant?.states)
      ? mocksOf(variant.states, this.hass.states)
      : (seen?.mocks ?? {});
    this.copies = {};
    this.played = [];
  }

  /**
   * What the preview shows, as a variant: parameters only where they differ from the defaults. With
   * no variant shown, that is the first use's values and states a demo's presses changed, too.
   */
  private asVariant(description: unknown): Node {
    const { instance } = this.shown;
    const fresh = this.variant === undefined;
    const declared = isNode(this.draft?.params) ? (this.draft.params as Record<string, Param>) : {};
    const defaults = withDefaults(declared, {});
    const params = Object.fromEntries(
      Object.entries(this.usable(fresh ? (instance.params as Node) : this.samples)).filter(
        ([name, value]) => JSON.stringify(value) !== JSON.stringify(defaults[name]),
      ),
    );
    const states = statesOf(this.shownMocks, this.hass.states);
    const slots = fresh ? instance.slots : this.variantOf(this.variant)?.slots;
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
    this.showVariant(name);
    this.namingVariant = undefined;
  }

  private dropVariant(name: string): void {
    if (!this.draft) return;
    const variants = { ...this.variants };
    delete variants[name];
    const draft: Draft = { ...this.draft, variants };
    if (Object.keys(variants).length === 0) delete draft.variants;
    if (draft.thumbnail === name) delete draft.thumbnail;
    this.edit(draft);
    this.showVariant(undefined);
  }

  /** What was tried under Inputs while every variant is shown: they all have it. */
  private tried: Node = {};
  private together(on: boolean): void {
    this.tried = {};
    this.sideBySide = on;
  }

  /** The variant is what the tangram's tile shows, or no longer is. */
  private pictureVariant(name: string): void {
    if (!this.draft) return;
    const { thumbnail, ...rest } = this.draft;
    this.edit(thumbnail === name ? rest : { ...rest, thumbnail: name });
  }

  /** Puts a variant at another place in their order, which is also that of all of them at once. */
  private moveVariant(from: number, to: number): void {
    const all = Object.entries(this.variants);
    const at = Math.min(Math.max(to, 0), all.length - 1);
    if (at === from) return;
    all.splice(at, 0, ...all.splice(from, 1));
    this.edit({ ...this.draft, variants: Object.fromEntries(all) });
  }

  /** Shows this variant, or the card with the entities there are. */
  private pickVariant(name: string | undefined): void {
    this.together(false);
    this.showVariant(name);
  }

  /** The one that was shown before all of them were. */
  private lastShown: string | undefined;
  private showAll(): void {
    if (this.sideBySide) {
      this.pickVariant(this.variantOf(this.lastShown) && this.lastShown);
      return;
    }
    this.lastShown = this.variant;
    this.showVariant(undefined);
    this.together(true);
    this.testing = false;
  }

  /** The list of variants: a press shows one, a drag gives it another place. */
  private variantList() {
    const names = Object.keys(this.variants);
    const row = (name: string | undefined, text: string, about: string) =>
      html`<button
        class="item"
        aria-current=${!this.sideBySide && this.variant === name ? "true" : "false"}
        @click=${() => {
          this.pickVariant(name);
          this.closePopover();
        }}
      >
        <span class="name">${text}</span><span class="dim kind" title=${about}>${about}</span>
      </button>`;
    return html`<div
      class="popover list"
      popover="manual"
      role="dialog"
      aria-label="Variants"
      @keydown=${(event: KeyboardEvent) => {
        const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!by) return;
        event.preventDefault();
        const rows = [
          ...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(".item"),
        ];
        rows[rows.indexOf(event.target as HTMLElement) + by]?.focus();
      }}
    >
      <div class="movable">
        <span class="drag none"></span>${row(undefined, "Your home", "With the entities you have")}
      </div>
      <div .dragList=${{ path: ["variants"], kind: "variant" }}>
        ${names.map(
          (name) =>
            html`<div class="movable" data-drag-item data-drag-label=${name}>
              ${
                this.editable && names.length > 1
                  ? html`<span
                      class="drag"
                      aria-hidden="true"
                      title="Drag to move"
                      @pointerdown=${startDrag}
                    >
                      <ha-icon icon="mdi:drag"></ha-icon>
                    </span>`
                  : html`<span class="drag none"></span>`
              }
              ${row(name, name, String(this.variants[name]?.description ?? ""))}
            </div>`,
        )}
      </div>
    </div>`;
  }

  /** Which variant is shown, from a list of them, or all at once; and what can be done with them. */
  private variantStrip() {
    const names = Object.keys(this.variants);
    const { variant, editable, sideBySide } = this;
    if (!names.length && !editable) return nothing;
    const current = this.variantOf(variant);
    const changed =
      current !== undefined &&
      JSON.stringify(this.asVariant(current.description)) !== JSON.stringify(current);
    const naming = this.namingVariant;
    const at = variant === undefined ? -1 : names.indexOf(variant);
    const shown = sideBySide ? `All ${names.length}` : (variant ?? "Your home");
    const open = this.over;
    return html`<div class="variants" role="group" aria-label="Variants">
        ${
          names.length
            ? html`<span class="look">
                  <button
                    class="picker"
                    title=${`Variant: ${shown}`}
                    aria-label=${`Variant: ${shown}`}
                    aria-haspopup="dialog"
                    aria-expanded=${open ? "true" : "false"}
                    @click=${() => this.openPopover()}
                  >
                    <span class="dim">Variant</span><span class="name">${shown}</span>
                    <ha-icon icon="mdi:menu-down"></ha-icon>
                  </button>
                  ${open ? this.variantList() : nothing}
                </span>
                ${toggle(`Show all ${names.length}`, sideBySide, () => this.showAll())}`
            : html`<span class="dim grow"
                >Variants: cases to check, such as Off or a long name</span
              >`
        }
        ${
          editable
            ? html`<span class="rules-end"
                >${iconButton("mdi:plus", "Add a variant", () => (this.namingVariant = ""))}
                ${
                  names.length
                    ? html`<span class=${variant === undefined ? "for-one off" : "for-one"}
                        >${moreMenu(
                          [
                            {
                              value: "keep",
                              label: `Update ${variant ?? ""} with what is shown`,
                              icon: "mdi:content-save-outline",
                              disabled: !changed,
                            },
                            {
                              value: "picture",
                              label:
                                variant !== undefined && this.draft?.thumbnail === variant
                                  ? `Stop using ${variant} as the thumbnail`
                                  : `Use ${variant ?? ""} as the thumbnail`,
                              icon:
                                variant !== undefined && this.draft?.thumbnail === variant
                                  ? "mdi:image-off-outline"
                                  : "mdi:image-outline",
                            },
                            {
                              value: "up",
                              label: "Move up",
                              icon: "mdi:arrow-up",
                              disabled: at <= 0,
                            },
                            {
                              value: "down",
                              label: "Move down",
                              icon: "mdi:arrow-down",
                              disabled: at < 0 || at === names.length - 1,
                            },
                            {
                              value: "drop",
                              label: `Remove ${variant ?? ""}`,
                              icon: "mdi:delete-outline",
                              danger: true,
                            },
                          ],
                          (what) => {
                            if (variant === undefined) return;
                            if (what === "keep") this.keepVariant(variant);
                            else if (what === "drop") this.dropVariant(variant);
                            else if (what === "picture") this.pictureVariant(variant);
                            else this.moveVariant(at, at + (what === "up" ? -1 : 1));
                          },
                          "This variant",
                        )}</span
                      >`
                    : nothing
                }</span
              >`
            : nothing
        }
      </div>
      ${this.dialog(
        naming !== undefined,
        "Add a variant",
        html`<ha-input
          autofocus
          label="Name"
          .value=${live(naming ?? "")}
          @input=${(event: Event) => (this.namingVariant = (event.target as HTMLInputElement).value)}
          @keydown=${(event: KeyboardEvent) => {
            if (event.key === "Enter" && naming?.trim()) this.keepVariant(naming.trim());
          }}
        ></ha-input>`,
        {
          label: naming && Object.hasOwn(this.variants, naming.trim()) ? "Replace" : "Add",
          disabled: !naming?.trim(),
          run: () => naming?.trim() && this.keepVariant(naming.trim()),
        },
        () => (this.namingVariant = undefined),
        "small",
      )}`;
  }

  private play(action: MockAction): void {
    if (!action.step) this.played = [action, ...this.played].slice(0, 5);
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
  private formMemo?: { on: unknown[]; hass: Hass };
  /** Home Assistant with the made-up states, so a picker knows an entity only a variant has. */
  protected override get formHass(): Hass {
    const on = [this.hass, this.mocks];
    if (!this.formMemo?.on.every((value, i) => value === on[i]))
      this.formMemo = {
        on,
        hass: Object.keys(this.mocks).length ? mockedHome(this.hass, this.mocks) : this.hass,
      };
    return this.formMemo.hass;
  }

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

  /** The parts, each a press away from its options, those of a repeat or a condition under it. */
  private partList(tree: TreeNode) {
    // While the card is tested, the options are not a part's.
    const marked =
      this.selection.kind === "node" && !this.testing
        ? markedFor(tree, this.selection.path)
        : undefined;
    return html`<nav class="parts" aria-label="Parts" @click=${this.picked}>
      <div class="list-head">
        <h2 class="small grow">Parts</h2>
        ${this.addTo(tree)}
      </div>
      ${this.branch(tree, marked)}
    </nav>`;
  }

  /** What each use fills in: the parameters, with what the preview has for them, and the slots. */
  private inputs() {
    const given = this.shownParams;
    const params = Object.entries(this.params);
    const slots = Object.entries(this.slots);
    const row = (
      kind: "param" | "slot",
      name: string,
      one: unknown,
      icon: string,
      uses: number,
      end: unknown,
      said: string,
    ) => {
      // Most are optional, as a default stands in for what is left out; only the others say so.
      const need = isNode(one) && one.required === true && one.default === undefined;
      const notes = [need ? "required" : "", uses ? "" : "not used"].filter(Boolean).join(", ");
      const { selection } = this;
      const current = !this.testing && selection.kind === kind && selection.name === name;
      return html`<button
        class="item"
        aria-current=${current ? "true" : "false"}
        aria-label=${[name, notes, said].filter(Boolean).join(", ")}
        title="What it is, and what the preview has for it"
        @click=${() => (this.selection = { kind, name })}
      >
        <ha-icon icon=${icon}></ha-icon
        ><span class="name">${name}</span
        >${notes ? html`<span class="dim need">· ${notes}</span>` : nothing}${end}
      </button>`;
    };
    return html`<section class="inputs" aria-label="Inputs" @click=${this.picked}>
      <div class="list-head">
        <h2 class="small grow" title="What each use fills in">Inputs</h2>
        ${this.editable ? this.adds("Add", "Add an input", () => this.addParam()) : nothing}
      </div>
      ${
        params.length || slots.length
          ? nothing
          : html`<p class="dim">
              None: every use is the same. Point at an option and press the link beside it to let
              each use set it.
            </p>`
      }
      ${params.map(([name, param]) => {
        const value = given[name] ?? (isNode(param) ? param.default : undefined);
        const words = this.worth(value);
        const icon = isNode(param) && param.type === "icon" && typeof value === "string";
        return row(
          "param",
          name,
          param,
          "mdi:link-variant",
          d.usesOfParam(this.draft!, name).length,
          html`<span class="worth"
            >${icon ? html`<ha-icon icon=${value}></ha-icon>` : nothing}<span>${words}</span></span
          >`,
          words,
        );
      })}
      ${slots.map(([name, slot]) => {
        const kinds = isNode(slot) ? kindsInWords(slot.accepts) : "parts";
        return row(
          "slot",
          name,
          slot,
          ICONS.slot!,
          d.usesOfSlot(this.draft!, name).length,
          html`<span class="worth"><span>${kinds}</span></span>`,
          kinds,
        );
      })}
    </section>`;
  }

  /** What adds to a list, at the end of its title. */
  private adds(text: string, label: string, run: () => void) {
    return html`<ha-button
      class="adds-to"
      size="s"
      appearance="plain"
      title=${label}
      aria-label=${label}
      @click=${run}
    >
      <ha-icon slot="start" icon="mdi:plus"></ha-icon>${text}
    </ha-button>`;
  }

  /** What the preview has for the inputs, to change: for one of them, or for all. */
  protected override valueForm(only?: string): TemplateResult {
    const parsed = definitionSchema.safeParse(this.draft);
    const declared = parsed.success ? (parsed.data.params ?? {}) : {};
    const given = this.shownParams;
    const asked = Object.keys(declared).reduce((all, name) => this.anyKind(all, name), declared);
    return html`<tgs-params-editor
      .hass=${this.formHass}
      .params=${asked}
      .only=${only}
      .value=${given}
      .says=${(name: string) => this.saysOf(name, declared, given)}
      @value-changed=${(event: Change) => {
        event.stopPropagation();
        const { value } = event.detail;
        this.tryWith(value);
        for (const name of Object.keys(declared))
          if (!sameValue(value[name], given[name])) this.followKind(name, value[name]);
      }}
    ></tgs-params-editor>`;
  }

  /** What an input is worth, in a few words: several of one kind are counted. */
  protected override worth(value: unknown): string {
    if (Array.isArray(value) && value.length > 1) {
      const domains = value.map((one) =>
        typeof one === "string" && Object.hasOwn(this.hass.states, one) ? one.split(".")[0] : "",
      );
      const [first] = domains;
      const word = first && domains.every((one) => one === first) ? severalOf(first) : "items";
      return `${value.length} ${word}`;
    }
    const id = typeof value === "string" ? value : undefined;
    const name =
      id &&
      (this.shownMocks[id]?.attributes?.friendly_name ??
        this.formHass.states[id]?.attributes.friendly_name);
    if (typeof name === "string") return name;
    return isNode(value) || (Array.isArray(value) && value.length && isNode(value[0]))
      ? Array.isArray(value)
        ? "1 item"
        : "Set"
      : Array.isArray(value) && !value.length
        ? "None"
        : this.valueWords(Array.isArray(value) ? value[0] : value);
  }

  /** What is said under an input's field: what it is for, and whether the Studio chose its value. */
  private saysOf(name: string, declared: Record<string, Param>, given: Node): string | undefined {
    const chosen =
      this.variant === undefined
        ? { ...this.usable(this.first?.params ?? {}), ...this.usable(this.samples) }
        : given;
    const picked = given[name] !== undefined && chosen[name] === undefined;
    return (
      [
        declared[name]?.description?.replace(/\.$/, ""),
        picked ? "Picked for the preview" : undefined,
      ]
        .filter(Boolean)
        .join(". ") || undefined
    );
  }

  /** What this tangram says otherwise than the one it extends, each with a way back. */
  private changed() {
    const { draft, parent } = this;
    if (!draft || !parent) return nothing;
    const { changes } = this;
    const from = isStandard(this.tangram, draft) ? "the library's" : String(draft.extends);
    const WHAT = {
      render: "option",
      params: "input",
      slots: "slot",
      variants: "variant",
      top: "",
    };
    const show = ({ in: place, name, how }: Difference): Selection =>
      place === "params" && how !== "removed"
        ? { kind: "param", name }
        : place === "slots" && how !== "removed"
          ? { kind: "slot", name }
          : place === "top"
            ? { kind: "about" }
            : { kind: "node", path: [] };
    return html`<h2 class="small">Changed from ${from}</h2>
      ${
        changes.length
          ? changes.map((change) => {
              const name =
                change.in === "render" || change.in === "top" ? labelFor(change.name) : change.name;
              const note = [WHAT[change.in], change.how === "changed" ? "" : change.how]
                .filter(Boolean)
                .join(", ");
              return html`<div class="movable change">
                <button
                  class="item"
                  title=${note ? `${name}: ${note}` : name}
                  @click=${() => (this.selection = show(change))}
                >
                  <ha-icon icon="mdi:circle-medium"></ha-icon><span class="name">${name}</span
                  ><span class="dim kind">${note}</span>
                </button>
                ${
                  this.editable
                    ? iconButton("mdi:restore", `Put ${name} back`, () =>
                        this.edit(putBack(draft, parent, change)),
                      )
                    : nothing
                }
              </div>`;
            })
          : html`<p class="dim">
              Nothing. A change here reaches every use of ${this.tangram}; the rest keeps following
              ${from}.
            </p>`
      }`;
  }

  /** What repeats a part or shows it only sometimes, in a few words. */
  protected override aroundText({ kind, node, path }: TreeNode): string {
    if (kind === "if") return `if ${this.conditionText(d.askOf(node as Node), path)}`;
    const source = d.sourceOf(node as Node);
    const { split } = node as Node;
    const some =
      split === undefined
        ? ""
        : `, ${d.isGiven(split) ? "several" : String(split as number)} at a time`;
    if (isLive(node))
      return `for ${repeatWords(node.$each, this.hass, (value) => this.valueWords(value))}${some}`;
    const item = d.itemOf(source);
    const list = item === undefined ? String(source) : eachText(item);
    if (kind !== "find" && item !== undefined && !item.includes(".")) return `for each in ${item}`;
    return kind === "find" ? `one of ${list}` : `for each of ${list}${some}`;
  }

  /** One part's row: dragged by its handle, pressed for its options. */
  protected override partRow(row: TreeNode, marked: Path | undefined): TemplateResult {
    const { item, around } = partOf(row);
    const { path, kind, type } = item;
    const settings = kind === "if" ? [...around, item] : around;
    const labels = settings.map((one) => this.aroundText(one));
    if (kind === "slot") labels.push("filled in by each use");
    const rules = kind === "component" && isNode(item.node) ? rulesOf(item.node).length : 0;
    const { visibility } = isNode(item.node) ? item.node : {};
    const shown = Array.isArray(visibility) && visibility.length > 0;
    if (shown && !d.isGiven(visibility))
      // Of its own entity, as most are, what it is says enough.
      labels.push(
        `while ${ruleText(this.shownOf(visibility, path), (id) => String(this.formHass.states[id]?.attributes.friendly_name ?? id))}`.replace(
          /^while \{\w+\} is /,
          "while ",
        ),
      );
    if (rules) labels.push(rules === 1 ? "1 rule" : `${rules} rules`);
    const title = kind === "slot" ? type : this.titleOf(item);
    const listed = this.editable && d.standsInList(this.draft?.render, row.path);
    return html`<div class="movable">
      ${
        listed
          ? html`<span
              class="drag"
              aria-hidden="true"
              title="Drag to move"
              @pointerdown=${startDrag}
            >
              <ha-icon icon="mdi:drag"></ha-icon>
            </span>`
          : nothing
      }
      <button
        class="item"
        aria-current=${marked && sameValue(marked, path) ? "true" : "false"}
        title=${[title, ...labels].join(", ")}
        @click=${(event: Event) => {
          this.selection = { kind: "node", path };
          // A press on a label goes to the lines of that.
          const tags = [...(event.currentTarget as Element).querySelectorAll(".tag")];
          const at = tags.indexOf(event.target as Element);
          if (settings[at]) void this.toAround(settings[at]);
        }}
      >
        <ha-icon
          icon=${ICONS[kind === "component" ? type : kind === "if" ? "group" : kind] ?? ICONS.other!}
        ></ha-icon>
        <span class="name">${title}</span>
        ${labels.map((one) => html`<span class="tag">${one}</span>`)}
      </button>
      ${this.foldButton(row, title, marked)}
      ${
        listed
          ? html`<span class="remove"
              >${iconButton("mdi:delete-outline", `Remove ${title}`, () => this.removePart(path))}</span
            >`
          : nothing
      }
    </div>`;
  }

  /** Parts whose rows under them were shown or folded by hand. */
  private readonly folds = new Map<string, boolean>();
  private folded(row: TreeNode, marked: Path | undefined): boolean {
    const { path } = partOf(row).item;
    if (!path.length) return false;
    // One that is selected is never out of sight.
    if (marked && marked.length > path.length && path.every((key, i) => key === marked[i]))
      return false;
    return this.folds.get(`${this.tangram} ${JSON.stringify(path)}`) ?? startsFolded(row);
  }

  /** What shows or folds the rows under a part. */
  private foldButton(row: TreeNode, title: string, marked: Path | undefined) {
    const { item } = partOf(row);
    const many = [...cardsIn(item), ...mainLists(item).flatMap(({ items }) => items)].length;
    if (!many || !item.path.length) return nothing;
    const folded = this.folded(row, marked);
    return html`<button
      class="holds"
      aria-expanded=${folded ? "false" : "true"}
      aria-label=${`Parts of ${title}`}
      title=${folded ? `Show its ${many} parts` : "Fold"}
      @click=${(event: Event) => {
        event.stopPropagation();
        this.folds.set(`${this.tangram} ${JSON.stringify(item.path)}`, !folded);
        if (!folded && marked && marked.length > item.path.length)
          this.selection = { kind: "node", path: item.path };
        this.requestUpdate();
      }}
    >
      ${folded ? html`<span>${many}</span>` : nothing}<ha-icon
        icon=${folded ? "mdi:chevron-down" : "mdi:chevron-up"}
      ></ha-icon>
    </button>`;
  }

  /** A part, and under it those in its lists; its small parts are among its options. */
  private branch(row: TreeNode, marked: Path | undefined): TemplateResult {
    const lists = mainLists(partOf(row).item);
    const cards = cardsIn(partOf(row).item);
    if (this.folded(row, marked)) return this.partRow(row, marked);
    return html`${this.partRow(row, marked)}
    ${
      cards.length
        ? html`<div class="children">${cards.map((card) => this.branch(card, marked))}</div>`
        : nothing
    }
    ${lists.map(
      (group) =>
        html`<div class="children">
          ${lists.length > 1 ? html`<div class="group">${labelFor(group.label)}</div>` : nothing}
          <div .dragList=${this.dragListOf(group)}>
            ${group.items.map(
              (child) =>
                html`<div data-drag-item data-drag-label=${this.titleOf(partOf(child).item)}>
                  ${this.branch(child, marked)}
                </div>`,
            )}
          </div>
          ${
            group.items.length || !this.editable
              ? nothing
              : html`<button
                  class="item empty"
                  @click=${(event: Event) => {
                    // It asks for a part first, on the page it is on.
                    event.stopPropagation();
                    this.askFor(group);
                  }}
                >
                  <ha-icon icon="mdi:plus"></ha-icon><span>Nothing in it yet: add a part</span>
                </button>`
          }
        </div>`,
    )}`;
  }

  protected override stepOf(item: TreeNode): string {
    const { kind, type, node, path } = item;
    if (kind !== "component" || !isNode(node)) return this.titleOf(item);
    const at = path.at(-1);
    return typeof at === "number" ? `${kindName(type)} ${at + 1}` : kindName(type);
  }

  protected override drawnWidth(path: Path): number | undefined {
    return this.builder?.widthOf(path);
  }

  protected override titleOf(item: TreeNode): string {
    const { kind, type, node, path } = item;
    if (kind === "slot") return `Slot: ${type}`;
    // On several parts at once, a condition is that of a group of them.
    if (kind === "if") return "Group";
    // Around several parts at once, as around one it is a label on that.
    if (kind === "each" || kind === "find") {
      const text = this.aroundText(item);
      return text.charAt(0).toUpperCase() + text.slice(1);
    }
    if (!isNode(node)) return "Something else";
    if (kind === "tangram") {
      const item = d.itemOf(node.tangram);
      const by = item === undefined ? d.paramOf(node.tangram) : eachText(item);
      return by ? `Tangram set by ${by}` : (stringOf(node.tangram) ?? "Tangram");
    }
    if (type === "ha_card" && isNode(node.card)) {
      const heading = stringOf(this.shownOf(node.card.heading, path));
      return `${kindName(type)}: ${heading || String(node.card.type).replace(/^custom:/, "")}`;
    }
    // One that each item gives is not any one of them.
    const each = d.itemOf(node.entity);
    if (each !== undefined && !stringOf(node.name))
      return `${kindName(type)}: ${eachText(each.replace(/\.entity$/, ""))}`;
    // A drawing goes by its name or what it draws: several are often about one entity.
    const called = stringOf(this.shownOf(node.name, path));
    if (called && (type === "shape" || (type === "canvas" && path.length))) return called;
    if (type === "shape")
      return `${kindName(type)}: ${stringOf(this.shownOf(node.shape, path)) || "circle"}`;
    const entity = this.shownOf(node.entity, path);
    const text =
      stringOf(this.shownOf(node.name, path)) ||
      (isNode(node.title) ? stringOf(this.shownOf(node.title.text, path)) : "") ||
      (typeof entity === "string"
        ? stringOf(this.hass.states[entity]?.attributes.friendly_name) || entity
        : "") ||
      // An icon alone, as a sub-button often is: by its picture, "Sub-button: fan speed 1".
      stringOf(this.shownOf(node.icon, path))
        .replace(/^[a-z]+:/, "")
        .replaceAll("-", " ");
    return text ? `${kindName(type)}: ${text}` : kindName(type);
  }

  /** These kinds of part, and the tangrams that draw one of them, to pick from. */
  private choicesOf(kinds: readonly string[]): { parts: MenuItem[]; tangrams: string[] } {
    const ids = choicesIn(this.tangrams)
      .filter((id) => {
        const type = this.goesIn(id) ? d.typeInside(id, this.tangrams) : undefined;
        return type !== undefined && kinds.includes(type);
      })
      .sort();
    return {
      parts: kinds.map((kind) => ({
        value: `new:${kind}`,
        label: kindName(kind),
        icon: ICONS[kind],
      })),
      tangrams: ids,
    };
  }

  /** Whether a tangram can be used in this one: not itself, nor one with this one in it. */
  private goesIn(id: string): boolean {
    return !leadsTo(idOf(id, this.tangrams) ?? id, this.tangram, this.tangrams);
  }

  // --- adding, one way everywhere, and growing from any part ---------------------------------------

  /** The part or list of parts that a part is in, and which of its lists. */
  private heldBy({ path }: TreeNode) {
    const own = inList(this.draft?.render, path);
    const key = own.length ? d.placeIn(own).list : [];
    const holder = key.length ? findParent(this.tree, key) : undefined;
    return { holder, group: holder?.groups.find((one) => sameValue(one.key, key)) };
  }

  private besidesMemo?: { on: unknown; found: Map<string, readonly string[]> };
  /** The kinds of part that can stand beside one: what its list takes, or what something holds with it. */
  private besides(item: TreeNode): readonly string[] {
    if (this.besidesMemo?.on !== this.tree) this.besidesMemo = { on: this.tree, found: new Map() };
    const key = JSON.stringify(item.path);
    const known = this.besidesMemo.found.get(key);
    if (known) return known;
    const { group } = this.heldBy(item);
    const own = inList(this.draft?.render, item.path).length
      ? undefined
      : listToAddTo(this.tree, []);
    const type = typeOf(item.node, this.tangrams);
    const found = group
      ? this.kindsFor(group)
      : own && item.type !== "tabs"
        ? this.kindsFor(own)
        : type === undefined
          ? []
          : besideOf(type);
    this.besidesMemo.found.set(key, found);
    return found;
  }

  /** Before and after a part, in the words of how its list lies. */
  private sidesOf(item: TreeNode): [string, string] {
    // A repeat's parts lie as those around it do.
    let { holder } = this.heldBy(item);
    while (holder && d.holdsParts(holder.node)) ({ holder } = this.heldBy(holder));
    const across = ["badges", "nav_bar", "button", "row", "tabs"].includes(holder?.type ?? "");
    return across ? ["Add before", "Add after"] : ["Add above", "Add below"];
  }

  /** Asks for a part to put right before or after one. */
  private askBeside(item: TreeNode, after: boolean, places?: Asking["places"]): void {
    const { group } = this.heldBy(item);
    const title = `${this.sidesOf(item)[after ? 1 : 0]} ${this.titleOf(item)}`;
    const own = inList(this.draft?.render, item.path);
    if (group && own.length) {
      this.askFor(group, title, d.placeIn(own).index + (after ? 1 : 0));
      return;
    }
    this.pickPart(
      title,
      this.besides(item),
      (kind, value) =>
        this.grow(item.path, { how: after ? "after" : "before", item: this.starting(kind, value) }),
      undefined,
      undefined,
      places,
    );
  }

  /** Asks for a part to put in a list, at its end unless a place is given. */
  protected override askFor(
    group: Group,
    title?: string,
    index?: number,
    places?: Asking["places"],
  ): void {
    const holder = findParent(this.tree, group.key);
    this.pickPart(
      title ??
        `Add to ${isSide(group) || !holder ? labelFor(group.label).toLowerCase() : this.holderName(holder)}`,
      this.kindsFor(group),
      (kind, value) => this.add(group, kind, value, index),
      undefined,
      [...AROUND, { value: "slot:", label: "Slot for each use", icon: ICONS.slot! }],
      places,
    );
  }

  /** What holds others, after "Add to". */
  private holderName(holder: TreeNode): string {
    const { kind } = holder;
    return kind === "each" ? "the repeat" : this.titleOf(holder);
  }

  /** A list of parts, for those dragged in and out of it. */
  protected override dragListOf({ key, accepts }: Group): DragList {
    const items = d.getAt(this.draft?.render, key);
    // Lists of the same small parts take each other's, whatever else each takes.
    const kind = impliedType(accepts) ?? JSON.stringify(accepts);
    return { path: key, kind, single: isNode(items) };
  }

  /** Adds to the outermost part, or something under it that holds both. */
  private addTo(tree: TreeNode) {
    if (!this.editable) return nothing;
    const { item } = partOf(tree);
    const list = listToAddTo(tree, this.selection.kind === "node" ? this.selection.path : []);
    // What only holds small parts, or one of its own kind, is not what "Add" means here.
    if (!list && !this.besides(item).length) return nothing;
    // Into a part of the card, it says which.
    const holder = list && list.key.length > 1 ? findParent(tree, list.key) : undefined;
    const text = holder ? `Add to ${this.holderName(holder)}` : "Add";
    // A button or a row takes small parts and other cards itself: that is asked in the same place.
    const { selection } = this;
    const chosen =
      (selection.kind === "node" && findNode(tree, markedFor(tree, selection.path))) || tree;
    const part = partOf(chosen).item;
    const inside = sideLists(part).findLast(({ key }) => key.at(-1) !== "header");
    const beside = list && item.kind !== "tangram" ? list : undefined;
    const ask = (within: boolean): void => {
      const places = inside && [
        {
          label: beside
            ? `In ${this.holderName(findParent(tree, beside.key) ?? item)}`
            : "Under it",
          on: !within,
          go: () => ask(false),
        },
        { label: `Inside ${this.titleOf(part)}`, on: within, go: () => ask(true) },
      ];
      if (within) this.askFor(inside!, `Add inside ${this.titleOf(part)}`, undefined, places);
      else if (beside) this.askFor(beside, undefined, undefined, places);
      else this.askBeside(item, true, places);
    };
    return this.adds(text, holder ? text : "Add a part", () => ask(false));
  }

  /** What a part can be put in. */
  private aroundOf(item: TreeNode): string[] {
    const { group } = this.heldBy(item);
    const type = typeOf(item.node, this.tangrams, group?.implied ?? impliedType(group?.accepts));
    if (type === undefined) return [];
    return holdersOf(type, group && this.kindsFor(group)).filter(
      (one) => !(one === "group" && type === "group"),
    );
  }

  /**
   * What a part that is in no list is put in, for it to be repeated there. One that holds
   * others has lists of its own for that.
   */
  private listAround(item: TreeNode): string | undefined {
    if (item.path.length || mainLists(item).length || item.kind === "slot") return undefined;
    const around = this.aroundOf(item);
    return ["group", "list", "badges", "stack", "section"].find((one) => around.includes(one));
  }
  protected override canList(path: Path): boolean {
    if (inList(this.draft?.render, path).length) return true;
    const item = findNode(this.tree, path);
    return item !== undefined && this.listAround(item) !== undefined;
  }

  /**
   * Has `then` go on with the part at `path` in a list, as one step to undo: where it is in none, it
   * is put in one first, where the outermost part of a saved tangram grows.
   */
  protected override inAList(path: Path, then: (path: Path, draft: Draft) => void): void {
    const { draft } = this;
    if (!draft) return;
    if (inList(draft.render, path).length) return then(path, draft);
    if (this.trail.length) {
      const at = this.trail.at(-1)!.path;
      this.goUp(() => this.inAList(at, then));
      return;
    }
    const item = findNode(this.tree, path);
    const holder = item && this.listAround(item);
    if (!item || holder === undefined) return;
    if (!this.fresh) {
      this.growAround({ how: "in", holder }, () => {
        const [first] = this.tree.groups.flatMap(({ items }) => items);
        if (!first) return;
        then(first.path, this.draft!);
        // It is one step, and undoing it goes back to the saved one.
        this.past = [];
      });
      return;
    }
    const made = wrapIn(draft, path, holder, typeOf(item.node, this.tangrams)!);
    if (made) then(made.path, made.draft);
  }

  /** What is done with a part, beside its name over its options. */
  protected override acts(item: TreeNode) {
    const listed = inList(this.draft?.render, item.path).length > 0;
    const around = this.aroundOf(item);
    return html`${
      item.kind === "slot" || d.holdsParts(item.node)
        ? nothing
        : iconButton("mdi:swap-horizontal", "Replace with…", () => this.askReplace(item))
    }
    ${
      around.length || listed
        ? moreMenu(
            [
              ...around.map((one) => ({
                value: one,
                label: capital(IN_A[one] ?? `a ${nounOf(one)}`),
                icon: ICONS[one]!,
              })),
              ...(this.canList(item.path) ? AROUND : []),
            ],
            (holder) =>
              holder.endsWith(":")
                ? this.inAList(item.path, (path, draft) =>
                    this.putIn(path, holder.slice(0, -1), draft),
                  )
                : this.grow(item.path, { how: "in", holder }),
            "Put it in…",
            "mdi:card-multiple-outline",
          )
        : nothing
    }
    ${
      listed && item.kind !== "slot"
        ? iconButton("mdi:content-duplicate", "Duplicate", () => this.duplicatePart(item.path))
        : nothing
    }
    ${listed ? iconButton("mdi:delete-outline", "Remove", () => this.removePart(item.path)) : nothing}`;
  }

  /** What adds beside or inside a part, for the menu of its options. */
  protected override adders(
    item: TreeNode,
  ): { value: string; label: string; icon: string; go: () => void }[] {
    const [before, after] = this.sidesOf(item);
    return [
      ...(this.besides(item).length
        ? [
            {
              value: "before",
              label: `${before}…`,
              icon: "mdi:table-row-plus-before",
              go: () => this.askBeside(item, false),
            },
            {
              value: "after",
              label: `${after}…`,
              icon: "mdi:table-row-plus-after",
              go: () => this.askBeside(item, true),
            },
          ]
        : []),
      ...mainLists(item).map((group, index) => ({
        value: `inside ${index}`,
        label: `Add to ${labelFor(group.label).toLowerCase()}…`,
        icon: "mdi:plus-box-outline",
        go: () => this.askFor(group),
      })),
    ];
  }

  private askReplace(item: TreeNode): void {
    const { group } = this.heldBy(item);
    const kinds = group ? this.kindsFor(group) : Object.keys(COMPONENT_LEVEL);
    this.pickPart(
      `Replace ${this.titleOf(item)} with`,
      kinds,
      (kind, value) => this.replace(item, kind, value),
      "It keeps the entity, the texts and the parts inside, where the new one takes them.",
    );
  }

  /** A part or a tangram, picked from a list to search in. */
  private pickPart(
    title: string,
    kinds: readonly string[],
    pick: (what: string, value: string) => void,
    about?: string,
    more?: MenuItem[],
    places?: Asking["places"],
  ): void {
    this.renderRoot.querySelector<PartPicker>("tgs-part-picker")?.ask({
      title,
      ...(about && { about }),
      ...(more && { more }),
      ...(places && { places }),
      ...this.choicesOf(kinds),
      pick: (picked) => {
        const [what, value = ""] = picked.split(":");
        pick(what!, value);
      },
    });
  }

  private replace(item: TreeNode, what: string, value: string): void {
    const old = d.getAt(this.draft?.render, item.path);
    const next = this.starting(what, value);
    // A type its list says for it is said here, so that what it keeps is what it was.
    const from = isNode(old) && item.kind === "component" ? { type: item.type, ...old } : old;
    const node = isNode(from) ? replaced(from, next, this.tangrams) : next;
    const draft = { ...this.draft, render: d.setAt(this.draft?.render, item.path, node) };
    // What stands for each item still does.
    this.edit(item.path.at(-1) === "render" ? d.ofItsLoop(draft, item.path, this.tangrams) : draft);
    this.selection = { kind: "node", path: item.path };
  }

  /**
   * A step outwards from the part at `path`. Out of the outermost part of a saved tangram it goes on
   * where that is used: in the tangram one came from, else in a new one with the saved one in it,
   * which stays as it is.
   */
  private grow(path: Path, step: Grow): void {
    const { draft } = this;
    if (!draft) return;
    if (!inList(this.draft?.render, path).length && this.trail.length) {
      const at = this.trail.at(-1)!.path;
      this.goUp(() => this.grow(at, step));
      return;
    }
    if (!inList(this.draft?.render, path).length && !this.fresh) {
      this.growAround(step);
      return;
    }
    const { group } = this.heldBy({ path } as TreeNode);
    const implied = group?.implied ?? impliedType(group?.accepts);
    const made = grown(draft, path, step, this.tangrams, implied);
    if (!made) return;
    this.edit(made.draft);
    this.selection = { kind: "node", path: made.path };
  }

  /** A new tangram around this one, which is used in it as it is saved. */
  private growAround(step: Grow, then?: () => void): void {
    const { tangram: id } = this;
    const given = this.toUse as { params: Node; slots: Node };
    const { use, params, slots, samples } = passedOn(
      id,
      this.draft!,
      given,
      this.base?.origin !== "standard",
    );
    const inputs = [...Object.keys(params), ...Object.keys(slots)];
    const draft: Draft = {
      ...(Object.keys(params).length && { params }),
      ...(Object.keys(slots).length && { slots }),
      render: use,
    };
    const made = grown(draft, [], step, this.tangrams);
    if (!made) return;
    if (then) this.going = { trail: [], then };
    openFresh(namesIn(this.tangrams), {
      definition: made.draft,
      samples,
      mocks: this.mocks,
      touched: true,
      at: made.path,
      from: id,
      message: `This is a new tangram, with ${id} in it. ${id} stays as it is, and Undo goes back to it.${
        inputs.length ? ` Its inputs are inputs here too: ${inputs.join(", ")}.` : ""
      }`,
    });
  }

  protected override separate(path: Path): void {
    const { draft } = this;
    if (!draft) return;
    const { instance } = this.shown;
    const apart = separate(draft, path, this.tangrams, (one) => {
      const drawn = resolveInstance(instance, {
        ...this.tangrams,
        [this.tangram]: { file: this.tangram, definition: one },
      });
      return drawn.ok ? drawn.config : undefined;
    });
    if (apart) this.edit(apart);
    else
      this.message = {
        error: true,
        text: "It cannot be separated: it repeats or leaves out parts by what is linked to an input here. Give those options values of their own first.",
      };
  }

  // --- several tangrams at once (work.ts) --------------------------------------------------------

  /** Those open besides this one, as they were left. */
  private readonly open = new Map<string, Work>();
  /** Where the editor is going, when it moves on by itself. */
  private going: { trail: EditorInspector["trail"]; then?: () => void } | undefined;

  private withMemo?: { on: unknown[]; tangrams: Tangrams };
  protected override get tangrams(): Tangrams {
    const on = [this.snapshot.tangrams, this.tangram, this.openedAt];
    if (!this.withMemo?.on.every((value, i) => value === on[i]))
      this.withMemo = { on, tangrams: withWork(this.snapshot.tangrams, this.open, this.tangram) };
    return this.withMemo.tangrams;
  }
  /** Counts the changes to `open`. */
  private openedAt = 0;
  private keep(id: string, work: Work | undefined): void {
    if (work) this.open.set(id, work);
    else this.open.delete(id);
    this.openedAt++;
  }

  /** Whether this one has not been saved yet, not even once. */
  private get fresh(): boolean {
    return isFresh(this);
  }

  /** Whether there is anything of the user's in a new one. */
  private get touched(): boolean {
    return freshOf(this.tangram)?.touched === true;
  }

  /** This one as it is on the page. */
  private get work(): Work {
    const { base, draft, past, future, samples, mocks, variant } = this;
    const { baseText, goodText, textError } = this;
    return {
      base,
      draft: draft!,
      past,
      future,
      // Coming back, building goes on: not its About page or its YAML.
      selection: this.viewOf() === "build" ? this.selection : this.building,
      samples,
      mocks,
      variant,
      baseText,
      text: this.fileText ?? this.text,
      goodText,
      textError,
    };
  }
  /** Those of this one, kept apart until they are discarded or opened as a copy. */
  private behindNow(): Node | undefined {
    try {
      const kept: unknown = JSON.parse(sessionStorage.getItem(behindKey(this.tangram)) ?? "null");
      return isNode(kept) ? kept : undefined;
    } catch {
      return undefined;
    }
  }
  private resume(work: Work): void {
    Object.assign(this, work);
    this.behind = this.behindNow();
    this.opened = work.base;
    this.lastEdit = { key: "", time: 0 };
    this.copies = {};
    this.played = [];
    this.together(false);
    this.namingVariant = undefined;
    this.closeDialogs();
    this.message = this.nextMessage === undefined ? undefined : { text: this.nextMessage };
    this.nextMessage = undefined;
  }
  private closeDialogs(): void {
    this.asking = this.naming = this.review = this.renaming = this.saving = undefined;
    this.askLeave = false;
  }

  /** The page has moved to another tangram: `from` is left as it is, and this one taken up. */
  private arrive(from: string | undefined): void {
    if (from !== undefined && this.draft) this.keep(from, this.work);
    const { going } = this;
    this.going = undefined;
    const at = this.trail.findIndex((step) => step.tangram === this.tangram);
    this.trail = going?.trail ?? (at < 0 ? [] : this.trail.slice(0, at));
    const work = this.open.get(this.tangram);
    this.keep(this.tangram, undefined);
    const { entry } = this;
    if (work && (!entry || isChanged(work) || (work.base && same(entry, work.base))))
      this.resume(work);
    else this.start(entry);
    if (going?.then) void this.updateComplete.then(going.then);
    this.told();
  }

  /** Tells the page's header the way here. */
  private told(): void {
    const detail = { trail: this.trail.map(({ tangram }) => tangram) };
    this.dispatchEvent(new CustomEvent("tgs-trail", { detail, bubbles: true, composed: true }));
  }

  protected override openUsed(path: Path): void {
    const node = d.getAt(this.draft?.render, path);
    const id = isNode(node) ? idOf(stringOf(node.tangram), this.tangrams) : undefined;
    if (id === undefined) return;
    this.going = { trail: [...this.trail, { tangram: this.tangram, path }] };
    // Shown with what it is given here, as it looks here.
    const given = this.givenHere(path, id);
    this.going.then = () => {
      // As it was left, when it was open already.
      if (given && !this.open.has(id) && this.variant === undefined) this.samples = given;
    };
    navigate(`/tangram-studio/${id}`);
  }
  /** What the use at `path` gives its tangram in the preview. */
  private givenHere(path: Path, id: string): Node | undefined {
    const node = d.getAt(this.draft?.render, path) as Node;
    const params = isNode(node.params) ? node.params : {};
    const values = Object.entries(params).map(([name, value]) => [name, this.shownOf(value, path)]);
    const plain = values.filter(([, value]) => value !== undefined && !d.hasReference(value));
    const declared = (this.tangrams[id]?.definition as Node | undefined)?.params;
    return isNode(declared) && plain.length ? (Object.fromEntries(plain) as Node) : undefined;
  }

  /** Back to the tangram this one was opened from, where it is used. */
  goUp(then?: () => void): void {
    this.goTo(this.trail.length - 1, then);
  }
  /** Back to one further out, by its place in the way here. */
  goTo(index: number, then?: () => void): void {
    const step = this.trail[index];
    if (!step) return;
    this.going = {
      trail: this.trail.slice(0, index),
      then: () => {
        this.selection = { kind: "node", path: step.path };
        then?.();
      },
    };
    navigate(`/tangram-studio/${step.tangram}`);
  }

  /** Leaves the editor, once it is known what is to become of a new tangram. */
  leave(): void {
    if (!this.fresh) navigate("/tangram-studio");
    else if (this.touched) this.askLeave = true;
    else {
      dropFresh(this.tangram);
      navigate("/tangram-studio/_new");
    }
  }

  private leaveDialog() {
    const drop = () => {
      dropFresh(this.tangram);
      this.askLeave = false;
      this.draft = undefined;
      navigate("/tangram-studio");
    };
    return html`<ha-dialog
      .open=${this.askLeave}
      .headerTitle=${"Save this new tangram?"}
      width="small"
      @closed=${(event: Event) => {
        if (event.target === event.currentTarget) this.askLeave = false;
      }}
    >
      <p>It is not saved yet. Discarded, it is gone.</p>
      <ha-dialog-footer slot="footer">
        <ha-button slot="secondaryAction" appearance="plain" variant="danger" @click=${drop}
          >Discard</ha-button
        >
        <ha-button
          slot="primaryAction"
          @click=${() => {
            this.askLeave = false;
            void this.save();
          }}
          >Save…</ha-button
        >
      </ha-dialog-footer>
    </ha-dialog>`;
  }

  /** A new part, or an instance of a tangram. */
  private starting(what: string, value: string): Node {
    return what === "tangram"
      ? this.newInstance(value)
      : d.starter(value, value === "sub_button" ? undefined : this.anEntity(value));
  }

  private add(group: Group, what: string, value: string, index?: number): void {
    const { draft } = this;
    if (!draft) return;
    const at = index ?? d.itemsIn(draft.render, group.key).length;
    const path = [...group.key, at];
    if (what === "slot") this.edit(d.addSlot(draft, group.key, group.accepts, at, this.held));
    else if (AROUND.some((one) => one.value === `${what}:`)) {
      // With a part in it to start from.
      const kinds = this.kindsFor(group);
      const kind = group.implied ?? (kinds.includes("button") ? "button" : kinds[0]!);
      this.putIn(path, what, d.insert(draft, group.key, this.starting("new", kind), at));
      return;
    } else {
      const added = d.insert(draft, group.key, this.starting(what, value), at);
      // Right in a repeat, or in a slot that stands in one, it is about each item.
      const loop = d.loopsAt(added, path, this.tangrams).at(-1);
      const around = [...group.key];
      const direct = loop && sameValue(loop.given ? around : around.slice(0, -1), loop.path);
      this.edit(direct ? d.ofItsLoop(added, path, this.tangrams) : added);
    }
    this.selection = { kind: "node", path };
  }

  /** Puts the part at `path` in a repeat, which is then selected. */
  private putIn(path: Path, what: string, draft = this.draft!): void {
    const part = d.getAt(draft.render, path);
    if (what === "filter")
      this.edit(
        d.repeat(draft, path, d.filterFor(part, this.entityShown(part, path)), this.tangrams),
      );
    else if (what === "areas" || what === "floors")
      this.edit(d.repeat(draft, path, { [what]: {} }, this.tangrams));
    else {
      const [list] = d.listsAt(draft, path);
      if (list === undefined) this.repeatOverNew(path, undefined, draft);
      else this.edit(d.repeat(draft, path, list, this.tangrams));
    }
    this.selection = { kind: "node", path };
  }

  protected override someEntities(like: string | undefined): string[] {
    const first = like ?? this.anEntity("button");
    if (first === undefined) return [];
    const domain = `${first.split(".")[0]}.`;
    const other = this.entityIds.find((id) => id.startsWith(domain) && id !== first);
    return other === undefined ? [first] : [first, other];
  }

  protected override anEntity(type: string): string | undefined {
    const domain =
      type === "row" || type === "list" || type === "badges" || type === "graph"
        ? "sensor."
        : type === "forecast"
          ? "weather."
          : "light.";
    return this.entityIds.find((id) => id.startsWith(domain));
  }

  /** A tangram to put inside, with what it needs filled in. */
  private newInstance(id: string): Node {
    const parsed = definitionSchema.safeParse(this.tangrams[id]?.definition);
    if (!parsed.success) return { type: "tangram", tangram: id };
    const { params } = d.sampleInstance(parsed.data, id, {}, this.entityIds);
    return {
      type: "tangram",
      tangram: id,
      ...(Object.keys(params as Node).length > 0 && { params }),
    };
  }

  private addParam(): void {
    const name = d.unique("input", [...Object.keys(this.params), ...this.held]);
    this.edit(d.setParam(this.draft!, name, { type: "string" }));
    this.selection = { kind: "param", name };
  }

  // --- inspector -------------------------------------------------------------------------------

  /** What is being saved, while its questions are answered. */
  private storing: Storing = { ids: [] };

  private workOf(id: string): Work | undefined {
    return id === this.tangram ? (this.draft ? this.work : undefined) : this.open.get(id);
  }

  private async save(): Promise<void> {
    if (!this.draft || this.busy) return;
    const ids = [...(this.dirty && this.editable ? [this.tangram] : []), ...this.others];
    const fresh = ids.find((id) => isFresh(this.workOf(id)!));
    if (!ids.length) return;
    if (ids.length === 1 && ids[0] === this.tangram && !fresh) return this.check({ ids });
    const taken = namesIn(this.snapshot.tangrams);
    this.saving = {
      name: fresh === undefined ? "" : d.unique(this.called(this.workOf(fresh)!.draft), taken),
      rows: ids.map((id) => ({ id, on: true })),
    };
  }

  /** A name to suggest for a new tangram: its title, or what kind of part it is. */
  private called(draft: Draft): string {
    const { render } = draft;
    const texts = [render, ...(isNode(render) && Array.isArray(render.cards) ? render.cards : [])];
    for (const part of texts) {
      if (!isNode(part)) continue;
      const text = isNode(part.title) ? part.title.text : part.name;
      const known = ["Heading", "Group", "Section", "Button", "Text", "Stack", "Picture"];
      if (typeof text === "string" && d.slug(text) && !text.includes("$") && !known.includes(text))
        return text;
    }
    return kindName(typeOf(render, this.tangrams) ?? "tangram");
  }

  /** Asks before anything that works now would no longer. */
  private async check(what: Storing): Promise<void> {
    this.storing = what;
    const { ids, name } = what;
    let after = this.snapshot.tangrams;
    for (const id of inOrder(ids, this.everything)) {
      const work = this.workOf(id)!;
      const parsed = definitionSchema.safeParse(work.draft);
      if (!parsed.success) {
        const said = ids.length > 1 ? `${isFresh(work) ? name : id}: ` : "";
        this.message = { error: true, text: said + issues(parsed.error).join("; ") };
        return;
      }
      const to = isFresh(work) ? name! : id;
      const entry = { ...work.base!, definition: { ...work.draft, tangram: to } };
      after = withChanged(after, to, entry);
    }
    this.busy = true;
    try {
      const roots = rootsOf(await loadDashboards(this.hass));
      this.roots = roots;
      const entities = Object.keys(this.hass.states);
      const seen = new Set<string>();
      const places: (Usage & { error?: string })[] = ids
        .flatMap((id) => breaks(roots, this.snapshot.tangrams, after, entities, id))
        .filter(({ url, where, error }) => {
          // One that is saved with them is not broken by them; its own problems are told as it is.
          const key = [url, where, error].join();
          return !seen.has(key) && !!seen.add(key);
        });
      if (ids.includes(this.tangram)) {
        const own = this.fresh ? name! : this.tangram;
        const result = resolveInstance({ ...this.shown.instance, tangram: own }, after);
        if (!result.ok && !places.length) {
          places.push({
            where: "The preview",
            url: location.pathname,
            error: result.errors.join("; "),
          });
        }
      }
      if (places.length) {
        this.asking = { what: "save", places };
        return;
      }
    } catch (error) {
      this.message = { error: true, text: messageOf(error) };
      return;
    } finally {
      this.busy = false;
    }
    await this.store(what);
  }

  private async store({ ids, name }: Storing, reviewed = false): Promise<void> {
    this.asking = undefined;
    const order = inOrder(ids, this.everything);
    const files: { file: string; before: string; text: string }[] = [];
    for (const id of order) {
      const work = this.workOf(id)!;
      if (!inFile(work)) continue;
      const text = textOf(work, this.snapshot.tangrams);
      if (text === undefined) {
        this.message = {
          error: true,
          text: `These changes cannot be put into the text of ${work.base!.file} without losing its layout. Make them in its YAML, or duplicate it.`,
        };
        return;
      }
      files.push({ file: work.base!.file, before: work.baseText ?? "", text });
    }
    // Nothing is written to a file that was not shown first.
    if (files.length && !reviewed) {
      this.review = files;
      return;
    }
    this.review = undefined;
    this.busy = true;
    let saved = this.snapshot.tangrams;
    try {
      for (const id of order) {
        const work = this.workOf(id)!;
        const to = isFresh(work) ? name! : id;
        const done = await this.write(work, to, saved);
        saved = withChanged(saved, to, { ...done.base!, definition: done.draft });
        this.wrote(id, to, done);
      }
      const inside = order.length === 1 ? heldIn(name ?? order[0]!, saved) : [];
      const also = inside.length ? `, also inside the library's ${inside.join(", ")}` : "";
      const said =
        order.length > 1
          ? "All of them are saved. Every use of them has changed."
          : name !== undefined
            ? `Saved as ${name}. Use it on a dashboard, or go on from here.`
            : order[0] === this.tangram
              ? `Saved. Every use of it has changed${also}.`
              : `${order[0]} is saved. Every use of it has changed${also}.`;
      // Under its new name the page starts over, and says it then.
      if (this.draft) this.message = { text: said };
      else this.nextMessage = said;
    } catch (error) {
      this.message = { error: true, text: messageOf(error) };
    } finally {
      this.busy = false;
    }
  }

  /** Saves one; the result is how it is then, with nothing left to save. */
  private async write(work: Work, id: string, tangrams: Tangrams): Promise<Work> {
    const base = work.base!;
    const draft = isFresh(work) ? { ...work.draft, tangram: id } : work.draft;
    const { revision: from } = base;
    if (!inFile(work)) {
      const revision = await saveTangram(this.hass, written(draft, tangrams), from);
      const kept = { ...base, origin: "studio" as const, file: `Studio: ${id}` };
      return { ...work, draft, base: { ...kept, definition: draft, revision } };
    }
    const text = textOf(work, tangrams)!;
    const said = (parseText(text) as { value: Node }).value;
    const revision = await saveFile(this.hass, id, text, from ?? "", said);
    const now = { text, goodText: text, baseText: text, textError: undefined };
    return { ...work, ...now, base: { ...base, definition: draft, revision } };
  }

  /** Takes in that one is saved; a new one goes on under its name, its undo and all. */
  private wrote(id: string, to: string, work: Work): void {
    if (id === to) sessionStorage.removeItem(draftKey(id));
    else {
      dropFresh(id);
      const named = (draft: Draft): Draft => ({ ...draft, tangram: to });
      work = { ...work, past: work.past.map(named), future: work.future.map(named) };
      this.trail = this.trail.map((step) =>
        step.tangram === id ? { ...step, tangram: to } : step,
      );
    }
    if (id !== this.tangram) {
      this.keep(id, undefined);
      this.keep(to, work);
      this.told();
      return;
    }
    if (id === to) {
      const { base, draft, text, goodText, baseText, textError } = work;
      Object.assign(this, { base, draft, text, goodText, baseText, textError });
      this.opened = base;
      return;
    }
    if (work.variant === undefined) keepSeen(to, work);
    this.draft = undefined;
    this.keep(to, work);
    this.going = { trail: this.trail };
    navigate(`/tangram-studio/${to}`, true);
  }

  private async named(): Promise<void> {
    const { naming, draft } = this;
    if (!naming || !draft || this.busy) return;
    const { id } = naming;
    this.busy = true;
    try {
      if (naming.what === "copy") {
        const whole = without(draft, "extends");
        const copy = naming.follow
          ? written({ ...whole, tangram: id, extends: this.tangram }, this.tangrams)
          : { ...whole, tangram: id };
        await saveTangram(this.hass, copy);
        // The changes are in the copy now.
        sessionStorage.removeItem(draftKey(this.tangram));
        this.naming = undefined;
        this.draft = this.base?.definition as Draft;
        navigate(`/tangram-studio/${id}`);
        return;
      }
      const parts = d.extract(draft, naming.path, id, naming.type);
      if (!parts) {
        this.message = {
          error: true,
          text: "A part with a slot in it, or made for each item of a list, cannot be taken out.",
        };
        return;
      }
      const problem = this.takenOut(parts, id);
      if (problem) {
        this.message = { error: true, text: `It cannot be taken out: ${problem}` };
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

  /** What would be wrong or look different with a part made a tangram, before anything is saved. */
  private takenOut(
    parts: { draft: Draft; definition: Draft; same: Draft },
    id: string,
  ): string | undefined {
    const { tangrams, instance } = this.shown;
    const drawing = (definition: Draft): Tangrams => ({
      ...tangrams,
      [this.tangram]: { ...(tangrams[this.tangram] ?? { file: "" }), definition },
    });
    const before = resolveInstance(instance, drawing(parts.same));
    const both = { ...drawing(parts.draft), [id]: { file: id, definition: parts.definition } };
    const after = resolveInstance(instance, both);
    if (!before.ok) {
      const parsed = definitionSchema.safeParse(parts.definition);
      return parsed.success ? undefined : issues(parsed.error).join("; ");
    }
    if (!after.ok) return after.errors.join("; ");
    return sameValue(before.config, after.config) ? undefined : "the tangram would look different";
  }

  private async askDelete(): Promise<void> {
    const roots = rootsOf(await loadDashboards(this.hass));
    const { tangrams } = this;
    const places: (Usage & { error?: string })[] = usagesOf(this.tangram, roots, tangrams);
    const left = withoutOwn(this.tangram, tangrams);
    if (left) {
      // The standard one may not take what these places give it.
      const entities = Object.keys(this.hass.states);
      const broken = breaks(roots, tangrams, left, entities, this.tangram);
      for (const place of places)
        place.error = broken.find(
          ({ where, url }) => where === place.where && url === place.url,
        )?.error;
    }
    this.asking = { what: "delete", places, standard: left !== undefined };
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
define("tgs-editor-page", EditorPage);

/** What to save: the tangrams by id, and the name of the new one among them. */
interface Storing {
  ids: string[];
  name?: string;
}

/** One line a place, with how many uses it has: three cards on one view are one line. */
function counted<T extends Usage & { error?: string }>(places: T[]): (T & { count: number })[] {
  const lines = new Map<string, T & { count: number }>();
  for (const place of places) {
    const key = [place.where, place.url, place.error].join("\n");
    const seen = lines.get(key);
    if (seen) seen.count++;
    else lines.set(key, { ...place, count: 1 });
  }
  return [...lines.values()];
}
