import { define } from "../define";
import { LitElement, css, html, nothing } from "lit";
import { kindName } from "../editor/parts-model";
import type { Hass } from "../ha/types";
import type { Node } from "../schema/check";
import type { Snapshot } from "../tangram/registry-client";
import { openFresh } from "./fresh";
import { tangramOf, viewsOf, type ViewCards } from "./from-card";
import { startStyles, startTile } from "./start-tile";
import { Fitter, choose, ui } from "./ui";
import { namesIn, type Dashboard } from "./usage";

/** The cards on the dashboards: a press opens one in the editor as a tangram, not saved yet. */
class FromPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    dashboards: { attribute: false },
    view: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  /** Undefined until they are read. */
  declare dashboards: Dashboard[] | undefined;
  /** The view whose cards are shown, by its words. */
  declare view: string | undefined;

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
      .views {
        max-width: 420px;
      }
      p {
        margin: 8px 0 16px;
      }
      .kind .stage {
        height: 140px;
      }
      .kind strong,
      .kind .dim {
        overflow-wrap: anywhere;
      }
    `,
  ];

  private memo?: { of: unknown; views: ViewCards[] };
  private get views(): ViewCards[] {
    if (this.memo?.of !== this.dashboards)
      this.memo = { of: this.dashboards, views: viewsOf(this.dashboards ?? []) };
    return this.memo!.views;
  }

  override render() {
    if (!this.dashboards) return html`<p class="dim" role="status">Reading the dashboards…</p>`;
    const { views } = this;
    if (!views.length)
      return html`<p class="dim">
        No dashboard here has a card to start from: what is there are tangrams already.
      </p>`;
    const shown = views.find(({ where }) => where === this.view) ?? views[0]!;
    return html`<div class="views">
        ${choose(
          "Dashboard",
          shown.where,
          views.map(({ where }) => ({ value: where, label: where })),
          (where) => (this.view = where),
        )}
      </div>
      <p class="dim">
        Pick a card. It stays on the dashboard as it is, until you put the saved tangram in its
        place.
      </p>
      <div class="grid">${shown.cards.map((card) => this.card(card))}</div>`;
  }

  /** Each made once: a new one would be drawn again. */
  private readonly made = new WeakMap<Node, ReturnType<FromPage["preview"]>>();
  private preview(card: Node) {
    const { draft, params } = tangramOf(card, "preview");
    return {
      definition: draft,
      samples: params,
      tangrams: { ...this.snapshot.tangrams, preview: { file: "preview", definition: draft } },
      instance: { type: "custom:tangram-card", tangram: "preview", params },
    };
  }

  private card(card: Node) {
    let made = this.made.get(card);
    if (!made) this.made.set(card, (made = this.preview(card)));
    const { definition, samples, tangrams, instance } = made;
    return startTile(
      this.hass,
      cardName(card),
      this.about(samples),
      { tangrams, instance, mocks: {} },
      () =>
        openFresh(namesIn(this.snapshot.tangrams), {
          definition,
          samples,
          mocks: {},
          touched: true,
        }),
    );
  }

  /** What tells it from the others of its kind. */
  private about({ entity, name, title, heading }: Node): string | typeof nothing {
    const text = [name, title, heading].find((one) => typeof one === "string");
    if (typeof text === "string") return text;
    if (typeof entity !== "string") return nothing;
    return String(this.hass.states[entity]?.attributes.friendly_name ?? entity);
  }

  private readonly fitter = new Fitter();
  override updated(): void {
    this.fitter.watch(this.renderRoot);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.fitter.stop();
  }
}
define("tgs-from-page", FromPage);

/** The kind of card, in words: "Button", "Vertical stack", "bubble-card". */
function cardName({ type }: Node): string {
  const text = String(type);
  if (text.startsWith("custom:tangram-"))
    return kindName(text.slice("custom:tangram-".length).replaceAll("-", "_"));
  if (text.startsWith("custom:")) return text.slice("custom:".length);
  const words = text.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
