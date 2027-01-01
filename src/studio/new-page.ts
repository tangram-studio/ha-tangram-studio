import { define } from "../define";
import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { ICONS, kindName } from "../editor/parts-model";
import { likely } from "../ha/likely";
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import type { Level } from "../schema/components";
import { plainName, without } from "../tangram/extend";
import type { Snapshot } from "../tangram/registry-client";
import { importFrom, navigate } from "./backend";
import {
  LEVELS,
  groupedFound,
  iconOf,
  itemsOf,
  levelSays,
  levelSwitch,
  rail,
  railStyles,
  sidesOf,
  type RailItem,
  type Side,
  type Sides,
} from "./browse";
import { perEntity, starter, typeDrawn } from "./draft";
import { aboutOf, findTangrams, findsPart } from "./find-tangram";
import { dropFresh, freshIds, freshOf, openFresh } from "./fresh";
import { isOfLibrary, yoursIn } from "./library";
import { ownStates, type Mocks } from "./mock";
import { BUILDS, type Start } from "./starts";
import "./tangram-tile";
import { tileStyles } from "./tangram-tile";
import { GALLERY_STATES } from "./theme-gallery";
import { Fitter, iconButton, searchBox, ui } from "./ui";
import { choicesIn, namesIn, type Root } from "./usage";

/** Where one was last, to go on from there after a look at one of them. */
let last: { level: Level; shown: string | undefined } = { level: "card", shown: undefined };

