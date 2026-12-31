import { css, html, nothing } from "lit";
import { repeat } from "lit/directives/repeat.js";
import type { Hass } from "../ha/types";
import { plainName } from "../tangram/extend";
import type { Snapshot } from "../tangram/registry-client";
import type { Node } from "../schema/check";
import { sourcesIn } from "../tangram/resolve";
import { draftPathOf } from "./builder-model";
import type { Path } from "./draft";
import { pictured, yoursIn, yoursOf } from "./library";
import { after, type MockAction, type Mocks } from "./mock";
import {
  demoEntities,
  demoFor,
  nameOf,
  readCards,
  shownAs,
  variantsOf,
  withAdded,
  withMoved,
  writeCards,
  type MyCard,
  type Shown,
} from "./my-cards-model";
import "./part-picker";
import type { PartPicker } from "./part-picker";
import { recall, remember } from "./remembered";
import { keepSeen } from "./seen";
import { choose, tick } from "./ui";
import { choicesIn, type Root } from "./usage";

const CARDS = "tangram-studio:theme-cards";

export const myCardsStyles = css`
  .previews .caption {
    display: flex;
    align-items: center;
    gap: 4px;
    /* As high as its buttons, so that Arrange moves nothing. */
    height: 32px;
    --ha-icon-button-size: 32px;
  }
  .previews .caption .grow {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .nothing-yet {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 32px 16px;
    text-align: center;
  }
  .nothing-yet p {
    margin: 0;
    max-width: 320px;
  }
  .chosen {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
`;

interface Host {
  hass: Hass;
  snapshot: Snapshot;
  roots: readonly Root[] | undefined;
  renderRoot: ParentNode;
  /** The piece picked in one of them, which goes when they change places. */
  picked: unknown;
  requestUpdate(): void;
}

/** The Themes page's "My cards": what is in it, the page's drawings of it, and its dialogs. */
export class MyCards {
  private readonly host: Host;
  private cards = readCards(recall(CARDS));
  /** What presses made of each card's states, by its key. */
  private pressed: Readonly<Record<number, Mocks>> = {};
  /** Whether each card has its buttons. */
  private arranging = false;
  private adding: { tangram: string; variants: string[]; on: ReadonlySet<string> } | undefined;
  private changing: number | undefined;
  /** The inputs that one of the home's own is being picked for; the card stays as it is until then. */
  private readonly owning = new Set<string>();
  private readonly made = new Map<number, { of: unknown[]; shown: Shown }>();

  constructor(host: Host) {
    this.host = host;
  }

  get empty(): boolean {
    return !this.cards.length;
  }
  /** Another one whenever something else is drawn. */
  get drawn(): readonly unknown[] {
    return [this.cards, this.pressed];
  }
  get played(): boolean {
    return Object.keys(this.pressed).length > 0;
  }
  /** Whether an entity of the home is in one of them. */
  get real(): boolean {
    const demo = demoEntities(this.host.snapshot.tangrams);
    return this.cards.some(({ entities = {} }) =>
      Object.values(entities).some((id) => id && !demo[id]),
    );
  }
  again(): void {
    this.pressed = {};
    this.host.requestUpdate();
  }

  private set(cards: MyCard[]): void {
    this.cards = cards;
    this.host.picked = undefined;
    if (!cards.length) this.arranging = false;
    remember(CARDS, writeCards(cards));
    this.host.requestUpdate();
  }

  private shown(card: MyCard): Shown {
    const { hass, snapshot } = this.host;
    const known = this.made.get(card.key);
    const of = [card, snapshot.tangrams];
    if (known?.of.every((one, at) => one === of[at])) return known.shown;
    const shown = shownAs(card, snapshot.tangrams, hass.states);
    this.made.set(card.key, { of, shown });
    return shown;
  }

  private readonly states = new WeakMap<Mocks, WeakMap<Mocks, Mocks>>();
  /** The same object while nothing in it changed, so that a card is not worked out again. */
  private statesOf(card: MyCard, { mocks }: Shown): Mocks {
    const pressed = this.pressed[card.key];
    if (!pressed) return mocks;
    const known = this.states.get(mocks) ?? new WeakMap<Mocks, Mocks>();
    this.states.set(mocks, known);
    const now = known.get(pressed) ?? { ...mocks, ...pressed };
    known.set(pressed, now);
    return now;
  }

  private play(card: MyCard, shown: Shown, { entity, after: change }: MockAction): void {
    if (!entity || !change) return;
    const now = this.statesOf(card, shown)[entity];
    this.pressed = {
      ...this.pressed,
      [card.key]: { ...this.pressed[card.key], [entity]: after(now, change) },
    };
    this.host.requestUpdate();
  }

