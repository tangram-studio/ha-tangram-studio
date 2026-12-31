import { define } from "../define";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { styleMap } from "lit/directives/style-map.js";
import type { Hass } from "../ha/types";
import { likely } from "../ha/likely";
import { labelFor } from "../editor/forms";
import { ICONS, kindName, kindsInWords, nounOf } from "../editor/parts-model";
import { isNode, type Node } from "../schema/check";
import { definitionSchema } from "../schema/tangram";
import { extendsOf, isRetired, offeredIn, plainName } from "../tangram/extend";
import { retiredIn } from "../tangram/history";
import type { Snapshot } from "../tangram/registry-client";
import { idOf, resolveInstance, type RegistryEntry } from "../tangram/resolve";
import { DEFAULT_LOOK } from "../tangram/theme-order";
import { globalThemes, readTheme, themeLayer, variablesOf } from "../tangram/themes";
import { marked, rank, type Found, type Kind, type Texts } from "./catalog";
import { deleteTangram, messageOf, navigate, saveTangram } from "./backend";
import { sampleInstance, typeDrawn } from "./draft";
import { typeWord } from "./editor-helpers";
import { after, entitiesIn, mocksOf, type MockAction, type Mocks } from "./mock";
import "./preview";
import "./export-dialog";
import "./use-dialog";
import { openAsking } from "./pending";
import { ask } from "./dialog";
import { changedIds, freshIds, openFresh } from "./fresh";
import { panes } from "./panes";
import {
  Fitter,
  menuButton,
  moreMenu,
  note,
  retiredNote,
  searchBox,
  toggle,
  ui,
  type MenuEntry,
} from "./ui";
import { levelOf } from "../tangram/level";
import { GROUPS, groupOf, originOf, toUse, type Group } from "./levels";
import type { Advice } from "./reuse";
import { addToYours, nameToUse, shelved, usesOf, yoursIn, yoursOf } from "./library";
import { sampleOf, tileStyles, type Sample } from "./tangram-tile";
import { surroundings } from "./theme-sample";
import { themesOf } from "./themes";
import { namesOfTangram } from "./named";
import { extendersOf, firstUse, namesIn, type Instance, type Root } from "./usage";
import { literalOf, usesList, usesStyles, valueWords } from "./uses";
import { lastChosen, recall, remember, rememberChosen } from "./remembered";

