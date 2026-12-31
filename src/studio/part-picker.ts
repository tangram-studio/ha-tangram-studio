import { define } from "../define";
import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import type { Hass } from "../ha/types";
import { isNode } from "../schema/check";
import type { Tangrams } from "../tangram/resolve";
import { marked, rank, type Texts } from "./catalog";
import { shelved, yoursIn } from "./library";
import { recall, remember } from "./remembered";
import "./tangram-tile";
import { tileStyles } from "./tangram-tile";
import type { MenuItem } from "./ui";
import { searchBox, toggle, ui } from "./ui";
import type { Root } from "./usage";

export interface Asking {
  title: string;
  /** Said under the title, where the choice alone does not. */
  about?: string;
  /** Those to choose from, by id. */
  tangrams: readonly string[];
  parts: readonly MenuItem[];
  /** What stands for others: a slot, a repeat, a condition. */
  more?: readonly MenuItem[];
  /** Where the tangrams are what is asked for, and a part is the other way. */
  partsLast?: boolean;
  /** Where it would go, when there is more than one place: each asks again, for what goes there. */
  places?: readonly { label: string; on: boolean; go: () => void }[] | undefined;
  /** What is shown first, whatever was the last time. */
  show?: Show;
  /** `tangram:light`, or the value of a part. */
  pick: (value: string) => void;
}

/** What a part is looked for by, besides its name. */
const ALSO: Record<string, string | undefined> = {
  "new:shape": "circle ring line blob wave path drawing svg",
  "new:stepper": "stepper number counter temperature",
  "new:list": "rows entities table",
  "new:badges": "chips pills",
  "new:badge": "chip pill",
  "new:popup": "popup dialog",
  "new:canvas": "free layers place overlay",
  "new:stack": "column rows together",
  "new:ha_card": "home assistant custom hacs marketplace",
  "new:picture": "image camera photo",
  "new:graph": "history chart line",
  "new:text": "label words",
  "new:tabs": "pages switch",
  "new:nav_bar": "navigation menu",
};

type Show = "all" | "parts" | "yours" | "library";
const SHOWN = "tangram-studio:picker-shown";

/** Picks a part, or a tangram there is as it looks, from a list to search in. */
export class PartPicker extends LitElement {
  static override properties = {
    hass: { attribute: false },
    tangrams: { attribute: false },
    roots: { attribute: false },
    asking: { state: true },
    find: { state: true },
    show: { state: true },
  };
  declare hass: Hass;
  declare tangrams: Tangrams;
  /** Where tangrams are used, which says which are yours. */
  declare roots: readonly Root[] | undefined;
  declare asking: Asking | undefined;
  declare find: string;
  declare show: Show;

  static override styles = [
    ui,
    tileStyles,
    css`
      .find {
        width: 100%;
      }
      h3 {
        margin: 16px 0 8px;
      }
      h4 {
        margin: 12px 0 0;
        font-size: 14px;
        font-weight: 500;
      }
      .count {
        margin-inline-start: 4px;
        font-weight: 400;
      }
      /* Room for the outline of the box, which the dialog would cut off. */
      .search {
        padding-top: 4px;
      }
      .shows {
        margin: 8px 0 0 -12px;
      }
      /* As tall whatever is found, so that the dialog does not jump while one types. The room at the
         sides is for the outline of what has the focus. */
      .found {
        height: min(640px, 60vh);
        margin-inline: -4px;
        padding-inline: 4px;
        overflow: auto;
      }
      .found.few {
        height: auto;
        min-height: 280px;
      }
      @media (max-width: 600px) {
        /* The dialog is the whole page there. */
        .found {
          height: calc(100dvh - 240px);
        }
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 8px;
      }
      .grid button {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        min-height: 48px;
        padding: 4px 12px;
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        font: inherit;
        text-align: start;
        cursor: pointer;
      }
      .grid button:hover {
        border-color: var(--primary-color);
      }
      .grid button:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: -2px;
      }
      .grid ha-icon {
        flex: none;
        color: var(--secondary-text-color);
      }
      .grid span {
        min-width: 0;
        overflow-wrap: anywhere;
      }
      mark {
        background: none;
        color: var(--tgs-link-color);
        font-weight: 700;
      }
    `,
  ];

  constructor() {
    super();
    this.find = "";
    this.show = "all";
  }

  ask(asking: Asking): void {
    // What was typed is looked for in the other place too.
    if (!this.asking || !asking.places) this.find = "";
    const last = recall(SHOWN) as Show | null;
    this.show = asking.show ?? last ?? "all";
    this.asking = asking;
  }

