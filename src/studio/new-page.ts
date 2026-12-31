import { define } from "../define";
import { LitElement, css, html, nothing } from "lit";
import { ICONS, kindName } from "../editor/parts-model";
import { likely } from "../ha/likely";
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { COMPONENT_LEVEL } from "../schema/components";
import { offeredIn, without } from "../tangram/extend";
import type { Snapshot } from "../tangram/registry-client";
import { importFrom, navigate } from "./backend";
import { perEntity, starter, typeDrawn } from "./draft";
import { dropFresh, freshIds, freshOf, openFresh } from "./fresh";
import { pictured } from "./library";
import { mocksOf, ownStates, type Mocks } from "./mock";
import "./part-picker";
import type { PartPicker } from "./part-picker";
import { GALLERY_STATES } from "./theme-gallery";
import { startStyles, startTile } from "./start-tile";
import { Fitter, iconButton, ui } from "./ui";
import { namesIn, type Root } from "./usage";

/** What to start empty with, as most do. */
const STARTS: { type: string; about: string }[] = [
  { type: "button", about: "An entity, with actions and a slider" },
  { type: "list", about: "Rows of readouts" },
  { type: "section", about: "A whole section of cards" },
  { type: "group", about: "Cards under a title, such as a room" },
  { type: "tabs", about: "Cards in tabs, one tab's at a time" },
  { type: "canvas", about: "Parts where you put them, one over another" },
  { type: "picture", about: "A camera or an image, with parts over it" },
];
/** The library's to start from a copy of. */
const READY = ["light", "climate", "room"];

/** What a new tangram starts from: a press opens it in the editor, with nothing saved yet. */
class NewPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    roots: { attribute: false },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  declare roots: readonly Root[] | undefined;

  static override styles = [
    ui,
    startStyles,
    css`
      :host {
        display: block;
        padding: 16px;
        max-width: 900px;
        margin: 0 auto;
      }
      h2.small {
        margin: 24px 0 8px;
      }
      h2.small:first-child {
        margin-top: 0;
      }
      .over {
        display: flex;
        align-items: end;
        justify-content: space-between;
        margin: 16px 0 4px;
      }
      .over:first-child {
        margin-top: 0;
      }
      .over > h2.small {
        margin: 0 0 8px;
      }
      .ready .stage {
        height: 168px;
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
      .more {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 16px;
        margin-top: 16px;
      }
      @media (max-width: 600px) {
        .ready.grid {
          grid-template-columns: minmax(0, 1fr);
        }
      }
    `,
  ];

  override render() {
    const { tangrams } = this.snapshot;
    const ready = READY.filter((id) => isNode(tangrams[id]?.definition));
    const kept = freshIds();
    return html`${
        kept.length
          ? html`<h2 class="small">Not saved yet</h2>
              ${kept.map((id) => this.unsaved(id))}`
          : nothing
      }
      ${
        ready.length
          ? html`<div class="over">
                <h2 class="small">Start from a ready-made one</h2>
                ${this.all("All tangrams", "tangrams")}
              </div>
              <div class="grid ready">${ready.map((id) => this.ready(id))}</div>`
          : nothing
      }
      <div class="over">
        <h2 class="small">Start empty</h2>
        ${this.all("All parts", "parts")}
      </div>
      <div class="grid">
        ${STARTS.map(({ type, about }) =>
          startTile(
            this.hass,
            kindName(type),
            about,
            { tangrams: this.previews(type), instance: PREVIEW, mocks: GALLERY_STATES },
            () => this.empty(type),
          ),
        )}
      </div>
      <div class="more">
        <ha-button appearance="plain" @click=${() => navigate("/tangram-studio/_from")}>
          <ha-icon slot="start" icon="mdi:view-dashboard-outline"></ha-icon>A card on a dashboard
        </ha-button>
        <span class="dim"
          >Shared by someone?
          <a
            href=${importFrom("_new")}
            @click=${(event: Event) => {
              event.preventDefault();
              navigate(importFrom("_new"));
            }}
            >Import it</a
          ></span
        >
      </div>
      <tgs-part-picker
        .hass=${this.hass}
        .tangrams=${tangrams}
        .roots=${this.roots}
      ></tgs-part-picker>`;
  }

  /** Beside a heading: opens all there is of what is under it. */
  private all(label: string, what: "tangrams" | "parts") {
    return html`<ha-button size="s" appearance="plain" @click=${() => this.pick(what)}
      >${label}</ha-button
    >`;
  }

  /** One left without saving, to go on with. */
  private unsaved(id: string) {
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
  }

  /** The shown ready-made ones, each made once: a new one would be drawn again. */
  private readonly readyMade = new Map<unknown, { instance: Node; mocks: unknown }>();
  private ready(id: string) {
    const { tangrams } = this.snapshot;
    const definition = tangrams[id]!.definition as Node;
    let shown = this.readyMade.get(definition);
    if (!shown) {
      const variant = pictured(definition).variant ?? {};
      shown = {
        instance: {
          type: "custom:tangram-card",
          tangram: id,
          params: isNode(variant.params) ? variant.params : {},
          slots: isNode(variant.slots) ? variant.slots : {},
        },
        mocks: isNode(variant.states) ? mocksOf(variant.states, this.hass.states) : {},
      };
      this.readyMade.set(definition, shown);
    }
    const about = String(definition.description ?? "")
      .split(". ")[0]!
      .replace(/\.$/, "");
    return startTile(this.hass, kindName(id), about, { tangrams, ...shown }, () => this.copy(id));
  }

  private open(definition: Node, samples: Node = {}, mocks: Mocks = {}): void {
    openFresh(namesIn(this.snapshot.tangrams), { definition, samples, mocks, touched: false });
  }

  private copy(id: string): void {
    const definition = this.snapshot.tangrams[id]?.definition;
    if (isNode(definition)) this.open(without(definition, "extends"));
  }

  private empty(type: string): void {
    const render = this.starter(type);
    const own = perEntity({ tangram: "untitled", render });
    if (own) this.open(own.draft, { [own.name]: own.entity }, lit(own.entity, this.hass));
    else this.open({ render });
  }

  /** Every tangram there is, to copy, or every kind of part. */
  private pick(what: "tangrams" | "parts"): void {
    const { tangrams } = this.snapshot;
    const copied = what === "tangrams";
    this.renderRoot.querySelector<PartPicker>("tgs-part-picker")?.ask({
      title: copied ? "Start from a copy" : "Start from a part",
      ...(copied && { about: "The one you pick stays as it is.", show: "all" }),
      tangrams: copied
        ? offeredIn(tangrams).filter((id) => typeDrawn(id, tangrams) !== undefined)
        : [],
      parts: copied
        ? []
        : Object.keys(COMPONENT_LEVEL)
            .filter((type) => !NOT_ALONE.has(type))
            .map((type) => ({ value: `new:${type}`, label: kindName(type), icon: ICONS[type]! })),
      pick: (picked) => {
        const [kind, value = ""] = picked.split(":");
        if (kind === "tangram") this.copy(value);
        else this.empty(value);
      },
    });
  }

  private readonly fitter = new Fitter();

  override updated(): void {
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
      const made = DOMAINS[type] === "sensor" ? "sensor.preview_temperature" : "light.preview_lamp";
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
/** Kinds of part that are nothing outside the part they belong to. */
const NOT_ALONE = new Set(["tab", "icon", "text", "shape"]);
define("tgs-new-page", NewPage);