/** Yours, and the library to add from: one chosen on the right is shown on the left. */
class ListPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    roots: { attribute: false },
    advice: { attribute: false },
    search: { state: true },
    only: { state: true },
    side: { state: true },
    busy: { state: true },
    picked: { state: true },
    shot: { state: true },
    whole: { state: true },
    dark: { state: true },
    place: { state: true },
    states: { state: true },
    tidying: { state: true },
    problem: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  declare roots: Root[] | undefined;
  /** What repeats on the dashboards and among the tangrams; undefined until they are read. */
  declare advice: Advice[] | undefined;
  declare search: string;
  /** The one group shown, or all of them. */
  declare only: Group | "";
  /** What is listed; undefined until it is known where tangrams are used. */
  declare side: Side | undefined;
  declare busy: boolean;
  /** The tangram chosen last, which may be gone since. */
  declare picked: string | undefined;
  /** The variant the chosen one is previewed as; none for as it is used. */
  declare shot: string | undefined;
  /** The previews' mode; undefined follows the page. */
  declare dark: boolean | undefined;
  /** Whether a tall one is shown whole. */
  declare whole: boolean;
  /** The use it is previewed as, when one was asked for. */
  declare place: Instance | undefined;
  /** The preview's made-up states, once presses have changed them. */
  declare states: Mocks | undefined;
  /** Whether what repeats is listed. */
  declare tidying: boolean;
  declare problem: string | undefined;

  /** The same instances for as long as the tangrams and where they are used are the same. */
  private samples = new WeakMap<RegistryEntry, Sample & { roots: Root[] | undefined }>();
  private shots = new WeakMap<RegistryEntry, { roots: unknown; shots: Shot[] }>();

  static override styles = [
    ui,
    panes,
    tileStyles,
    usesStyles,
    css`
      .search {
        display: flex;
        margin-bottom: 4px;
      }
      .search > .find {
        flex: 1;
      }
      .look {
        padding-top: 0;
      }
      .modes {
        display: flex;
        align-items: center;
        gap: 4px;
        min-height: 40px;
      }
      .modes > ha-dropdown > ha-button {
        margin-inline-start: -12px;
      }
      /* As wide as the pane, so that the other mode's colours go to its edges. */
      .shown {
        margin-inline: -24px;
        padding: 12px 24px;
      }
      /* A tall one shows its top, so that what there is to know stays in sight; all of it on a press. */
      .shown.capped {
        max-height: 420px;
        overflow: hidden;
      }
      .shown.capped[cut] {
        mask-image: linear-gradient(#000 80%, transparent);
      }
      .whole {
        display: none;
      }
      .shown[cut] + .whole {
        display: block;
      }
      @media (max-width: 900px) {
        .shown {
          margin-inline: -16px;
          padding-inline: 16px;
        }
        .shown.capped {
          max-height: 240px;
        }
      }
      .levels,
      .sides {
        margin-inline-start: -12px;
      }
      h2.kind {
        margin: 16px 0 4px;
      }
      .count {
        margin-inline-start: 4px;
        font-size: 12px;
        font-weight: 400;
        color: var(--secondary-text-color);
      }
      /* Chosen: an outline outside the border, so nothing inside moves. */
      .tile.open {
        border-color: var(--primary-color);
        box-shadow: 0 0 0 1px var(--primary-color);
      }
      .drawn > .waiting {
        position: absolute;
        inset: 50% 12px auto;
        transform: translateY(-50%);
      }
      .uses {
        font-size: 12px;
        line-height: 16px;
      }
      h3.shelf {
        margin: 12px 0 0;
      }
      mark {
        background: none;
        color: var(--tgs-link-color);
        font-weight: 700;
      }
      .empty {
        display: grid;
        justify-items: center;
        gap: 12px;
        margin: 32px auto;
        text-align: center;
      }
      .empty > ha-icon {
        --mdc-icon-size: 48px;
        color: var(--secondary-text-color);
      }
      .empty > p {
        margin: 0;
      }
      .repeat {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 12px 0;
        border-bottom: 1px solid var(--divider-color);
      }
      /* What there is to know: a line for each input, slot and tangram in it. */
      .facts {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .facts > li {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 44px;
        padding: 4px 0;
        border-bottom: 1px solid var(--divider-color);
        --mdc-icon-size: 20px;
      }
      .facts > li > ha-icon {
        flex: none;
        color: var(--secondary-text-color);
      }
      .facts .words > .dim {
        white-space: normal;
      }
      .tags {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 8px;
      }
      .link {
        color: var(--tgs-link-color);
        text-decoration: underline;
      }
      p.about {
        margin-top: 12px;
        font-size: 14px;
      }
      /* Until the dashboards are read, and with them what to draw it with: nothing for the moment
         that usually takes, then a card's faint outline, which stays as it is. */
      .waiting {
        height: 56px;
        border-radius: 12px;
        background: var(--divider-color);
        opacity: 0.4;
        animation: appear 1s ease-out 1.2s backwards;
      }
      .waiting.tall {
        height: 174px;
      }
      @keyframes appear {
        from {
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .waiting {
          animation: none;
        }
      }
      /* Where there is no room for its words, the button is its plus. */
      @container (max-width: 480px) {
        .new .label {
          display: none;
        }
        .new ha-icon {
          margin: 0;
        }
      }
      ha-alert ul {
        margin: 0;
        padding-inline-start: 16px;
      }
      strong {
        font-weight: 500;
        overflow-wrap: anywhere;
      }
    `,
  ];

  constructor() {
    super();
    this.search = "";
    this.only = remembered();
    this.picked = lastChosen();
    this.whole = false;
    this.tidying = false;
    this.busy = false;
  }

  /** Makes each drawing small enough to fit its tile. */
  private readonly fitter = new Fitter();
  protected override updated(): void {
    this.fitter.watch(this.renderRoot);
    const drawn = this.renderRoot.querySelector(".shown > *");
    if (drawn === this.measured) return;
    this.tall.disconnect();
    this.measured = drawn;
    if (drawn) this.tall.observe(drawn);
  }
  private measured: Element | null = null;
  /** Says when the chosen one is taller than what is shown of it. */
  private readonly tall = new ResizeObserver(([entry]) => {
    const stage = entry!.target.parentElement;
    const most = window.matchMedia("(max-width: 900px)").matches ? 240 : 420;
    stage?.toggleAttribute("cut", (entry!.target as HTMLElement).offsetHeight + 24 > most);
  });
  override connectedCallback(): void {
    super.connectedCallback();
    this.requestUpdate();
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.fitter.stop();
    this.tall.disconnect();
    this.measured = null;
  }

  protected override firstUpdated(): void {
    this.show();
  }

  /** What is shown of the list, in its order. */
  private order: Found[] = [];
  private groups: { group: Group; title: string; many: number }[] = [];
  private loose = false;

  protected override willUpdate(changed: PropertyValues): void {
    const { tangrams } = this.snapshot;
    this.mine = yoursIn(tangrams, this.roots);
    const { mine } = this;
    // The library is shown as it ships, whatever yours made from it look like.
    const { yours, library } = shelved(
      Object.keys(tangrams)
        .filter((id) => mine.has(id) || (this.shipped(id) && !isRetired(id, tangrams)))
        .sort()
        .map((id) => ({ id })),
      mine,
    );
    const shelf = library.flatMap(({ of }) => of);
    if (this.side === undefined) {
      if (this.picked && this.shipped(this.picked)) this.side = "library";
      else if (this.picked && mine.has(this.picked)) this.side = "yours";
      else if (yours.length) this.side = "yours";
      // One used on a dashboard may still be found to be yours.
      else if (this.roots) this.side = "library";
    }
    this.many = { yours: yours.length, library: shelf.length };
    const groupsOf = new Map(
      yours.map(({ id }) => [id, groupOf(tangrams[id]!.definition, tangrams)]),
    );
    this.groups = GROUPS.map((one) => ({
      ...one,
      many: yours.filter(({ id }) => groupsOf.get(id) === one.group).length,
    })).filter(({ many }) => many);
    this.loose = false;
    this.changed = new Set(changedIds(this.snapshot.tangrams));
    this.unsaved = freshIds().filter((id) => !Object.hasOwn(this.snapshot.tangrams, id));
    if (this.search.trim()) {
      const texts = [...yours, ...shelf].map(({ id }) => this.texts(id));
      let found = rank(this.search, texts);
      if (!found.length) {
        found = rank(this.search, texts, true);
        this.loose = found.length > 0;
      }
      this.order = [
        ...found.filter(({ id }) => mine.has(id)),
        ...found.filter(({ id }) => !mine.has(id)),
      ];
      // What is looked for is shown as it is typed: the best of what was found.
      if (changed.has("search") && found.length) this.choose(found[0]!.id);
      return;
    }
    const only = this.groups.some(({ group }) => group === this.only) ? this.only : "";
    this.order =
      this.side === "library"
        ? shelf
        : yours.filter(({ id }) => !only || groupsOf.get(id) === only);
    // One used on a dashboard is not known to be yours until those are read.
    const all = this.side === "library" ? shelf : yours;
    if (this.side && this.roots && !all.some(({ id }) => id === this.picked))
      this.choose(this.order[0]?.id, false);
  }
  /** Those with changes that are not saved. */
  private changed: ReadonlySet<string> = new Set();
  /** New ones that are not saved. */
  private unsaved: string[] = [];
  private many = { yours: 0, library: 0 };
  /** Yours, by id. */
  private mine: ReadonlySet<string> = new Set();

  private shipped(id: string): boolean {
    return this.snapshot.tangrams[id]?.origin === "shipped";
  }
  /** What one is called here: the library's by the name that it is used by. */
  private called(id: string): string {
    return this.shipped(id) ? plainName(id) : id;
  }

  /** Lists yours or the library, with the first of it chosen. */
  private turn(side: Side): void {
    this.search = "";
    if (side === this.side) return;
    this.side = side;
    this.picked = undefined;
    void this.updateComplete.then(() => {
      this.renderRoot.querySelector("aside > .scroll")?.scrollTo({ top: 0 });
      if (this.picked) rememberChosen(this.picked);
    });
  }

  /** Shows a tangram on the left. */
  private choose(id: string | undefined, keep = true): void {
    if (id === this.picked) return;
    this.picked = id;
    if (id !== undefined) this.side = this.shipped(id) ? "library" : "yours";
    this.whole = false;
    this.see({});
    this.renderRoot?.querySelector(".look")?.scrollTo({ top: 0 });
    if (id !== undefined && keep) rememberChosen(id);
  }

  /** Previews the chosen one as a variant or as a use has it; as neither, as it is used first. */
  private see({ shot, place }: { shot?: string | undefined; place?: Instance }): void {
    this.shot = shot;
    this.place = place;
    this.states = undefined;
  }

  /** Brings the chosen tile into sight, and to the keyboard. */
  private show(focus?: boolean): void {
    const tile = this.renderRoot.querySelector<HTMLElement>(".tile.open");
    tile?.scrollIntoView({ block: focus === undefined ? "center" : "nearest" });
    if (focus) tile?.querySelector<HTMLElement>(".name")?.focus({ preventScroll: true });
  }

  /** The tile above or below another, as they stand on the page. */
  private beside(id: string | undefined, down: boolean): string | undefined {
    const all = [...this.renderRoot.querySelectorAll<HTMLElement>(".tile")].map((tile) => ({
      id: tile.querySelector<HTMLElement>(".name")!.dataset.id!,
      box: tile.getBoundingClientRect(),
    }));
    const from = all.find((one) => one.id === id)?.box;
    if (!from) return all[0]?.id;
    const rows = all.filter(({ box }) => (down ? box.top > from.top + 1 : box.top < from.top - 1));
    const next = down ? rows[0]?.box.top : rows.at(-1)?.box.top;
    const away = ({ box }: { box: DOMRect }) => Math.abs(box.left - from.left);
    return rows
      .filter(({ box }) => Math.abs(box.top - next!) <= 1)
      .sort((a, b) => away(a) - away(b))[0]?.id;
  }

  /** The arrow keys go through the tiles, up and down from the search too; Enter opens the chosen. */
  private async keyed(event: KeyboardEvent, inList: boolean): Promise<void> {
    const { key } = event;
    const at = this.order.findIndex(({ id }) => id === this.picked);
    const step = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: this.order.length - 1 }[
      key
    ];
    const upDown = key === "ArrowDown" || key === "ArrowUp";
    const to = upDown
      ? this.beside(this.picked, key === "ArrowDown")
      : inList && step !== undefined
        ? this.order[step]?.id
        : undefined;
    if (upDown || (inList && step !== undefined)) event.preventDefault();
    if (to !== undefined) {
      this.choose(to);
      await this.updateComplete;
      this.show(inList);
    } else if (key === "Enter" && at >= 0 && (inList || this.search.trim())) {
      event.preventDefault();
      this.edit();
    }
  }

  private edit(): void {
    if (this.picked) navigate(`/tangram-studio/${this.picked}`);
  }

  /** Cards and tangrams that one tangram with inputs would do for, each a press away from it. */
  private repeats() {
    const advice = this.advice ?? [];
    return html`<ha-dialog
      .open=${this.tidying}
      .headerTitle=${"Repeated cards"}
      width="medium"
      @closed=${(event: Event) => {
        if (event.target === event.currentTarget) this.tidying = false;
      }}
    >
      ${advice.map(
        ({ message, places, joined }) =>
          html`<div class="repeat">
            <div class="grow">
              ${message}
              <div class="dim">${places.join(" · ")}</div>
            </div>
            <ha-button
              appearance="plain"
              @click=${() => {
                this.tidying = false;
                openFresh(namesIn(this.snapshot.tangrams), {
                  ...joined,
                  touched: true,
                  message: "One tangram for all of them. Save it, and use it in their place.",
                });
              }}
              >Make it one tangram</ha-button
            >
          </div>`,
      )}
      <ha-dialog-footer slot="footer">
        <ha-button slot="primaryAction" appearance="plain" @click=${() => (this.tidying = false)}
          >Close</ha-button
        >
      </ha-dialog-footer>
    </ha-dialog>`;
  }

  override render() {
    const { errors, shadowed = {} } = this.snapshot;
    const id = this.picked;
    const entry = id === undefined ? undefined : this.snapshot.tangrams[id];
    return html`${this.look(id, entry)}
      <aside aria-label="Tangrams">
        <div class="top">
          <div class="grow bar sides" role="group" aria-label="Show">
            ${(["yours", "library"] as const).map((side) =>
              toggle(
                `${side === "yours" ? "Yours" : "Library"} ${this.many[side]}`,
                this.side === side && !this.search.trim(),
                () => this.turn(side),
              ),
            )}
          </div>
          ${this.making()}
        </div>
        <div class="notes">
          ${
            errors.length
              ? note(
                  "error",
                  html`<ul>
                      ${errors.map(
                        ({ file, message, tangram }) =>
                          html`<li>
                            ${
                              tangram && this.mine.has(tangram)
                                ? html`<button class="link" @click=${() => this.choose(tangram)}>
                                    ${file}
                                  </button>`
                                : html`<strong>${file}</strong>`
                            }:
                            ${message}
                          </li>`,
                      )}
                    </ul>
                    ${Object.entries(shadowed).map(
                      ([one, copy]) =>
                        html`<ha-button
                          variant="danger"
                          appearance="plain"
                          @click=${() => this.drop(one, copy)}
                        >
                          Delete the Studio's copy of ${one}
                        </ha-button>`,
                    )}`,
                )
              : nothing
          }
          ${this.problem ? note("error", this.problem) : nothing}
        </div>
        <div class="search" @keydown=${(event: KeyboardEvent) => void this.keyed(event, false)}>
          ${searchBox("Find by name, room or entity", this.search, (text) => (this.search = text))}
        </div>
        <div class="scroll">${this.list()}</div>
      </aside>
      ${this.repeats()} ${this.dialogs()}`;
  }

  /** The heading: what is chosen, and what is done with it. */
  private top(id: string | undefined, entry: RegistryEntry | undefined) {
    if (!id || !entry) return html`<div class="top"><h2>Tangrams</h2></div>`;
    const about = this.said(id, entry);
    const url = `/tangram-studio/${id}`;
    const name = this.called(id);
    return html`<div class="top">
      <div class="grow">
        <h2 title=${name}>${name}</h2>
        <div class="dim" title=${about}>${about}</div>
      </div>
      ${
        // What can be done about one that cannot be put together is said with its error.
        entry.problem
          ? nothing
          : moreMenu(this.actions(id, entry), (what) => void this.act(id, what), `More for ${name}`)
      }
      ${
        this.shipped(id)
          ? this.adding(id)
          : entry.problem
            ? nothing
            : html`<ha-button
                class="edit"
                href=${url}
                @click=${(event: MouseEvent) => {
                  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                  event.preventDefault();
                  this.edit();
                }}
                >Edit</ha-button
              >`
      }
    </div>`;
  }

  /** What the library's are for: a press makes one yours, and it is there from then on. */
  private adding(id: string) {
    const own = yoursOf(id, this.snapshot.tangrams, this.mine);
    return html`<ha-button class="edit" appearance="plain" @click=${() => void this.act(id, "use")}
        >Use on a dashboard</ha-button
      ><ha-button
        class="edit"
        ?disabled=${this.busy}
        title=${own ? `Open ${own} in the editor` : "Yours to change; the library's stays as it is"}
        @click=${(event: MouseEvent) => {
          // The second press of a double one is not for what the first made of it.
          if (event.detail > 1) return;
          if (own) navigate(`/tangram-studio/${own}`);
          else void this.add(id);
        }}
        >${own ? "Edit yours" : "Add to yours"}</ha-button
      >`;
  }

  private async add(id: string): Promise<void> {
    this.busy = true;
    try {
      await addToYours(this.hass, id, this.snapshot.tangrams);
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
    } finally {
      this.busy = false;
    }
  }

  /** What it is in a line: its level, where it is kept and how much it is used. */
  private said(id: string, entry: RegistryEntry): string {
    const group = groupOf(entry.definition, this.snapshot.tangrams);
    const uses = this.shipped(id) ? undefined : this.uses(id);
    return [
      LEVEL_WORDS[group],
      originOf(id, entry) === "Studio" ? "Made by you" : originOf(id, entry),
      uses === undefined ? "" : uses ? times(uses) : "Not used yet",
    ]
      .filter(Boolean)
      .join(" · ");
  }

  /** Every instance counts, so two cards in one section are two uses, as in the editor. */
  private uses(id: string): number | undefined {
    return this.roots && this.instances(id).length;
  }
  private counted = new WeakMap<object, Map<string, Instance[]>>();
  private instances(id: string): Instance[] {
    const { roots = [] } = this;
    const { tangrams } = this.snapshot;
    // Kept for as long as neither the dashboards nor the tangrams change.
    let kept = this.counted.get(tangrams);
    if (!kept || this.countedFor !== roots) this.counted.set(tangrams, (kept = new Map()));
    this.countedFor = roots;
    let found = kept.get(id);
    if (!found) kept.set(id, (found = usesOf(id, roots, tangrams)));
    return found;
  }
  private countedFor: unknown;

  /** What makes a new one, and what is seldom needed. */
  private making() {
    const advice = this.advice ?? [];
    return html` ${moreMenu(
        [
          { value: "import", label: "Import", icon: "mdi:import" },
          { value: "reload", label: "Reload files", icon: "mdi:refresh" },
          ...(advice.length
            ? [
                {
                  value: "repeats",
                  label: `Repeated cards: ${advice.length}`,
                  icon: "mdi:content-duplicate",
                },
              ]
            : []),
          { value: "compatibility", label: "Check compatibility", icon: "mdi:stethoscope" },
        ],
        (value) => {
          if (value === "reload") void this.reload();
          else if (value === "repeats") this.tidying = true;
          else navigate(`/tangram-studio/_${value}`);
        },
      )}
      <ha-button class="new" title="New tangram" @click=${() => navigate("/tangram-studio/_new")}>
        <ha-icon slot="start" icon="mdi:plus"></ha-icon><span class="label">New tangram</span>
      </ha-button>`;
  }

  /** Yours or the library, and both with the best first when something is looked for. */
  private list() {
    const { order } = this;
    const wanted = this.search.trim();
    const only = this.groups.some(({ group }) => group === this.only) ? this.only : "";
    if (wanted && !order.length)
      return html`<div class="empty">
        <ha-icon icon="mdi:magnify-close"></ha-icon>
        <p>Nothing matches "${wanted}".</p>
        <ha-button appearance="plain" @click=${() => (this.search = "")}>Clear search</ha-button>
      </div>`;
    if (!order.length)
      return this.side
        ? html`<div class="empty">
            <ha-icon icon="mdi:puzzle-outline"></ha-icon>
            <p>Nothing of yours yet. Add one from the library, or make a new one.</p>
            <ha-button @click=${() => this.turn("library")}>Open the library</ha-button>
          </div>`
        : // Which of the two opens is not known until the dashboards are read.
          html`<div class="tiles" aria-busy="true">
            ${[1, 2, 3, 4].map(() => html`<div class="waiting tall"></div>`)}
          </div>`;
    const { yours, library } = shelved(order, this.mine);
    const tiles = (title: string, of: readonly Found[]) =>
      html`<div class="tiles" role="list" aria-label=${title}>
        ${repeat(
          of,
          ({ id }) => id,
          (found) => this.tile(found),
        )}
      </div>`;
    const found = (title: string, of: readonly Found[]) =>
      of.length
        ? html`<h2 class="kind">${title}<span class="count">${of.length}</span></h2>
            ${tiles(title, of)}`
        : nothing;
    const levels = [{ group: "" as const, title: "All", many: this.many.yours }, ...this.groups];
    return html`${
        !wanted && this.side === "yours" && this.unsaved.length
          ? html`<p class="dim">
              New, not saved yet:
              ${this.unsaved.map(
                (id) =>
                  html`<ha-button
                    size="s"
                    appearance="plain"
                    @click=${() => navigate(`/tangram-studio/${id}`)}
                    >${id}</ha-button
                  >`,
              )}
            </p>`
          : nothing
      }${
        !wanted && this.side === "yours" && this.groups.length > 1
          ? html`<div role="group" aria-label="Show" class="bar levels">
              ${levels.map(({ group, title, many }) =>
                toggle(`${title} ${many}`, only === group, () => {
                  this.only = group;
                  remember(SHOWN, group);
                }),
              )}
            </div>`
          : nothing
      }
      <div @keydown=${(event: KeyboardEvent) => void this.keyed(event, true)}>
        ${
          wanted
            ? html`${this.loose ? html`<p class="dim">Nothing matches "${wanted}". Close to it:</p>` : nothing}
              ${found("Yours", yours)}
              ${found(
                "Library",
                order.filter(({ id }) => !this.mine.has(id)),
              )}`
            : this.side === "yours"
              ? tiles("Yours", yours)
              : library.map(
                  ({ title, of }) =>
                    html`<h3 class="shelf">${title}</h3>
                      ${tiles(title, of)}`,
                )
        }
      </div>`;
  }

  /** One to choose: drawn as it looks, with what it is called and what it is under it. */
  private tile({ id, why }: Found) {
    const entry = this.snapshot.tangrams[id]!;
    const { definition } = entry;
    const type = typeDrawn(id, this.snapshot.tangrams);
    const about =
      why ??
      (isNode(definition) && typeof definition.description === "string"
        ? definition.description
        : type
          ? kindName(type)
          : "");
    const uses = this.shipped(id) ? 0 : this.uses(id);
    const added = this.shipped(id) && yoursOf(id, this.snapshot.tangrams, this.mine);
    const chosen = id === this.picked;
    // One of them is in the tab order, or none could be reached with Tab.
    const reached = chosen || (this.order[0]?.id === id && !this.shows(this.picked));
    return html`<div class="tile ${chosen ? "open" : ""}" role="listitem">
      <div class="drawn" inert aria-hidden="true">${this.drawing(id, entry)}</div>
      <span class="line">
        <button
          class="name grow"
          data-id=${id}
          title=${this.called(id)}
          aria-pressed=${chosen ? "true" : "false"}
          tabindex=${reached ? 0 : -1}
          @click=${() => this.choose(id)}
          @dblclick=${() => this.edit()}
        >
          ${this.mark(this.called(id))}
        </button>
        <span class="uses dim"
          >${this.changed.has(id) ? "Not saved" : added ? "In yours" : uses ? times(uses) : ""}</span
        >
      </span>
      <span class="about dim" title=${about}>${this.mark(about)}</span>
    </div>`;
  }

  /** How it looks, made to fit its tile. */
  private drawing(id: string, entry: RegistryEntry) {
    const parsed = definitionSchema.safeParse(entry.definition);
    if (!parsed.success) return html`<p class="dim">This tangram has an error.</p>`;
    if (!this.roots) return html`<div class="waiting"></div>`;
    const { instance, mocks, missing } = this.sample(id, entry, parsed.data);
    if (missing.length)
      return html`<p class="dim">Nothing in this house fits ${missing.join(", ")}.</p>`;
    return html`<div class="fit">
      <tgs-studio-preview
        quiet
        demo
        .hass=${this.hass}
        .tangrams=${this.snapshot.tangrams}
        .instance=${instance}
        .mocks=${mocks}
      ></tgs-studio-preview>
    </div>`;
  }

  private shows(id: string | undefined): boolean {
    return this.order.some((one) => one.id === id);
  }

  /** A text with what was looked for marked in it. */
  private mark(text: string) {
    return marked(text, this.search).map(({ text: piece, found }) =>
      found ? html`<mark>${piece}</mark>` : piece,
    );
  }

  /** The chosen one: what it is called, how it looks, and what there is to know of it. */
  private look(id: string | undefined, entry: RegistryEntry | undefined) {
    return html`<section class="stage" aria-label="The chosen tangram">
      ${this.top(id, entry)}
      <div class="scroll look">
        ${
          id && entry
            ? html`${this.preview(id, entry)}${entry.problem ? nothing : this.details(id, entry)}`
            : nothing
        }
      </div>
    </section>`;
  }

  private preview(id: string, entry: RegistryEntry) {
    const themes = themesOf(this.hass);
    const dark = this.dark ?? themes.darkMode === true;
    const { look, addOns } = globalThemes(this.snapshot);
    const layers = {
      ...themeLayer({ theme: DEFAULT_LOOK }, dark),
      ...variablesOf(this.snapshot, [look, ...addOns], dark),
    };
    // A see-through look is for a dashboard with a picture, so it is shown on one.
    const seeThrough =
      readTheme(this.snapshot, look).theme?.values?.["backdrop-filter"] !== undefined;
    if (entry.problem) return this.mending(id, entry);
    const wrong = problemsOf(entry.definition);
    if (wrong) return note("error", wrong, "This tangram has an error");
    const shots = this.roots ? this.shotsOf(id, entry) : [];
    const { place } = this;
    const shot = shots.find(({ variant }) => variant && variant === this.shot) ?? shots[0];
    const shown = place
      ? { title: place.where, instance: this.instanceAt(id, entry, place), mocks: NO_MOCKS }
      : shot;
    return html`<div class="modes">
        ${
          shots.length > 1 && shown
            ? menuButton(
                "Shown as",
                shown.title,
                200,
                shots.map(({ title, variant }) => ({
                  value: variant ? `v:${variant}` : "used",
                  label: title,
                  checked: !place && variant === shot?.variant,
                })),
                (value) => this.see(value === "used" ? {} : { shot: value.slice(2) }),
              )
            : html`<span class="dim">${shown?.title ?? ""}</span>`
        }
        <span class="grow"></span>
        ${(["light", "dark"] as const).map((mode) =>
          toggle(mode === "dark" ? "Dark" : "Light", dark === (mode === "dark"), () => {
            this.dark = mode === "dark";
          }),
        )}
      </div>
      <div
        class="shown previews ${seeThrough ? "picture" : ""} ${this.whole ? "" : "capped"}"
        style=${styleMap(surroundings(this.hass, layers, dark))}
        aria-busy=${this.roots ? "false" : "true"}
      >
        ${
          !shown
            ? html`<div class="waiting"></div>`
            : shown.missing?.length
              ? html`<p class="dim">
                  Nothing in this house fits ${shown.missing.join(", ")}: pick one in the editor to
                  see it.
                </p>`
              : html`<tgs-studio-preview
                  quiet
                  demo
                  .hass=${this.hass}
                  .tangrams=${this.snapshot.tangrams}
                  .instance=${shown.instance}
                  .mocks=${this.states ?? shown.mocks}
                  @mock-action=${({ detail }: CustomEvent<MockAction>) => {
                    // A press changes its made-up state, as in the editor's demo.
                    if (!detail.entity || !detail.after) return;
                    const now = this.states ?? shown.mocks;
                    this.states = {
                      ...now,
                      [detail.entity]: after(now[detail.entity], detail.after),
                    };
                  }}
                ></tgs-studio-preview>`
        }
      </div>
      <ha-button
        class="whole flush"
        size="s"
        appearance="plain"
        aria-expanded=${this.whole ? "true" : "false"}
        @click=${() => (this.whole = !this.whole)}
        >${this.whole ? "Show less of it" : "Show all of it"}</ha-button
      >`;
  }

  private placed: { on: unknown[]; instance: Node } | undefined;
  /** The chosen one with what a use gives it. */
  private instanceAt(id: string, entry: RegistryEntry, place: Instance): Node {
    const on = [entry, place];
    if (!this.placed?.on.every((one, index) => one === on[index])) {
      const definition = definitionSchema.parse(entry.definition);
      const instance = sampleInstance(definition, id, literalOf(place), likely(this.hass.states));
      this.placed = { on, instance };
    }
    return this.placed!.instance;
  }

  /** What the chosen one is drawn as: as it is used first, and its variants. */
  private shotsOf(id: string, entry: RegistryEntry): Shot[] {
    const kept = this.shots.get(entry);
    if (kept && kept.roots === this.roots) return kept.shots;
    const definition = definitionSchema.parse(entry.definition);
    // Its thumbnail is for the tile: here it is as it is used, and the variants are in their order.
    const { thumbnail, ...rest } = definition;
    const { hass, roots } = this;
    const {
      instance,
      mocks,
      missing,
      variant: first,
    } = thumbnail === undefined
      ? this.sample(id, entry, definition)
      : sampleOf(id, rest, { hass, tangrams: this.snapshot.tangrams, roots });
    const entities = likely(this.hass.states);
    const variants = Object.entries(definition.variants ?? {}).flatMap(([name, variant]) => {
      if (!isNode(variant)) return [];
      const own = isNode(variant.slots) ? variant.slots : {};
      const params = isNode(variant.params) ? variant.params : {};
      return {
        title: name,
        instance: sampleInstance(definition, id, params, entities, own),
        mocks: isNode(variant.states) ? mocksOf(variant.states, this.hass.states) : NO_MOCKS,
        variant: name,
      };
    });
    // Drawn as its tile is, where that is its first variant.
    if (first && variants[0]) Object.assign(variants[0], { instance, mocks });
    const used = this.instances(id).length > 0;
    const shots: Shot[] = [
      ...(first
        ? []
        : [{ title: used ? "As you use it" : "In your home", instance, mocks, missing }]),
      ...variants,
    ];
    this.shots.set(entry, { roots: this.roots, shots });
    return shots;
  }

  /** One that cannot be put together, with what can be done about it. */
  private mending(id: string, entry: RegistryEntry) {
    const { tangrams } = this.snapshot;
    const from = extendsOf(entry);
    const gone = typeof from === "string" && idOf(from, tangrams) === undefined;
    const others = offeredIn(tangrams).filter((one) => one !== id && !tangrams[one]!.problem);
    return html`${note(
      "error",
      `${entry.problem}.`.replace(/^./, (first) => first.toUpperCase()),
      "This tangram has an error",
    )}
    ${
      !gone
        ? nothing
        : entry.origin === "studio"
          ? html`<p class="about">
                It holds only what differs from ${from}. Choose another to hold that against, or
                delete it.
              </p>
              <div class="bar">
                ${menuButton(
                  "Base it on",
                  "Base it on",
                  120,
                  others.map((one) => ({ value: one, label: one })),
                  (one) => void this.base(entry, one),
                )}
                <ha-button
                  size="s"
                  appearance="plain"
                  variant="danger"
                  @click=${() => void this.drop(id, entry, "It cannot be shown as it is. This cannot be undone.")}
                  >Delete</ha-button
                >
              </div>`
          : html`<p class="about">
              Name another tangram after <code>extends</code> in ${entry.file}, then reload the
              files.
            </p>`
    }`;
  }

  private async base(entry: RegistryEntry, on: string): Promise<void> {
    try {
      await saveTangram(this.hass, { ...(entry.definition as Node), extends: on }, entry.revision);
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
    }
  }

  /** What there is to know of the chosen one, without opening it. */
  private details(id: string, entry: RegistryEntry) {
    const { tangrams } = this.snapshot;
    const definition = isNode(entry.definition) ? entry.definition : {};
    const params = Object.entries(isNode(definition.params) ? definition.params : {});
    const slots = Object.entries(isNode(definition.slots) ? definition.slots : {});
    const inside = [...namesOfTangram(id, tangrams)].filter((one) => tangrams[one]);
    const parts = typesIn(definition.render);
    const library = this.shipped(id);
    const base = typeof definition.extends === "string" ? definition.extends : undefined;
    const by = library
      ? [...this.mine].filter((one) => extendsOf(tangrams[one]) === id)
      : extendersOf(id, tangrams);
    const instances = this.roots && this.instances(id);
    const link = (to: string, called = this.called(to)) => {
      // One of the library's that is not among yours is shown as it is there.
      const from = extendsOf(tangrams[to]);
      const there = this.mine.has(to) || this.shipped(to) ? to : String(from);
      return this.mine.has(there) || this.shipped(there)
        ? html`<button class="link" @click=${() => this.choose(there)}>${called}</button>`
        : called;
    };
    const links = (all: string[]) =>
      all.map((one, index) => html`${index ? ", " : ""}${link(one)}`);
    const need = (one: unknown) =>
      isNode(one) && one.required === true && one.default === undefined ? " · required" : "";
    const says = (one: unknown) =>
      isNode(one) && typeof one.description === "string" ? one.description : "";
    const retired = retiredIn(id, tangrams);
    return html`${
        retired ? retiredNote(retired, library ? undefined : () => openAsking(id, "keep")) : nothing
      }
      <p class="about">
        ${
          typeof definition.description === "string"
            ? definition.description
            : html`<span class="dim">No description yet.</span>`
        }
      </p>
      <h3>Inputs</h3>
      ${
        params.length || slots.length
          ? html`<ul class="facts">
              ${params.map(
                ([name, param]) =>
                  html`<li>
                    <ha-icon icon="mdi:link-variant"></ha-icon>
                    <span class="words"
                      ><span>${name}<span class="dim">${need(param)}</span></span>
                      ${says(param) ? html`<span class="dim">${says(param)}</span>` : nothing}</span
                    >
                    <span class="tag"
                      >${labelFor(typeWord(isNode(param) ? param.type : undefined))}</span
                    >
                  </li>`,
              )}
              ${slots.map(
                ([name, slot]) =>
                  html`<li>
                    <ha-icon icon=${ICONS.slot!}></ha-icon>
                    <span class="words"
                      ><span>${name}<span class="dim">${need(slot)}</span></span>
                      <span class="dim"
                        >${says(slot) || "A slot: each use puts parts in it"}</span
                      ></span
                    >
                    <span class="tag">${isNode(slot) ? kindsInWords(slot.accepts) : "parts"}</span>
                  </li>`,
              )}
            </ul>`
          : html`<p class="dim">None: every use is the same.</p>`
      }
      ${
        parts.length
          ? html`<h3>Made of</h3>
              <div class="tags">
                ${parts.map((type) => html`<span class="tag">${nounOf(type)}</span>`)}
              </div>`
          : nothing
      }
      ${
        inside.length
          ? html`<h3>Tangrams in it</h3>
              <p>${links(inside)}</p>`
          : nothing
      }
      ${
        base
          ? html`<h3>Extends</h3>
              <p>${link(base, base)}</p>`
          : nothing
      }
      ${
        by.length
          ? html`<h3>${library ? "Yours made from it" : "Extended by"}</h3>
              <p>${links(by)}</p>`
          : nothing
      }
      ${
        library
          ? nothing
          : html`<h3>
                Used
                in${instances?.length ? html`<span class="count">${instances.length}</span>` : nothing}
              </h3>
              ${
                !instances
                  ? html`<p class="dim">Reading the dashboards…</p>`
                  : instances.length
                    ? usesList(
                        instances,
                        this.hass,
                        (value) => valueWords(value, this.hass),
                        (place) => {
                          this.see({ place });
                          this.renderRoot.querySelector(".look")?.scrollTo({ top: 0 });
                        },
                      )
                    : html`<p class="dim">
                        Nowhere yet.
                        ${groupOf(definition, tangrams) === "broken" ? "" : toUse(id, groupOf(definition, tangrams))}
                      </p>`
              }`
      }`;
  }

  private async reload(): Promise<void> {
    try {
      await this.hass.callService("tangram_studio", "reload", {});
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
    }
  }

  private readonly found = new WeakMap<RegistryEntry, { roots: unknown; texts: Texts }>();
  /**
   * What a tangram is found by: its name and what it says it is, its parts and inputs, the entities
   * and rooms of every use, and where those are.
   */
  private texts(id: string): Texts {
    const entry = this.snapshot.tangrams[id]!;
    const kept = this.found.get(entry);
    if (kept && kept.roots === this.roots) return kept.texts;
    const { hass } = this;
    const all = new Map<string, { kind: Kind; text: string }>();
    const add = (kind: Kind, text: unknown) => {
      if (typeof text === "string" && text) all.set(`${kind}:${text}`, { kind, text });
    };
    add("name", this.called(id));
    if (!this.shipped(id)) add("file", entry.file);
    const parsed = definitionSchema.safeParse(entry.definition);
    if (parsed.success) {
      const { data } = parsed;
      add("about", data.description);
      for (const name of [...Object.keys(data.params ?? {}), ...Object.keys(data.slots ?? {})])
        add("input", name.replaceAll("_", " "));
      const { instance, mocks } = this.sample(id, entry, data);
      const drawn = resolveInstance(instance, this.snapshot.tangrams);
      if (drawn.ok) for (const type of typesIn(drawn.config)) add("part", nounOf(type));
      const uses = this.roots ? this.instances(id) : [];
      const entities = new Set([
        ...(drawn.ok ? entitiesIn(drawn.config) : []),
        ...uses.flatMap(({ params, slots }) => namedIn([params, slots], hass)),
      ]);
      for (const one of entities) {
        add("domain", labelFor(one.split(".")[0]!));
        add("entity", mocks[one]?.attributes?.friendly_name);
        add("entity", hass.states[one]?.attributes.friendly_name);
        const known = hass.entities?.[one];
        const area = known?.area_id ?? hass.devices?.[known?.device_id ?? ""]?.area_id;
        add("area", hass.areas?.[area ?? ""]?.name);
      }
      for (const { where } of uses) add("place", where);
    }
    const texts = { id, texts: [...all.values()] };
    this.found.set(entry, { roots: this.roots, texts });
    return texts;
  }

  /** What can be done with a tangram without opening it, as its editor offers it. */
  private actions(id: string, { origin, definition }: RegistryEntry): MenuEntry[] {
    const { tangrams } = this.snapshot;
    if (origin === "shipped")
      return [
        { value: "inside", label: "Look inside", icon: "mdi:eye-outline" },
        // Where yours is changed, it is yours that a dashboard gets.
        ...(nameToUse(id, tangrams) === id && tangrams[plainName(id)]
          ? []
          : [
              {
                value: "use",
                label: "Use on a dashboard",
                icon: "mdi:view-dashboard-edit-outline",
              },
            ]),
        { value: "copy", label: "Add under another name", icon: "mdi:content-copy" },
        { value: "export", label: "Export", icon: "mdi:export" },
      ];
    return [
      ...(groupOf(definition, this.snapshot.tangrams) === "broken"
        ? []
        : [
            {
              value: "use",
              label: "Use on a dashboard",
              icon: "mdi:view-dashboard-edit-outline",
            },
            { value: "copy", label: "Duplicate", icon: "mdi:content-copy" },
            { value: "export", label: "Export", icon: "mdi:export" },
          ]),
      ...(origin === "studio" || origin === "standard"
        ? [{ value: "rename", label: "Rename", icon: "mdi:rename-outline" }]
        : []),
      ...(origin === "studio"
        ? [{ value: "delete", label: "Delete", icon: "mdi:delete-outline", danger: true }]
        : []),
    ];
  }

  /** Whether a dialog was asked for: none is worked out before. */
  private asked = false;
  private async act(id: string, what: string): Promise<void> {
    if (what === "inside") return this.edit();
    if (what === "copy" || what === "rename" || what === "delete") return openAsking(id, what);
    this.asked = true;
    this.requestUpdate();
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement & { open(): void }>(`tgs-${what}-dialog`)?.open();
  }

  private dialogs() {
    const { tangrams } = this.snapshot;
    const id =
      this.picked && this.shipped(this.picked) ? nameToUse(this.picked, tangrams) : this.picked;
    const parsed =
      id === undefined ? undefined : definitionSchema.safeParse(tangrams[id]?.definition);
    if (!this.asked || id === undefined || !parsed?.success) return nothing;
    const use = firstUse(id, this.roots, tangrams);
    const entities = likely(this.hass.states);
    const instance = sampleInstance(parsed.data, id, use?.params ?? {}, entities, use?.slots);
    const drawn = resolveInstance(instance, tangrams);
    return html`<tgs-export-dialog
        .hass=${this.hass}
        .tangrams=${tangrams}
        .themes=${this.snapshot.themes}
        .tangram=${id}
      ></tgs-export-dialog>
      <tgs-use-dialog
        .hass=${this.hass}
        .tangram=${id}
        .level=${levelOf(parsed.data, tangrams)}
        .instance=${instance}
        .made=${drawn.ok ? entitiesIn(drawn.config).filter((one) => !this.hass.states[one]) : []}
      ></tgs-use-dialog>`;
  }

  /** What a tangram is drawn with, once the dashboards are read, so it is drawn once. */
  private sample(
    id: string,
    entry: RegistryEntry,
    definition: Parameters<typeof sampleOf>[1],
  ): Sample {
    const kept = this.samples.get(entry);
    // One picked before the dashboards were read could not be of a use on them.
    if (kept && kept.roots === this.roots) return kept;
    const { hass, roots } = this;
    const sample = {
      ...sampleOf(id, definition, { hass, tangrams: this.snapshot.tangrams, roots }),
      roots,
    };
    this.samples.set(entry, sample);
    return sample;
  }

  private async drop(
    id: string,
    entry: RegistryEntry,
    text = "This deletes the Studio's copy. The file is not touched.",
  ): Promise<void> {
    const sure = await ask({
      title: `Delete ${id}?`,
      text,
      yes: "Delete",
      danger: true,
    });
    if (!sure) return;
    try {
      await deleteTangram(this.hass, id, entry.revision ?? "");
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
    }
  }
}
define("tgs-list-page", ListPage);