  /**
   * What is typed goes in the search where there are keys, once the dialog is there to be typed in. A
   * finger wants the list, not a keyboard over it.
   */
  protected override async updated(changed: PropertyValues): Promise<void> {
    if (!changed.has("asking") || !this.asking || !matchMedia("(pointer: fine)").matches) return;
    const { asking } = this;
    for (let i = 0; i < 40 && this.asking === asking; i++) {
      const search = this.renderRoot.querySelector<HTMLElement>(".search input");
      search?.focus();
      if (search?.matches(":focus") && i > 5) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }

  private choose(value: string): void {
    const { asking } = this;
    this.asking = undefined;
    asking?.pick(value);
  }

  private cells(title: string, items: readonly MenuItem[]) {
    const wanted = this.find.trim().toLowerCase();
    const found = items.filter(({ value, label }) =>
      `${label} ${ALSO[value] ?? ""}`.toLowerCase().includes(wanted),
    );
    if (!found.length) return undefined;
    return html`<h3>${title}</h3>
      <div class="grid" role="group" aria-label=${title}>
        ${found.map(
          ({ value, label, icon }) =>
            html`<button @click=${() => this.choose(value)}>
              ${icon ? html`<ha-icon icon=${icon}></ha-icon>` : nothing}<span>${label}</span>
            </button>`,
        )}
      </div>`;
  }

  private about(id: string): string {
    const definition = this.tangrams[id]?.definition;
    return isNode(definition) && typeof definition.description === "string"
      ? definition.description
      : "";
  }

  private mark(text: string) {
    return marked(text, this.find).map(({ text: piece, found }) =>
      found ? html`<mark>${piece}</mark>` : piece,
    );
  }

  private tiles(title: string, ids: readonly { id: string }[]) {
    return html`<div class="tiles" role="group" aria-label=${title}>
      ${ids.map(({ id }) => {
        const about = this.about(id);
        return html`<div class="tile">
          <tgs-tangram-drawing
            .hass=${this.hass}
            .tangrams=${this.tangrams}
            .tangram=${id}
          ></tgs-tangram-drawing>
          <span class="line"
            ><button class="name grow" title=${id} @click=${() => this.choose(`tangram:${id}`)}>
              ${this.mark(id)}
            </button></span
          >
          <span class="about dim" title=${about}>${this.mark(about)}</span>
        </div>`;
      })}
    </div>`;
  }

  /** The tangrams that fit what is typed, the best first; as they are given when nothing is. */
  private get found(): { id: string }[] {
    const ids = this.asking!.tangrams;
    if (!this.find.trim()) return ids.map((id) => ({ id }));
    const texts = ids.map((id): Texts => {
      const definition = this.tangrams[id]?.definition;
      const params = isNode(definition) && isNode(definition.params) ? definition.params : {};
      return {
        id,
        texts: [
          { kind: "name", text: id },
          { kind: "about", text: this.about(id) },
          ...Object.keys(params).map((name) => ({ kind: "input" as const, text: name })),
        ],
      };
    });
    const found = rank(this.find, texts);
    return found.length ? found : rank(this.find, texts, true);
  }

  private lists(asking: Asking): (TemplateResult | undefined)[] {
    // What is typed is looked for in all of them.
    const has = (show: Show) =>
      this.find.trim() !== "" || this.shown === "all" || this.shown === show;
    const { yours, library } = shelved(this.found, yoursIn(this.tangrams, this.roots));
    const parts = has("parts")
      ? [
          this.cells("Parts", asking.parts),
          this.cells("Repeats, conditions and slots", asking.more ?? []),
        ]
      : [];
    const made = [
      has("yours") && yours.length
        ? html`<h3>Yours</h3>
            ${this.tiles("Yours", yours)}`
        : undefined,
      has("library") && library.length
        ? html`<h3>Library</h3>
            ${library.map(
              ({ title, of }) =>
                html`<h4>${title}</h4>
                  ${this.tiles(title, of)}`,
            )}`
        : undefined,
    ];
    return asking.partsLast ? [...made, ...parts] : [...parts, ...made];
  }

  private get kinds(): { show: Show; title: string; many: number }[] {
    const { parts, more = [], tangrams, partsLast } = this.asking!;
    const { yours } = shelved(
      tangrams.map((id) => ({ id })),
      yoursIn(this.tangrams, this.roots),
    );
    const plain = { show: "parts" as const, title: "Parts", many: parts.length + more.length };
    return [
      ...(partsLast ? [] : [plain]),
      { show: "yours" as const, title: "Yours", many: yours.length },
      { show: "library" as const, title: "Library", many: tangrams.length - yours.length },
      ...(partsLast ? [plain] : []),
    ].filter(({ many }) => many);
  }
  private get shown(): Show {
    return this.kinds.some(({ show }) => show === this.show) ? this.show : "all";
  }

  override render() {
    const { asking } = this;
    const lists = asking && this.lists(asking);
    const kinds = asking ? this.kinds : [];
    const typed = this.find.trim() !== "";
    return html`<ha-dialog
      .open=${asking !== undefined}
      .headerTitle=${asking?.title ?? ""}
      width="large"
      @opened=${(event: Event) => event.stopPropagation()}
      @closed=${(event: Event) => {
        // It can be over a dialog of Home Assistant's, which must not close with it.
        event.stopPropagation();
        if (event.target === event.currentTarget) this.asking = undefined;
      }}
    >
      ${asking?.about ? html`<p class="dim">${asking.about}</p>` : nothing}
      ${
        asking?.places
          ? html`<div role="group" aria-label="Where" class="bar shows">
              ${asking.places.map(({ label, on, go }) => toggle(label, on, go))}
            </div>`
          : nothing
      }
      <div class="search">
        ${searchBox(asking?.tangrams.length ? "Find by name or what it does" : "Find by name", this.find, (text) => (this.find = text))}
      </div>
      ${
        kinds.length > 1
          ? html`<div role="group" aria-label="Show" class="bar shows">
              ${[{ show: "all" as const, title: "All", many: 0 }, ...kinds].map(
                ({ show, title, many }) =>
                  toggle(
                    many ? `${title} ${many}` : title,
                    (typed ? "all" : this.shown) === show,
                    () => {
                      this.find = "";
                      this.show = show;
                      remember(SHOWN, show);
                      this.renderRoot.querySelector(".found")?.scrollTo({ top: 0 });
                    },
                  ),
              )}
            </div>`
          : nothing
      }
      <div class="found ${asking?.tangrams.length ? "" : "few"}">
        ${lists}
        ${lists?.every((one) => !one) ? html`<p class="dim">Nothing matches.</p>` : nothing}
      </div>
    </ha-dialog>`;
  }
}
define("tgs-part-picker", PartPicker);
