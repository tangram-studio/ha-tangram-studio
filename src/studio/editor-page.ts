import { html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import { styleMap } from "lit/directives/style-map.js";
import { landing, startDrag, transfer, type DropDetail } from "../editor/drag";
import "../editor/conditions-editor";
import "../editor/features-editor";
import "../editor/rows-from-editor";
import { loadHaEditor } from "../ha/adapters/ha-editors";
import { provideStates } from "../ha/adapters/states-context";
import "../editor/list-param-editor";
import { withDefaults } from "../editor/defaults";
import {
  labelFor,
  paramsForm,
  withTemplates,
  templateTexts,
  fromTemplateTexts,
} from "../editor/forms";
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { same as sameValue } from "../schema/same";
import { COMPONENT_LEVEL, SECTION_CARDS, issues, type ComponentType } from "../schema/components";
import { acceptedTypes, acceptsInWords, definitionSchema, type Param } from "../schema/tangram";
import {
  resolveInstance,
  sourcesIn,
  type RegistryEntry,
  type Sources,
  type Tangrams,
} from "../tangram/resolve";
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
import * as d from "./draft";
import type { Draft, Group, Path, TreeNode } from "./draft";
import {
  after,
  entitiesIn,
  mockedStates,
  mocksOf,
  statesOf,
  type MockAction,
  type Mocks,
} from "./mock";
import { LiveController, liveSwitch } from "./live";
import { Builder, type Dragged } from "./builder";
import { findParent, listFor } from "./builder-model";
import "./export-dialog";
import "./use-dialog";
import "./preview";
import "./states-panel";
import { WIDTHS } from "./widths";
import { baseVariables, lookVariables, modesOf, pageVariables, themesOf } from "./themes";
import {
  addMenu,
  choose,
  docsLink,
  tabs as tabBar,
  iconButton,
  linkStyles,
  menuButton,
  moreMenu,
  note,
  toggle,
  ui,
  type MenuEntry,
} from "./ui";
import { editorStyles } from "./editor-page-styles";
import { EditorInspector } from "./editor-inspector";
import {
  type Change,
  type Selection,
  ICONS,
  MAX_UNDO,
  WIDE,
  MEDIUM,
  OUTSIDE_POPUPS,
  draftKey,
  label,
  eachText,
  same,
  MARK,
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
} from "../tangram/themes";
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
import { diffLines, parseText, patchText } from "./yaml-text";
import { SHOW_TABS, tabsOnPath } from "../components/tabs-model";

/** What the page shows: the tangram being built, or one of its views across the page. */
type View = "build" | "about" | "yaml";
/** Edits one tangram: its outline, its options and parameters, and a live preview. */
class EditorPage extends EditorInspector {
  private readonly studio = new LiveController(this);
  private builder: Builder | undefined;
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

  private past: Draft[] = [];
  private future: Draft[] = [];
  private lastEdit = { key: "", time: 0 };

  static override styles = [ui, linkStyles, editorStyles];

  /** Parts dragged in the structure land here, as one change. */
  readonly dragRoot = true;

  constructor() {
    super();
    this.addEventListener("tgs-drop", (event) => {
      const { from, to } = (event as CustomEvent<DropDetail>).detail;
      // Lists in the options panel belong to the editors there.
      if (!(event.composedPath()[0] as Element | undefined)?.closest?.("nav")) return;
      event.stopPropagation();
      if (!this.draft || this.strays(from, to.slice(0, -1))) return;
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
    this.below = "try";
  }

  /** Whether the Look popover is open. */
  private lookOpen = false;

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("pointerdown", this.outside, true);
    window.addEventListener("beforeunload", this.leaving);
    window.addEventListener("keydown", this.keyed);
    window.addEventListener("resize", this.placeLook);
    window.addEventListener("scroll", this.placeLook, true);
    this.sized.observe(this);
    if (this.haLayout === undefined) {
      void loadHaEditor(this.hass, "hui-card-layout-editor").then((ok) => (this.haLayout = ok));
    }
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("pointerdown", this.outside, true);
    this.sized.disconnect();
    this.builder?.dispose();
    this.builder = undefined;
    this.samplesStates?.dispose();
    this.samplesStates = undefined;
    window.removeEventListener("beforeunload", this.leaving);
    window.removeEventListener("keydown", this.keyed);
    window.removeEventListener("resize", this.placeLook);
    window.removeEventListener("scroll", this.placeLook, true);
  }

  /** Shows the Look popover under its button, inside the window. */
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

  /** A press outside the Look popover closes it. */
  private readonly outside = (event: PointerEvent): void => {
    const look = this.renderRoot.querySelector(".look");
    if (!this.lookOpen || !look || event.composedPath().includes(look)) return;
    // Its selects open their lists outside it.
    if (event.composedPath().some((el) => (el as Element).localName === "ha-select")) return;
    this.lookOpen = false;
    this.requestUpdate();
  };

  private readonly leaving = (event: BeforeUnloadEvent): void => {
    if (this.dirty) event.preventDefault();
  };
  private readonly keyed = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && this.lookOpen) {
      this.lookOpen = false;
      this.requestUpdate();
      (this.renderRoot.querySelector(".look > ha-button") as HTMLElement | null)?.focus();
      return;
    }
    const key = event.key.toLowerCase();
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    if (key === "s") {
      event.preventDefault();
      if (this.editable && this.dirty && !this.textError) void this.save();
      return;
    }
    const redo = key === "y" || (key === "z" && event.shiftKey);
    // A field undoes its own typing, and a dialog is not the draft.
    if ((!redo && key !== "z") || hasOwnUndo(event.composedPath())) return;
    event.preventDefault();
    if (redo) this.step(this.future, this.past);
    else this.step(this.past, this.future);
  };

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.placeLook();
    // A part selected in a tab shows that tab in the preview.
    if (changed.has("selection") && this.selection.kind === "node") {
      const names = tabsOnPath(this.draft?.render, this.selection.path);
      if (names.length) window.dispatchEvent(new CustomEvent(SHOW_TABS, { detail: names }));
    }
    const frame = this.arranging
      ? (this.renderRoot.querySelector(".stage .frame.arranging") as HTMLElement | null)
      : null;
    if (frame && !this.builder) this.builder = new Builder(this.builderHost);
    this.builder?.attach(frame ?? undefined);
    // Try it with's pickers read the made-up states too.
    const samples = this.renderRoot.querySelector(".samples") as HTMLElement | null;
    if (samples !== this.samplesStates?.host) {
      this.samplesStates?.dispose();
      this.samplesStates = samples
        ? { host: samples, ...provideStates(samples, () => this.formHass.states) }
        : undefined;
    } else this.samplesStates?.update();
  }
  private samplesStates?: { host: HTMLElement; update(): void; dispose(): void };

  // --- the visual builder (S11) ----------------------------------------------------------------

  private sourcesMemo?: { on: Node; of: Tangrams; found: Sources };
  private readonly builderHost = {
    tree: () => d.outline(this.draft?.render, this.snapshot.tangrams),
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
    // The parts of a repeat are what the list around it takes.
    const key = d.listOf([...group.key, 0]);
    const holder = d.getAt(this.draft?.render, key.slice(0, -1));
    // A pop-up, a group or a tab holds cards, but not a pop-up or a nav bar.
    const inPopup =
      (isNode(holder) && (holder.type === "popup" || holder.type === "group")) ||
      d.listOf(key.slice(0, -1)).at(-1) === "tabs";
    return acceptedTypes(group.accepts).filter(
      (type) => !(inPopup && OUTSIDE_POPUPS.includes(type)),
    );
  }

  private place(dragged: Dragged, list: Path, index: number): void {
    const { draft } = this;
    if (!draft) return;
    if (dragged.kind === "move") {
      if (this.strays(dragged.from, list)) return;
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

  /** Whether a part cannot go to a list, as it uses the item of a repeat that is not around it. */
  private strays(from: Path, list: Path): boolean {
    const does = d.leavesLoop(this.draft!, from, list);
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
        text: "This card's width is set by a parameter; change it there.",
        error: true,
      };
      return;
    }
    this.edit({
      ...draft,
      render: d.setAt(draft.render, [...card, "grid_options", "columns"], columns),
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
      }
      d.childrenOf(node).forEach(visit);
    };
    visit(tree);
    const kinds = [...SECTION_CARDS, ...(Object.keys(COMPONENT_LEVEL) as ComponentType[])].filter(
      (kind, index, all) => accepted.has(kind) && all.indexOf(kind) === index,
    );
    const ids = choicesIn(tangrams)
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
    // What it extends has changed and it has not: what we changed goes over the new one.
    else if (this.dirty && entry && changed.get("snapshot")) this.rebase(entry, changed);
    // Changed elsewhere, with nothing of ours to lose.
    else if (entry && this.base && !same(entry, this.base) && !this.busy && !this.dirty) {
      this.start(entry);
    }
    this.openVariant();
  }

  /** Takes over what it extends as it is now, or the draft would undo that change when saved. */
  private rebase(entry: RegistryEntry, changed: PropertyValues): void {
    const { base } = this;
    const before = (changed.get("snapshot") as { tangrams: Tangrams }).tangrams;
    if (!base || entry.revision !== base.revision || same(entry, base) || this.busy) return;
    const over = (draft: Draft): Draft => rebased(draft, before, this.snapshot.tangrams) as Draft;
    this.base = entry;
    if (this.draft) this.draft = over(this.draft);
    this.past = this.past.map(over);
    this.future = this.future.map(over);
  }

  /** What the tangram's first use gives it, if it is used. */
  private get first(): ReturnType<typeof firstUse> {
    const on = [this.tangram, this.roots, this.snapshot.tangrams];
    if (!this.firstMemo?.on.every((value, i) => value === on[i]))
      this.firstMemo = { on, use: firstUse(this.tangram, this.roots, this.snapshot.tangrams) };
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
        this.draft = wholeOf(kept.draft, this.snapshot.tangrams).definition as Draft;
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
  protected override get inFile(): boolean {
    return this.base !== undefined && !["studio", "standard"].includes(this.base.origin ?? "");
  }
  private get editable(): boolean {
    const { origin, writable } = this.base ?? {};
    // A standard one nobody has changed is stored from its first saved change on.
    return origin === "studio" || origin === "standard" || writable === true;
  }

  /** What the draft extends, whole; undefined where it extends nothing. */
  private get parent(): Node | undefined {
    return baseOf(this.draft?.extends, this.snapshot.tangrams);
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

  /** Every edit goes through here. Edits of one thing in quick succession are one step to undo. */
  protected override edit(draft: Draft, key = ""): void {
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
        // Only what differs from what it extends, which may be another by the time it is read.
        const own = written(draft, this.snapshot.tangrams);
        const kept = { revision: this.base?.revision, draft: own, text: this.goodText };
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
  protected override get fileText(): string | undefined {
    const { text, draft } = this;
    if (text === undefined || !draft) return undefined;
    if (this.patched?.text !== text || this.patched.draft !== draft) {
      const said = parseText(text);
      const own = written(draft, this.snapshot.tangrams, "value" in said ? said.value : undefined);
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
      const { definition, problem } = wholeOf(parsed.value, this.snapshot.tangrams);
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
  protected override get slots(): Node {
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
    const tangrams = withChanged(this.snapshot.tangrams, this.tangram, entry);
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
      [...Object.keys(this.hass.states), ...made],
      this.variant === undefined ? use?.slots : undefined,
    );
    if (isNode(slots)) instance.slots = { ...(instance.slots as Node), ...slots };
    return instance;
  }
  /**
   * The values "Try it with" now holds. One left empty is kept as empty, so that the first use's
   * value does not come back in its place.
   */
  private tryWith(values: Node): void {
    const empty = Object.keys(this.params).map((name) => [name, undefined]);
    this.samples = { ...Object.fromEntries(empty), ...values };
  }
  /** Without values of parameters that have gone meanwhile. */
  private usable(values: Node): Node {
    return Object.fromEntries(
      Object.entries(values).filter(([name]) => Object.hasOwn(this.params, name)),
    );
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
      return html`<div class="missing">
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
    const tree = d.outline(draft.render, this.snapshot.tangrams);
    const nav = html`<nav aria-label="Structure" @click=${this.picked}>
      ${
        this.layout === "wide"
          ? html`<div class="bar head"><h2 class="grow">Structure</h2></div>`
          : nothing
      }
      ${this.structure(tree)}
    </nav>`;
    const stage = html`<div class="stage">${this.stage()}</div>`;
    const aside = html`<aside aria-label="Options">${this.inspector(tree)}</aside>`;
    const { layout } = this;
    const view = this.viewOf();
    return html`${this.tools()} ${this.messages()} ${this.askDialog()} ${this.nameDialog()}
    ${this.reviewDialog()} ${this.renameDialog()}
    ${
      view !== "build"
        ? html`<div class="view">${this.inspector(tree)}</div>
            ${
              layout === "narrow"
                ? this.switcher(["structure", "preview", "options"], undefined, (one) => {
                    this.pane = one;
                    this.showView("build");
                  })
                : nothing
            }`
        : layout === "wide"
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

  /** Buttons between panes, named after what is selected where that helps. */
  private switcher<T extends "structure" | "preview" | "options">(
    panes: T[],
    current: T | undefined,
    choose: (pane: T) => void,
  ) {
    const icons = {
      structure: "mdi:file-tree-outline",
      preview: "mdi:eye-outline",
      options: "mdi:tune-variant",
    };
    const names = { structure: "Structure", preview: "Preview", options: "Options" };
    return html`<div class="switch" role="group" aria-label="Panes">
      ${panes.map(
        (pane) =>
          html`<button aria-pressed=${pane === current} @click=${() => choose(pane)}>
            <ha-icon icon=${icons[pane]}></ha-icon><span>${names[pane]}</span>
          </button>`,
      )}
    </div>`;
  }

  private tools() {
    const { editable, dirty, busy } = this;
    const toUse = this.instanceWith(this.samples, {}, undefined, true);
    const used = resolveInstance(toUse, this.shown.tangrams);
    const wide = this.layout === "wide";
    const shipped = this.base?.origin === "shipped";
    const plain = plainName(this.tangram);
    const readOnly = shipped
      ? isOriginal(this.tangram, this.snapshot.tangrams)
        ? `${this.tangram} is the original that ${plain} starts from, and stays as it ships. Change ${plain} instead.`
        : `${this.tangram} ships with Tangram Studio and is updated with it, so the Studio does not change it. Duplicate it to make your own.`
      : `${this.base?.file ?? "Its file"} is a link to a file elsewhere, so the Studio does not change it. Try things out here, and keep them by duplicating it.`;
    return html`<div class="bar tools">
      ${
        editable
          ? html`<ha-button
                title="Ctrl+S"
                ?disabled=${!dirty || busy || this.textError !== undefined}
                @click=${() => this.save()}
              >
                Save
              </ha-button>
              <ha-button
                appearance="plain"
                ?disabled=${!dirty || busy}
                @click=${() => this.discard()}
              >
                Discard
              </ha-button>`
          : html`<ha-button @click=${() => this.duplicate()}>Duplicate</ha-button>`
      }
      ${iconButton("mdi:undo", "Undo", () => this.step(this.past, this.future), !this.past.length)}
      ${iconButton(
        "mdi:redo",
        "Redo",
        () => this.step(this.future, this.past),
        !this.future.length,
      )}
      <span class="grow dim" title=${editable ? nothing : readOnly}>
        ${
          editable
            ? dirty
              ? "Not saved"
              : this.base?.origin === "standard"
                ? "Unchanged"
                : "Saved"
            : wide
              ? "Read-only"
              : html`<ha-icon icon="mdi:lock-outline" aria-label="Read-only"></ha-icon>`
        }
      </span>
      ${
        this.layout !== "narrow"
          ? tabBar(
              [
                { value: "build" as const, label: "Build" },
                { value: "about" as const, label: "About and uses" },
                { value: "yaml" as const, label: "YAML" },
              ],
              this.viewOf(),
              (view) => this.showView(view),
            )
          : nothing
      }
      ${
        wide
          ? html`<ha-button
              appearance="plain"
              ?disabled=${dirty}
              title=${dirty ? "Save your changes first" : "The YAML to put it on a dashboard"}
              @click=${() => this.useDialog()}
            >
              <ha-icon slot="start" icon="mdi:view-dashboard-edit-outline"></ha-icon>Use on a
              dashboard
            </ha-button>`
          : iconButton(
              "mdi:view-dashboard-edit-outline",
              dirty ? "Save your changes first" : "Use on a dashboard",
              () => this.useDialog(),
              dirty,
            )
      }
      ${moreMenu(
        [
          ...(this.layout !== "narrow"
            ? []
            : [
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
              ]),
          ...(editable ? [{ value: "copy", label: "Duplicate", icon: "mdi:content-copy" }] : []),
          { value: "export", label: "Export", icon: "mdi:export" },
          ...(editable && this.parent
            ? [
                {
                  value: "back",
                  label: isStandard(this.tangram, this.draft)
                    ? "Back to standard"
                    : `Back to ${String(this.draft?.extends)}`,
                  icon: "mdi:restore",
                  disabled: busy || !this.changes.length,
                },
              ]
            : []),
          ...(editable && this.base?.origin !== "standard"
            ? [
                {
                  value: "rename",
                  label: "Rename",
                  icon: "mdi:rename-outline",
                  disabled: busy || dirty,
                },
              ]
            : []),
          // Without its changes, a standard one is the standard one again: there is nothing to delete.
          ...(editable && !this.inFile && !isStandard(this.tangram, this.draft)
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
          else if (value === "copy") this.duplicate();
          else if (value === "export")
            (this.renderRoot.querySelector("tgs-export-dialog") as { open(): void } | null)?.open();
          else if (value === "rename") this.renaming = { id: this.tangram, update: false };
          else if (value === "back") this.backToParent();
          else if (value === "delete") void this.askDelete();
        },
      )}
      <tgs-export-dialog
        .hass=${this.hass}
        .tangrams=${this.exportable()}
        .tangram=${this.tangram}
      ></tgs-export-dialog>
      <tgs-use-dialog
        .tangram=${this.tangram}
        .level=${String(this.draft?.level ?? "card")}
        .instance=${toUse}
        .made=${used.ok ? entitiesIn(used.config).filter((id) => !this.hass.states[id]) : []}
      ></tgs-use-dialog>
    </div>`;
  }

  private useDialog(): void {
    (this.renderRoot.querySelector("tgs-use-dialog") as { open(): void } | null)?.open();
  }

  private duplicate(): void {
    this.naming = {
      what: "copy",
      path: [],
      type: "",
      id: d.unique(`${plainName(this.tangram)}_copy`, namesIn(this.snapshot.tangrams)),
      follow: this.base?.origin === "shipped" || isStandard(this.tangram, this.draft),
    };
  }

  /** The tangrams to export from: this one as it is on the page, saved or not. */
  private exportable(): Tangrams {
    const tangrams = this.snapshot.tangrams;
    const here = tangrams[this.tangram];
    if (!here || !this.draft) return tangrams;
    return withChanged(tangrams, this.tangram, { ...here, definition: this.draft });
  }

  private messages() {
    const { message, entry } = this;
    const foreign = this.editable && entry?.revision !== this.base?.revision && !this.busy;
    if (!foreign && !message) return nothing;
    return html`<div class="messages">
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
                  ? "The standard tangram of this name takes its place here:"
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
        run: () => void (save ? this.store() : this.delete()),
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
            ? html`<label class="check">
                <ha-checkbox
                  .checked=${naming.follow ?? false}
                  @change=${(event: Event) => {
                    this.naming = {
                      ...naming,
                      follow: (event.target as HTMLInputElement).checked,
                    };
                  }}
                ></ha-checkbox>
                <span
                  >Extend ${this.tangram}: what you do not change in the copy keeps following
                  it.</span
                >
              </label>`
            : nothing
        }`,
      { label: "Create", disabled: this.busy, run: () => void this.named() },
      () => (this.naming = undefined),
      "small",
    );
  }

  private reviewDialog() {
    const { review } = this;
    const lines = review === undefined ? [] : diffLines(this.baseText ?? "", review);
    return this.dialog(
      review !== undefined,
      `Write ${this.base?.file ?? "the file"}?`,
      html`<p>This is what changes in <strong>${this.base?.file}</strong>:</p>
        <pre class="diff">
${lines.map((line) =>
            line === "gap"
              ? html`<span class="dim"> …</span> `
              : html`<span class=${line.kind}>${MARK[line.kind]}${line.text}</span> `,
          )}</pre>`,
      { label: "Write the file", disabled: this.busy, run: () => void this.store() },
      () => (this.review = undefined),
      "large",
    );
  }

  private renameDialog() {
    const { renaming, roots } = this;
    const { tangrams } = this.snapshot;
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
          label="New id"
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
            ? html`<label class="check">
                  <ha-checkbox
                    .checked=${renaming.update}
                    @change=${(event: Event) => {
                      const update = (event.target as HTMLInputElement).checked;
                      this.renaming = { ...renaming, update };
                    }}
                  ></ha-checkbox>
                  <span>Change these tangrams to the new name too.</span>
                </label>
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

  /** A button that stays pressed, with an icon and a label that a narrow preview leaves out. */
  private pressable(label: string, icon: string, pressed: boolean, run: () => void, title: string) {
    return html`<ha-button
      size="s"
      appearance=${pressed ? "filled" : "plain"}
      variant=${pressed ? "brand" : "neutral"}
      aria-pressed=${pressed ? "true" : "false"}
      aria-label=${label}
      title=${title}
      @click=${run}
    >
      <ha-icon slot="start" icon=${icon}></ha-icon><span class="label">${label}</span>
    </ha-button>`;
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
    // What the Studio chose itself, so it is not taken for what someone set.
    const chosen =
      this.variant === undefined
        ? {
            ...this.usable(this.first?.params ?? {}),
            ...this.usable(this.samples),
          }
        : given;
    const picked = (name: string) => given[name] !== undefined && chosen[name] === undefined;
    const helper = ({ name }: { name: string }) =>
      [
        parsed.success ? parsed.data.params?.[name]?.description?.replace(/\.$/, "") : undefined,
        picked(name) ? "Picked for the preview" : undefined,
      ]
        .filter(Boolean)
        .join(". ") || undefined;
    const resolved = resolveInstance(instance, tangrams);
    const entities = resolved.ok ? entitiesIn(resolved.config) : [];
    const mocked = Object.keys(this.mocks).length > 0;
    const below = all.length ? this.below : "states";
    const last = this.played[0];
    const together = this.sideBySide && Object.keys(this.variants).length > 0;
    return html`<div class=${together ? "pinned together" : "pinned"}>
        <div class="bar stage-tools">
          ${this.widthMenu()} ${this.lookMenu()}
          ${
            this.editable
              ? this.pressable(
                  "Arrange",
                  "mdi:cursor-move",
                  this.arranging,
                  () => {
                    // One preview is arranged: every variant at once gives way to the one last shown.
                    this.sideBySide = false;
                    this.arranging = !this.arranging;
                  },
                  "Arrange: a press in the preview selects a card, a double press a part inside it, a drag moves it, the handle on a selected card's edge sets its width",
                )
              : nothing
          }
          ${liveSwitch(this.studio.live, mocked)}
          ${iconButton(
            "mdi:restore",
            "Back to the real states",
            () => (this.copies = {}),
            !Object.keys(this.copies).length || this.studio.live || this.variant !== undefined,
          )}
          <span class="grow"></span>
          ${this.variantMenu()}
        </div>
        ${this.sideBySide && Object.keys(this.variants).length ? this.allVariants(tangrams) : this.single(tangrams, instance)}
        <p
          class="played"
          aria-live="polite"
          title=${this.played.map((action) => `${action.entity ?? ""} ${action.text}`.trim()).join("\n")}
        >
          ${
            last
              ? html`${last.entity ? html`<strong>${last.entity}</strong>` : nothing}
                ${last.text}${last.after || !last.entity ? "" : ", which changes nothing here"}`
              : nothing
          }
        </p>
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
      <div class="below">
        ${tabBar(
          [
            ...(all.length ? [{ value: "try" as const, label: "Try it with" }] : []),
            { value: "states" as const, label: "Entity states" },
          ],
          below,
          (value) => (this.below = value),
        )}
        ${
          below === "try"
            ? html`<div class="samples">
                <ha-form
                  .hass=${this.formHass}
                  .data=${templateTexts(fields, data)}
                  .schema=${withTemplates(fields, data)}
                  .computeLabel=${label}
                  .computeHelper=${helper}
                  @value-changed=${(event: Change) => {
                    event.stopPropagation();
                    this.tryWith(
                      fromTemplateTexts(fields, data, {
                        ...data,
                        ...(event.detail.value as Node),
                      }),
                    );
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
                          this.tryWith({ ...data, [name]: event.detail.value });
                        }}
                      ></tgs-list-param-editor>`,
                )}
              </div>`
            : nothing
        }
        ${
          below === "states"
            ? html`<div class="samples">
                <p class="dim">
                  Only this preview sees these states.
                  ${docsLink("studio/preview/#demo-and-live", "How they work")}
                </p>
                <tgs-states-panel
                  .hass=${this.hass}
                  .entities=${entities}
                  .mocks=${this.mocks}
                  @mocks-changed=${(event: CustomEvent<Mocks>) => (this.mocks = event.detail)}
                ></tgs-states-panel>
              </div>`
            : nothing
        }
      </div>`;
  }

  // --- look and variants -------------------------------------------------------------------------

  private single(tangrams: Tangrams, instance: Node) {
    const arranging = this.arranging && this.editable;
    const parsed = definitionSchema.safeParse(this.draft);
    const missing = parsed.success && !arranging ? d.lacking(parsed.data, instance) : [];
    if (missing.length) {
      return html`<p class="dim center">
        Nothing in this house fits ${missing.join(", ")}: pick one in Try it with to see it.
      </p>`;
    }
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
    return html`<div class="side" style=${styleMap({ "--column": `${this.width + 34}px` })}>
      ${this.variantMemo.shown.map(
        ({ name, instance, mocks }) =>
          html`<figure>
            <figcaption>
              <ha-button
                size="s"
                appearance="plain"
                @click=${() => {
                  this.sideBySide = false;
                  this.showVariant(name);
                }}
              >
                ${name}
              </ha-button>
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

  /** The width the preview is drawn at, and whether changes apply at that width only. */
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
        {
          value: "_only",
          label: "Changes only at this width",
          checked: this.onlyHere,
          apart: true,
        },
      ],
      (value) => {
        if (value === "_only") this.onlyHere = !this.onlyHere;
        else this.width = Number(value) as typeof this.width;
      },
      this.onlyHere ? "mdi:arrow-expand-horizontal" : undefined,
    );
  }

  /** How the previews look: Home Assistant's theme, the tangram theme, and light or dark. */
  private lookMenu() {
    const themes = themesOf(this.hass);
    const viewTheme = this.viewTheme();
    const names = Object.keys(themes.themes ?? {})
      .filter((name) => name !== viewTheme)
      .sort((a, b) => a.localeCompare(b));
    const { dark, modes } = this.shownLook();
    return html`<span class="look">
      <ha-button
        size="s"
        appearance="plain"
        variant="neutral"
        .withCaret=${true}
        aria-haspopup="dialog"
        aria-expanded=${this.lookOpen ? "true" : "false"}
        @click=${() => {
          this.lookOpen = !this.lookOpen;
          this.requestUpdate();
        }}
      >
        <ha-icon
          slot="start"
          icon=${dark ? "mdi:weather-night" : "mdi:white-balance-sunny"}
        ></ha-icon
        >Theme
      </ha-button>
      ${
        this.lookOpen
          ? html`<div class="popover" popover="manual" role="dialog" aria-label="Theme">
              ${choose(
                "Home Assistant theme",
                this.look.theme ?? "",
                [
                  {
                    value: "",
                    label: viewTheme ? `Its views' theme: ${viewTheme}` : "This page's theme",
                  },
                  ...(viewTheme ? [{ value: "_page", label: "This page's theme" }] : []),
                  { value: "default", label: "Home Assistant" },
                  ...names.map((name) => ({ value: name, label: name })),
                ],
                (value) => (this.look = { ...this.look, theme: value === "" ? undefined : value }),
              )}
              ${this.tangramThemes()}
              <div class="modes">
                <div class="bar" role="group" aria-label="Mode">
                  ${(["light", "dark"] as const).map(
                    (mode) =>
                      html`<span
                        title=${modes.includes(mode) ? "" : "This theme has no " + mode + " mode"}
                        >${toggle(
                          mode === "dark" ? "Dark" : "Light",
                          dark === (mode === "dark"),
                          () => (this.look = { ...this.look, dark: mode === "dark" }),
                          undefined,
                          !modes.includes(mode),
                        )}</span
                      >`,
                  )}
                </div>
                ${this.lookAddOns()}
              </div>
            </div>`
          : nothing
      }
    </span>`;
  }

  /** Which look the previews show: the one used everywhere unless another is chosen. */
  private tangramThemes() {
    const themes = this.snapshot.themes ?? {};
    const global = globalThemes(this.snapshot);
    const label = (id: string) => themeLabel(themes, id);
    return choose(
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

  /** Which add-ons go on top, beside light and dark: those on everywhere unless others are chosen. */
  private lookAddOns() {
    const themes = this.snapshot.themes ?? {};
    const addOns = themeIds(themes).filter((id) => isAddOn(themes[id]));
    if (!addOns.length) return nothing;
    const on = this.look.addOns ?? globalThemes(this.snapshot).addOns;
    return html`<div class="bar add-ons" role="group" aria-label="Add-ons">
      ${addOns.map((id) =>
        toggle(themeLabel(themes, id), on.includes(id), () => {
          this.look = {
            ...this.look,
            addOns: on.includes(id) ? on.filter((one) => one !== id) : [...on, id],
          };
        }),
      )}
    </div>`;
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
    this.samples = isNode(variant?.params) ? variant.params : {};
    this.mocks = isNode(variant?.states) ? mocksOf(variant.states, this.hass.states) : {};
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
    this.edit(draft);
    this.showVariant(undefined);
  }

  /** The variant shown, with what can be done with variants. */
  private variantMenu() {
    const names = Object.keys(this.variants);
    const current = this.variantOf(this.variant);
    const changed =
      current !== undefined &&
      JSON.stringify(this.asVariant(current.description)) !== JSON.stringify(current);
    const naming = this.namingVariant;
    const editing = this.editable && !this.sideBySide;
    const entries: MenuEntry[] = [
      {
        value: "_as",
        label: "No variant",
        checked: this.variant === undefined && !this.sideBySide,
      },
      ...names.map((name) => ({
        value: `_v:${name}`,
        label: name,
        checked: this.variant === name && !this.sideBySide,
      })),
      ...(names.length
        ? [{ value: "_all", label: "All at once", checked: this.sideBySide, apart: true }]
        : []),
      ...(editing
        ? [
            {
              value: "_keep",
              label: "Add a variant…",
              icon: "mdi:plus",
              apart: true,
            },
            ...(changed
              ? [{ value: "_update", label: `Update ${this.variant}`, icon: "mdi:content-save" }]
              : []),
            ...(this.variant !== undefined
              ? [
                  {
                    value: "_drop",
                    label: `Remove ${this.variant}`,
                    icon: "mdi:delete-outline",
                    danger: true,
                  },
                ]
              : []),
          ]
        : []),
    ];
    const text = this.sideBySide ? "All at once" : (this.variant ?? "No variant");
    return html`${menuButton("Variant", text, 160, entries, (value) => {
      if (value === "_as" || value.startsWith("_v:")) this.sideBySide = false;
      if (value === "_as") this.showVariant(undefined);
      else if (value.startsWith("_v:")) this.showVariant(value.slice(3));
      else if (value === "_all") {
        this.sideBySide = !this.sideBySide;
        this.arranging = false;
      } else if (value === "_keep") this.namingVariant = "";
      else if (value === "_update") this.keepVariant(this.variant!);
      else if (value === "_drop") this.dropVariant(this.variant!);
    })}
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
  private formMemo?: { on: unknown[]; hass: Hass };
  /** Home Assistant with the made-up states, so a picker knows an entity only a variant has. */
  private get formHass(): Hass {
    const on = [this.hass, this.mocks];
    if (!this.formMemo?.on.every((value, i) => value === on[i]))
      this.formMemo = {
        on,
        hass: Object.keys(this.mocks).length
          ? { ...this.hass, states: mockedStates(this.hass.states, this.mocks) }
          : this.hass,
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

  private structure(tree: TreeNode) {
    const current = this.selection;
    const entry = (selection: Selection, icon: string, text: string, note: string, need: boolean) =>
      html`<button
        class="item"
        aria-current=${JSON.stringify(selection) === JSON.stringify(current)}
        aria-label=${`${text}, ${note}${need ? ", required" : ""}`}
        title=${`${text}: ${note}${need ? ", required" : ""}`}
        @click=${() => (this.selection = selection)}
      >
        <ha-icon icon=${icon}></ha-icon><span class="name">${text}</span
        ><span class="dim kind">${note}</span
        >${need ? html`<span class="need required">· required</span>` : nothing}
      </button>`;
    const used = (uses: Path[], kind: string) => (uses.length ? kind : "not used");
    // Whether each use has to give it: a default stands in for what is left out. Most are optional,
    // so only the required ones say so.
    const need = (what: unknown) =>
      isNode(what) && what.required === true && what.default === undefined;
    return html`<h2 class="small">Component</h2>
      ${this.branch(tree)}
      <h2 class="small bar">
        Parameters
        <ha-button size="s" appearance="plain" @click=${() => this.addParam()}>
          <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add
        </ha-button>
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
          used(d.usesOfParam(this.draft!, name), isNode(param) ? String(param.type) : ""),
          need(param),
        ),
      )}
      ${Object.keys(this.slots).length ? html`<h2 class="small">Slots</h2>` : nothing}
      ${Object.entries(this.slots).map(([name, slot]) =>
        entry(
          { kind: "slot", name },
          ICONS.slot!,
          name,
          used(d.usesOfSlot(this.draft!, name), isNode(slot) ? acceptsInWords(slot.accepts) : ""),
          need(slot),
        ),
      )}
      ${this.changed()}`;
  }

  /** What this tangram says otherwise than the one it extends, each with a way back. */
  private changed() {
    const { draft, parent } = this;
    if (!draft || !parent) return nothing;
    const { changes } = this;
    const from = isStandard(this.tangram, draft) ? "the standard" : String(draft.extends);
    const WHAT = {
      render: "option",
      params: "parameter",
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
          <div class="group">
            <span class="grow">${labelFor(group.label)}</span>${this.adder(group)}
          </div>
          <div .dragList=${{ path: group.key, kind: group.accepts }}>
            ${group.items.map(
              (child) =>
                html`<div data-drag-item data-drag-label=${this.titleOf(child)}>
                  ${this.branch(child)}
                </div>`,
            )}
          </div>
        </div>`,
    )}
    ${item.inner ? html`<div class="children">${this.branch(item.inner)}</div>` : nothing}`;
  }

  protected override stepOf(item: TreeNode): string {
    const { kind, type, node, path } = item;
    if (kind !== "component" || !isNode(node)) return this.titleOf(item);
    const at = path.at(-1);
    return typeof at === "number" ? `${labelFor(type)} ${at + 1}` : labelFor(type);
  }

  protected override titleOf({ kind, type, node, path }: TreeNode): string {
    if (kind === "slot") return `Slot: ${type}`;
    if (kind === "if" && isNode(node)) {
      return `If ${this.conditionText(node.$if, path)}`;
    }
    if ((kind === "each" || kind === "find") && isNode(node)) {
      const list = d.itemOf(d.sourceOf(node)) ?? String(d.sourceOf(node));
      return `${kind === "find" ? "The" : "For each"} ${d.loopName(node)} in ${list}`;
    }
    if (!isNode(node)) return "Something else";
    if (kind === "tangram") {
      const by = d.paramOf(node.tangram) ?? d.itemOf(node.tangram);
      return by ? `Tangram set by ${by}` : (stringOf(node.tangram) ?? "Tangram");
    }
    if (type === "ha_card" && isNode(node.card)) {
      const heading = stringOf(this.shownOf(node.card.heading, path));
      return `${String(node.card.type)}${heading ? `: ${heading}` : ""}`;
    }
    // One that each item gives is not any one of them.
    const each = d.itemOf(node.entity);
    if (each !== undefined && !stringOf(node.name)) return `${labelFor(type)}: ${eachText(each)}`;
    const entity = this.shownOf(node.entity, path);
    const text =
      stringOf(node.name) ||
      (isNode(node.title) ? stringOf(node.title.text) : "") ||
      (typeof entity === "string"
        ? stringOf(this.hass.states[entity]?.attributes.friendly_name) || entity
        : "") ||
      // An icon alone, as a sub-button often is: by its picture, "Sub button: fan speed 1".
      stringOf(this.shownOf(node.icon, path))
        .replace(/^[a-z]+:/, "")
        .replaceAll("-", " ");
    return text ? `${labelFor(type)}: ${text}` : labelFor(type);
  }

  /** The kinds of part and the tangrams that a list takes, as a menu has them. */
  private partsFor(group: Group) {
    const level = d.levelOf(this.draft?.render, this.snapshot.tangrams);
    const ids = choicesIn(this.snapshot.tangrams)
      .filter((id) => id !== this.tangram)
      .filter((id) => d.fits(id, group.accepts, level, this.snapshot.tangrams))
      .sort();
    return [
      ...this.kindsFor(group).map((kind) => ({
        value: `new:${kind}`,
        label: labelFor(kind),
        icon: ICONS[kind],
      })),
      ...ids.map((id) => ({ value: `tangram:${id}`, label: id, icon: ICONS.tangram })),
    ];
  }

  /** What can be put into a list of the component. */
  private adder(group: Group) {
    return addMenu(
      `Add to ${labelFor(group.label)}`,
      [
        ...this.partsFor(group),
        { value: "slot:", label: "Slot, filled in by each use", icon: ICONS.slot },
        { value: "each:", label: "Repeat, for each item of a list", icon: ICONS.each },
        { value: "if:", label: "Only if a parameter is given", icon: ICONS.if },
      ],
      (picked) => {
        const [what, value = ""] = picked.split(":");
        if (what) this.add(group, what, value);
      },
    );
  }

  protected override replacer(tree: TreeNode, item: TreeNode) {
    const key = d.listOf(item.path);
    const group = findParent(tree, key)?.groups.find((one) => sameValue(one.key, key));
    if (!group) return nothing;
    return moreMenu(
      this.partsFor(group),
      (picked) => {
        const [what, value = ""] = picked.split(":");
        const node = this.starting(what!, value);
        const old = d.getAt(this.draft?.render, item.path);
        // What stands for each item still does, and its place in a section stays.
        if (isNode(old) && old.grid_options !== undefined) node.grid_options = old.grid_options;
        const draft = {
          ...this.draft,
          render: d.setAt(this.draft?.render, item.path, node),
        };
        this.edit(d.ofItsLoop(draft, item.path, this.snapshot.tangrams));
      },
      "Put another part here",
      "mdi:swap-horizontal",
    );
  }

  /** A new part, or an instance of a tangram. */
  private starting(what: string, value: string): Node {
    return what === "tangram"
      ? this.newInstance(value)
      : d.starter(value, value === "sub_button" ? undefined : this.anEntity(value));
  }

  private add(group: Group, what: string, value: string): void {
    const { draft } = this;
    if (!draft) return;
    const items = d.getAt(draft.render, group.key);
    const path = [...group.key, Array.isArray(items) ? items.length : 0];
    if (what === "slot") this.edit(d.addSlot(draft, group.key, group.accepts));
    else if (what === "each" || what === "if") {
      const kinds = this.kindsFor(group);
      const kind = group.implied ?? (kinds.includes("button") ? "button" : kinds[0]!);
      const added = d.insert(draft, group.key, this.starting("new", kind));
      if (what === "if") {
        const name = d.conditionsOf(added)[0];
        const made = name === undefined ? d.addSwitch(added, kind) : { draft: added, name };
        this.edit(d.showIf(made.draft, path, made.name));
      } else {
        const list = d.listsAt(added, path)[0];
        if (list === undefined) this.repeatOverNew(path, undefined, added);
        else this.edit(d.repeat(added, path, list, this.snapshot.tangrams));
      }
    } else this.edit(d.insert(draft, group.key, this.starting(what, value)));
    this.selection = { kind: "node", path };
  }

  protected override someEntities(like: string | undefined): string[] {
    const first = like ?? this.anEntity("button");
    if (first === undefined) return [];
    const domain = `${first.split(".")[0]}.`;
    const other = Object.keys(this.hass.states).find((id) => id.startsWith(domain) && id !== first);
    return other === undefined ? [first] : [first, other];
  }

  protected override anEntity(type: string): string | undefined {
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
        this.tangram,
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
      if (text === undefined && isStandard(this.tangram, draft) && !this.changes.length) {
        // Nothing differs any more: what was stored goes, and it is the standard one again.
        if (from !== undefined) await deleteTangram(this.hass, this.tangram, from);
        this.base = { file: `Standard: ${this.tangram}`, origin: "standard", definition: draft };
        sessionStorage.removeItem(draftKey(this.tangram));
        this.message = { text: "It is the standard one again, everywhere it is used." };
        return;
      }
      const own = written(draft, this.snapshot.tangrams);
      const revision =
        text === undefined
          ? await saveTangram(this.hass, own, from)
          : await saveFile(
              this.hass,
              this.tangram,
              text,
              from ?? "",
              (parseText(text) as { value: Node }).value,
            );
      this.base = {
        ...this.base!,
        ...(text === undefined && { origin: "studio", file: `Studio: ${this.tangram}` }),
        definition: draft,
        revision,
      };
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
        const whole = without(draft, "extends");
        const copy = naming.follow
          ? written({ ...whole, tangram: id, extends: this.tangram }, this.snapshot.tangrams)
          : { ...whole, tangram: id };
        await saveTangram(this.hass, copy);
        // The changes are in the copy now.
        sessionStorage.removeItem(draftKey(this.tangram));
        this.naming = undefined;
        this.draft = this.base?.definition as Draft;
        navigate(`/tangram-studio/${id}`);
        return;
      }
      const parts = d.extract(draft, naming.path, id, naming.type, this.snapshot.tangrams);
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
  private takenOut(parts: { draft: Draft; definition: Draft }, id: string): string | undefined {
    const { tangrams, instance } = this.shown;
    const before = resolveInstance(instance, tangrams);
    const both: Tangrams = {
      ...tangrams,
      [this.tangram]: { ...tangrams[this.tangram]!, definition: parts.draft },
      [id]: { file: id, definition: parts.definition },
    };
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
    const { tangrams } = this.snapshot;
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
customElements.define("tgs-editor-page", EditorPage);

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