type Side = "yours" | "library";
/** One preview of the chosen tangram. */
interface Shot {
  title: string;
  instance: Node;
  mocks: Mocks;
  missing?: string[];
  /** The variant it is, when it is one. */
  variant?: string;
}
const NO_MOCKS: Mocks = {};

const times = (uses: number): string => (uses === 1 ? "1 use" : `${uses} uses`);

/** What is wrong with a definition, if anything is. */
function problemsOf(definition: unknown): string | undefined {
  const parsed = definitionSchema.safeParse(definition);
  if (parsed.success) return undefined;
  return parsed.error.issues.map(({ path, message }) => [...path, message].join(": ")).join("; ");
}

/** The entities named anywhere in what a use gives. */
function namedIn(value: unknown, hass: Hass): string[] {
  if (typeof value === "string") return Object.hasOwn(hass.states, value) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap((one) => namedIn(one, hass));
  return isNode(value) ? Object.values(value).flatMap((one) => namedIn(one, hass)) : [];
}

const LEVEL_WORDS: Record<Group, string> = {
  section: "Section",
  card: "Card",
  part: "Part",
  broken: "",
};
/** The types of the parts in something drawn. */
function typesIn(config: unknown): string[] {
  const found = new Set<string>();
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (isNode(value)) {
      if (typeof value.type === "string") found.add(value.type);
      for (const key of ["slider", "menu", "stepper"]) if (value[key]) found.add(key);
      Object.values(value).forEach(walk);
    }
  };
  walk(config);
  return [...found];
}

const SHOWN = "tangram-studio:list-shown";
function remembered(): Group | "" {
  const group = recall(SHOWN) as Group | null;
  return GROUPS.some((known) => known.group === group) ? group! : "";
}