  private add(): void {
    const { tangrams } = this.host.snapshot;
    this.host.renderRoot.querySelector<PartPicker>("tgs-part-picker")?.ask({
      title: "Add a card",
      tangrams: choicesIn(tangrams),
      parts: [],
      partsLast: true,
      pick: (picked) => {
        const tangram = picked.slice("tangram:".length);
        const variants = variantsOf(tangram, tangrams);
        if (variants.length < 2) return this.set(withAdded(this.cards, tangram, variants));
        const definition = tangrams[tangram]!.definition as { variants: Record<string, unknown> };
        const { variant } = pictured(definition);
        const first = variants.find((name) => definition.variants[name] === variant);
        this.adding = { tangram, variants, on: new Set([first ?? variants[0]!]) };
        this.host.requestUpdate();
      },
    });
  }

  /** The buttons over the cards. */
  bar() {
    if (this.empty) return nothing;
    return html`<div class="bar tools">
      <ha-button size="s" appearance="plain" @click=${() => this.add()}>
        <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add
      </ha-button>
      <ha-button
        size="s"
        appearance=${this.arranging ? "filled" : "plain"}
        @click=${() => {
          this.arranging = !this.arranging;
          this.host.requestUpdate();
        }}
        >${this.arranging ? "Done" : "Arrange"}</ha-button
      >
    </div>`;
  }

  view(around: (part: unknown, title: string, index: number) => unknown) {
    const { hass, snapshot } = this.host;
    if (this.empty)
      return html`<div class="nothing-yet">
        <p class="dim">
          See a theme on tangrams of your choice. They are drawn with made-up entities, and kept in
          this browser.
        </p>
        <ha-button @click=${() => this.add()}>
          <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add a card
        </ha-button>
      </div>`;
    return repeat(
      this.cards,
      ({ key }) => key,
      (card, index) => {
        const shown = this.shown(card);
        const part = html`<tgs-studio-preview
          quiet
          demo
          hiding
          builder
          .hass=${hass}
          .tangrams=${snapshot.tangrams}
          .instance=${shown.instance}
          .mocks=${this.statesOf(card, shown)}
          @mock-action=${(event: CustomEvent<MockAction>) => this.play(card, shown, event.detail)}
        ></tgs-studio-preview>`;
        return html`<figure>
          <figcaption class="dim caption">
            <span class="grow" title=${shown.title}>${shown.title}</span>
            ${this.arranging ? this.buttons(card, shown, index) : nothing}
          </figcaption>
          ${shown.problem ? html`<p class="dim">${shown.problem}</p>` : around(part, shown.title, index)}
        </figure>`;
      },
    );
  }

  private buttons(card: MyCard, { title, inputs }: Shown, index: number) {
    const button = (label: string, icon: string, run: () => void, disabled = false) =>
      html`<ha-icon-button
        .label=${`${label}: ${title}`}
        title=${label}
        ?disabled=${disabled}
        @click=${run}
        ><ha-icon icon=${icon}></ha-icon
      ></ha-icon-button>`;
    const move = (by: -1 | 1) => () => this.set(withMoved(this.cards, card.key, by));
    return html`${
      inputs.length
        ? button("Entities", "mdi:shape-outline", () => {
            this.changing = card.key;
            this.host.requestUpdate();
          })
        : nothing
    }
    ${button("Up", "mdi:arrow-up", move(-1), index === 0)}
    ${button("Down", "mdi:arrow-down", move(1), index === this.cards.length - 1)}
    ${button("Remove", "mdi:close", () => this.set(this.cards.filter((one) => one !== card)))}`;
  }

  /** The tangram that the card at `at` is changed by, and the part of it that draws a piece. */
  source(at: number, piece: Path): { tangram: string; part: Path } | undefined {
    const { snapshot, roots } = this.host;
    const { tangrams } = snapshot;
    const card = this.cards[at];
    const shown = card && this.shown(card);
    if (!shown?.instance) return undefined;
    // One of the library's is not changed itself: yours made from it is, once there is one.
    const tangram = yoursOf(card.tangram, tangrams, yoursIn(tangrams, roots)) ?? card.tangram;
    const { render } = tangrams[tangram]!.definition as { render: unknown };
    keepSeen(tangram, { samples: shown.instance.params as Node, mocks: shown.mocks });
    return { tangram, part: draftPathOf(render, piece, sourcesIn(shown.instance, tangrams)) };
  }
  /** After its tangram was open to change, a card of the library's is yours, once there is one. */
  makeYours(at: number): void {
    const { snapshot, roots } = this.host;
    const { tangrams } = snapshot;
    const card = this.cards[at];
    const tangram = card && yoursOf(card.tangram, tangrams, yoursIn(tangrams, roots));
    if (tangram) this.set(this.cards.map((one) => (one === card ? { ...one, tangram } : one)));
  }