/** What a new tangram starts from: a press opens it in the editor, with nothing saved yet. */
class NewPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    roots: { attribute: false },
    level: { state: true },
    shown: { state: true },
    find: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  declare roots: readonly Root[] | undefined;
  /** What is made: a card, unless another kind is chosen. */
  declare level: Level;
  /** The one chosen at the side; none for the first there is. */
  declare shown: string | undefined;
  declare find: string;

  static override styles = [
    ui,
    tileStyles,
    railStyles,
    css`
      :host {
        display: block;
        box-sizing: border-box;
        max-width: 1280px;
        margin: 0 auto;
        padding: 16px 24px 32px;
      }
      .rail {
        --rail-above: 232px;
        top: 16px;
      }
      .kind-says {
        margin: 8px 0 12px;
      }
      .browse {
        margin-top: 16px;
      }
      main > h3:first-child {
        margin-top: 4px;
      }
      .find {
        width: 100%;
      }
      h3 {
        margin: 24px 0 0;
        font-size: 16px;
        font-weight: 500;
      }
      .tiles {
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
        margin-top: 12px;
      }
      .tile {
        background: var(--card-background-color);
      }
      tgs-tangram-drawing,
      .drawn {
        --stage: 148px;
      }
      .drawn {
        height: var(--stage);
      }
      .drawn:has(> .blank) {
        display: grid;
        place-items: center;
      }
      .blank {
        --mdc-icon-size: 48px;
        color: var(--secondary-text-color);
        opacity: 0.6;
      }
      .tile .about {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        min-height: 32px;
        white-space: normal;
      }
      .unsaved {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 8px;
        padding: 4px 12px;
        border: 1px solid var(--divider-color);
        border-radius: 12px;
        background: var(--card-background-color);
      }
      .nothing {
        margin-top: 24px;
      }
      @media (max-width: 800px) {
        :host {
          padding: 8px 12px 24px;
        }
        .tiles {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }
        tgs-tangram-drawing,
        .drawn {
          --stage: 112px;
        }
      }
    `,
  ];

  constructor() {
    super();
    ({ level: this.level, shown: this.shown } = last);
    this.find = "";
  }

  private startable(): string[] {
    const { tangrams } = this.snapshot;
    return choicesIn(tangrams)
      .sort()
      .filter((id) => typeDrawn(id, tangrams) !== undefined);
  }

  /** Yours and the library's of one kind. */
  private sides(level: Level): Sides {
    const { tangrams } = this.snapshot;
    return sidesOf(this.startable(), tangrams, level, yoursIn(tangrams, this.roots), (id) =>
      isOfLibrary(id, tangrams),
    );
  }

  override render() {
    const wanted = this.find.trim();
    const sides = this.sides(this.level);
    const groups = [
      { title: "Yours", items: itemsOf("yours", sides.yours) },
      { title: "Library", items: itemsOf("library", sides.library) },
    ];
    const items = [...groups.flatMap(({ items }) => items), BUILD];
    const shown = items.find(({ id }) => id === this.shown && id) ?? items[0];
    return html`${levelSwitch(this.level, (level) => {
        this.level = level;
        this.find = "";
      })}
      <p class="dim kind-says">
        ${levelSays(this.level)} Press one to start from a copy of it: nothing is kept until you
        save.
      </p>
      ${this.leftOver()}
      ${searchBox("Find by name or what it does", this.find, (text) => (this.find = text))}
      <div class="browse">
        <div>
          ${rail(
            "What to start from",
            groups,
            wanted ? undefined : shown?.id,
            ({ id, href }) => {
              this.find = "";
              if (href) return navigate(href);
              this.shown = id;
              this.scrollIntoView({ block: "start" });
            },
            [{ title: "Or start with", items: [BUILD, ...BRING] }],
          )}
          <main>
            ${
              wanted
                ? this.found()
                : shown?.id === BUILD.id
                  ? this.build(this.level, BUILDS[this.level])
                  : this.shelves(sides, shown?.id ?? "")
            }
          </main>
        </div>
      </div>`;
  }

  /** What the one at the side holds: all of a side, or one shelf of it. */
  private shelves(sides: Sides, shown: string) {
    const [side, title] = shown.split(":") as [Side, string];
    return (sides[side] ?? [])
      .filter((shelf) => !title || shelf.title === title)
      .map((shelf) => this.tiles(shelf.title, shelf.of));
  }

  /** Those left without saving, to go on with. */
  private leftOver() {
    const kept = freshIds();
    if (!kept.length) return nothing;
    return html`<h2 class="small">Not saved yet</h2>
      ${kept.map((id) => {
        const { render } = freshOf(id)!.definition;
        const type = isNode(render) ? String(render.type) : "";
        return html`<div class="unsaved">
          <ha-icon icon=${ICONS[type] ?? ICONS.tangram!}></ha-icon>
          <span class="grow">${kindName(type)}</span>
          <ha-button size="s" @click=${() => navigate(`/tangram-studio/${id}`)}>Continue</ha-button>
          ${iconButton("mdi:close", "Discard it", () => {
            dropFresh(id);
            this.requestUpdate();
          })}
        </div>`;
      })}`;
  }

  /** What is typed, among all there is to start from, of each kind. */
  private found() {
    const { tangrams } = this.snapshot;
    const mine = yoursIn(tangrams, this.roots);
    const groups = groupedFound(
      findTangrams(this.startable(), tangrams, this.find),
      tangrams,
      (id) => (mine.has(id) ? "yours" : isOfLibrary(id, tangrams) ? "library" : undefined),
    );
    const builds = LEVELS.map(({ level, title }) => ({
      level,
      title,
      starts: BUILDS[level].filter((start) =>
        findsPart(`new:${start.type}`, `${titleOf(start)} ${start.about}`, this.find),
      ),
    })).filter(({ starts }) => starts.length);
    if (!groups.length && !builds.length)
      return html`<p class="dim nothing">Nothing matches "${this.find.trim()}".</p>`;
    return html`${groups.map(({ title, of }) => this.tiles(title, of))}
    ${builds.map(({ level, title, starts }) => this.build(level, starts, `${title}: from scratch`))}`;
  }

  private tile(drawing: TemplateResult, name: string, about: string, open: () => void) {
    return html`<div class="tile">
      ${drawing}
      <span class="line"><button class="name grow" @click=${open}>${name}</button></span>
      <span class="about dim" title=${about}>${about}</span>
    </div>`;
  }

  private tiles(title: string, ids: readonly { id: string }[]) {
    const { tangrams } = this.snapshot;
    return html`<h3>${title}</h3>
      <div class="tiles" role="group" aria-label=${title}>
        ${ids.map(({ id }) =>
          this.tile(
            html`<tgs-tangram-drawing
              .hass=${this.hass}
              .tangrams=${tangrams}
              .tangram=${id}
            ></tgs-tangram-drawing>`,
            isOfLibrary(id, tangrams) ? plainName(id) : id,
            aboutOf(id, tangrams).split(". ")[0]!.replace(/\.$/, "") ||
              kindName(typeDrawn(id, tangrams)!),
            () => this.copy(id),
          ),
        )}
      </div>`;
  }

  private build(level: Level, starts: readonly Start[], title = "From scratch") {
    return html`<h3>${title}</h3>
      <div class="tiles" role="group" aria-label=${title}>
        ${starts.map((start) =>
          this.tile(
            html`<div class="drawn" inert aria-hidden="true">
              ${
                start.render
                  ? html`<ha-icon class="blank" icon=${iconOf(level)}></ha-icon>`
                  : html`<div class="fit">
                      <tgs-studio-preview
                        quiet
                        demo
                        .hass=${this.hass}
                        .tangrams=${this.previews(start.type)}
                        .instance=${PREVIEW}
                        .mocks=${GALLERY_STATES}
                      ></tgs-studio-preview>
                    </div>`
              }
            </div>`,
            titleOf(start),
            start.about,
            () => this.empty(start),
          ),
        )}
      </div>`;
  }

  private open(definition: Node, samples: Node = {}, mocks: Mocks = {}): void {
    openFresh(namesIn(this.snapshot.tangrams), { definition, samples, mocks, touched: false });
  }

  private copy(id: string): void {
    const definition = this.snapshot.tangrams[id]?.definition;
    if (isNode(definition)) this.open(without(definition, "extends"));
  }

  private empty({ type, render: blank }: Start): void {
    if (blank) return this.open({ render: blank });
    const render = this.starter(type);
    const own = perEntity({ tangram: "untitled", render });
    if (own) this.open(own.draft, { [own.name]: own.entity }, lit(own.entity, this.hass));
    else this.open({ render });
  }

  private readonly fitter = new Fitter();

  override updated(): void {
    last = { level: this.level, shown: this.shown };
    this.fitter.watch(this.renderRoot);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.fitter.stop();
  }

  private readonly cache = new Map<string, Snapshot["tangrams"]>();
  private previews(type: string): Snapshot["tangrams"] {
    let tangrams = this.cache.get(type);
    if (!tangrams) {
      // On made-up entities, so that a start looks like itself whatever this house has.
      const made = PREVIEWED[DOMAINS[type] ?? "light"]!;
      const definition = { tangram: "preview", render: starter(type, made) };
      tangrams = { preview: { file: "preview", definition } };
      this.cache.set(type, tangrams);
    }
    return tangrams;
  }

  private starter(type: string): Node {
    const wanted = `${DOMAINS[type] ?? "light"}.`;
    return starter(
      type,
      likely(this.hass.states).find((id) => id.startsWith(wanted)),
    );
  }
}
/** A light that is off is shown on: off, it has no colour and no slider to look at. */
function lit(entity: string, { states }: Hass): Mocks {
  const light = states[entity];
  if (!entity.startsWith("light.") || light?.state === "on") return {};
  return { [entity]: Object.fromEntries(ownStates(entity, light)).on! };
}
const PREVIEW = { type: "custom:tangram-card", tangram: "preview" };
/** The domain each kind starts with, where a light is not the best example. */
const DOMAINS: Record<string, string> = {
  row: "sensor",
  badge: "sensor",
  list: "sensor",
  badges: "sensor",
  graph: "sensor",
  forecast: "weather",
};
/** The made-up entity that one of each is drawn with. */
const PREVIEWED: Record<string, string> = {
  light: "light.preview_lamp",
  sensor: "sensor.preview_temperature",
  weather: "weather.preview_outside",
};
const titleOf = ({ title, type }: Start): string => title ?? kindName(type);
const BUILD: RailItem = { id: "build", title: "Build your own", icon: "mdi:selection-drag" };
const BRING: RailItem[] = [
  {
    id: "from",
    title: "From a dashboard",
    icon: "mdi:view-dashboard-outline",
    href: "/tangram-studio/_from",
  },
  { id: "import", title: "Import", icon: "mdi:import", href: importFrom("_new") },
];
define("tgs-new-page", NewPage);