  /** Beside the previews, not in them, so that they are not drawn in the theme that is shown. */
  dialogs() {
    const { hass, snapshot, roots } = this.host;
    return html`<tgs-part-picker
        .hass=${hass}
        .tangrams=${snapshot.tangrams}
        .roots=${roots}
      ></tgs-part-picker>
      ${this.whichVariants()} ${this.whichEntities()}`;
  }

  private whichVariants() {
    const { adding } = this;
    const set = (on: ReadonlySet<string>) => {
      this.adding = { ...adding!, on };
      this.host.requestUpdate();
    };
    const all = adding !== undefined && adding.on.size === adding.variants.length;
    const close = () => {
      this.adding = undefined;
      this.host.requestUpdate();
    };
    return html`<ha-dialog
      .open=${adding !== undefined}
      .headerTitle=${adding ? `Add ${plainName(adding.tangram)}` : ""}
      width="small"
      @closed=${close}
    >
      ${
        adding
          ? html`<p class="dim">One card for each variant.</p>
              ${tick("All of them", all, (on) => set(new Set(on ? adding.variants : [])))}
              ${adding.variants.map((name) =>
                tick(name, adding.on.has(name), (on) =>
                  set(
                    new Set(
                      adding.variants.filter((one) => (one === name ? on : adding.on.has(one))),
                    ),
                  ),
                ),
              )}`
          : nothing
      }
      <ha-dialog-footer slot="footer">
        <ha-button slot="secondaryAction" appearance="plain" @click=${close}>Cancel</ha-button>
        <ha-button
          slot="primaryAction"
          ?disabled=${!adding?.on.size}
          @click=${() => {
            const { tangram, variants, on } = adding!;
            this.adding = undefined;
            this.set(
              withAdded(
                this.cards,
                tangram,
                variants.filter((name) => on.has(name)),
              ),
            );
          }}
          >Add</ha-button
        >
      </ha-dialog-footer>
    </ha-dialog>`;
  }

  private whichEntities() {
    const card = this.cards.find(({ key }) => key === this.changing);
    const shown = card && this.shown(card);
    const { hass, snapshot } = this.host;
    const demo = demoEntities(snapshot.tangrams);
    const give = (name: string, id: string) => {
      const entities = { ...card!.entities, [name]: id };
      this.owning.delete(name);
      const pressed = { ...this.pressed };
      delete pressed[card!.key];
      this.pressed = pressed;
      this.set(this.cards.map((one) => (one === card ? { ...one, entities } : one)));
    };
    const close = () => {
      this.changing = undefined;
      this.owning.clear();
      this.host.requestUpdate();
    };
    return html`<ha-dialog
      .open=${card !== undefined}
      .headerTitle=${shown ? `Entities of ${shown.title}` : ""}
      width="small"
      @closed=${(event: Event) => event.target === event.currentTarget && close()}
    >
      <div class="chosen">
        ${shown?.inputs.map(({ name, label, domain, has }) => {
          const made = demoFor(domain, { ...demo, ...shown.mocks });
          const known =
            !this.owning.has(name) && (has === "" || Boolean(demo[has] ?? shown.mocks[has]));
          const listed = made.some(({ value }) => value === has);
          // One of the same name stands for it in the list.
          const alias = nameOf(has, shown.mocks[has]);
          const at = listed ? has : made.find((one) => one.label === alias)?.value;
          return html`${choose(
            label,
            known ? (at ?? "") : OWN,
            [...made, { value: OWN, label: "One of my own" }],
            (id) => {
              if (id !== OWN) return give(name, id);
              this.owning.add(name);
              this.host.requestUpdate();
            },
          )}
          ${
            known
              ? nothing
              : html`<ha-selector
                  .hass=${hass}
                  .label=${`${label}, one of my own`}
                  .selector=${{ entity: domain === undefined ? {} : { filter: { domain } } }}
                  .value=${this.owning.has(name) ? "" : has}
                  @value-changed=${(event: CustomEvent<{ value?: string }>) => {
                    event.stopPropagation();
                    if (event.detail.value) give(name, event.detail.value);
                  }}
                ></ha-selector>`
          }`;
        })}
      </div>
      <p class="dim">Your own are only read: a press in the preview changes nothing at home.</p>
      <ha-dialog-footer slot="footer">
        <ha-button slot="primaryAction" @click=${close}>Done</ha-button>
      </ha-dialog-footer>
    </ha-dialog>`;
  }
}
const OWN = "own";
