import { define } from "../define";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import "../components/frame";
import type { Hass } from "../ha/types";
import type { Node } from "../schema/check";
import { resolveInstance, type Resolved, type Tangrams } from "../tangram/resolve";
import {
  interceptedActions,
  mockedHass,
  templatesOnMocks,
  type MockAction,
  type Mocks,
} from "./mock";
import { annotate } from "./builder-model";
import { TICK, meanwhile, nextStop, sentOff, travelled, type Travel } from "./travel";
import { LiveController } from "./live";
import { note, ui } from "./ui";

/** An instance, drawn as a dashboard draws it. */
export class StudioPreview extends LitElement {
  static override properties = {
    explain: { attribute: false },
    hass: { attribute: false },
    tangrams: { attribute: false },
    instance: { attribute: false },
    quiet: { type: Boolean },
    mocks: { attribute: false },
    builder: { type: Boolean },
    demo: { type: Boolean },
    hiding: { type: Boolean },
  };
  declare hass: Hass;
  declare tangrams: Tangrams;
  declare instance: Node;
  /** Only the component; errors in one line. */
  declare quiet: boolean;
  /**
   * Made-up entity states; actions on them come out as `mock-action` events instead. In a demo,
   * actions on any entity do.
   */
  declare mocks: Mocks | undefined;
  /** For the visual builder: every component drawn says which part it is (`$at`). */
  declare builder: boolean;
  /** Always a demo, whatever the Studio's switch says, as a variant is. */
  declare demo: boolean;
  /** What a dashboard hides is hidden here too, in place of being shown and marked. */
  declare hiding: boolean;
  /** An error in the words of the page it is on, such as with a way to the part it is about. */
  declare explain: ((error: string) => unknown) | undefined;
  private readonly switch = new LiveController(this);
  /** Whether presses stay in the preview: a demo, unless the Studio is live and this may be. */
  get demoing(): boolean {
    return this.demo || !this.switch.live;
  }
  private wasDemo?: boolean;
  private marked?: { from: unknown; config: unknown };
  private shownHass?: Hass;
  /** A pop-up opened in the preview opens here, with its themes and made-up states. */
  readonly popupHost = true;
  private onAction = (event: Event): void => {
    const mocks = this.mocks ?? {};
    const demo = this.demoing;
    if (!demo && !Object.keys(mocks).length) return;
    const detail = (event as CustomEvent<{ config: Record<string, unknown>; action: string }>)
      .detail;
    const caught = interceptedActions(detail.config, detail.action, mocks, this.shownHass!, demo);
    if (!caught.length) return;
    event.stopPropagation();
    caught.forEach(this.report);
  };
  /** A more-info asked for directly, not through an action, stays in a demo too. */
  private onMoreInfo = (event: Event): void => {
    if (!this.demoing) return;
    event.stopPropagation();
    const entity = (event as CustomEvent<{ entityId?: string }>).detail?.entityId ?? "";
    this.report({ entity, text: "would open its more-info dialog" });
  };
  private tell(action: MockAction): void {
    this.dispatchEvent(new CustomEvent("mock-action", { detail: action }));
  }
  /** Where covers and valves are on their way, kept once they stop, and what is waited for. */
  private readonly travels = new Map<string, Travel>();
  private readonly waits = new Map<string, ReturnType<typeof setTimeout>>();

  /** Plays an action, with all the steps of one that takes its time. */
  play(action: MockAction): void {
    const { entity } = action;
    const now = this.shownHass?.states[entity];
    if (action.after) this.wait(entity);
    if (action.stops || !now) return this.tell(action);
    const travel = sentOff(now, action, this.travels.get(entity));
    if (travel) {
      this.travels.set(entity, travel);
      this.tell({ ...action, after: travelled(travel, now) });
      return this.wait(entity, TICK, () => this.goOn(entity));
    }
    const passing = meanwhile(now, action.after);
    if (!passing) return this.tell(action);
    this.tell({ ...action, after: passing.first });
    this.wait(entity, passing.wait, () => {
      if (this.shownHass?.states[entity]?.state !== passing.first.state) return;
      this.tell({ entity, text: action.text, after: passing.then, step: true });
    });
  }
  private report = (action: MockAction): void => this.play(action);

  private goOn(entity: string): void {
    const now = this.shownHass?.states[entity];
    const travel = this.travels.get(entity);
    // It was given another state meanwhile, as by another variant.
    if (!now || !travel || now.state !== travel.way) return;
    const next = nextStop(travel);
    this.travels.set(entity, next);
    this.tell({ entity, text: "", after: travelled(next, now), step: true });
    if (next.at !== next.to) this.wait(entity, TICK, () => this.goOn(entity));
  }

  /** In place of what was waited for, if anything. */
  private wait(entity: string, time?: number, then?: () => void): void {
    clearTimeout(this.waits.get(entity));
    this.waits.delete(entity);
    if (then) this.waits.set(entity, setTimeout(then, time));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const entity of [...this.waits.keys()]) this.wait(entity);
  }

  constructor() {
    super();
    this.addEventListener("hass-action", this.onAction);
    this.addEventListener("hass-more-info", this.onMoreInfo);
  }
  private result?: Resolved;
  private good?: Extract<Resolved, { ok: true }>["config"];

  static override styles = [
    ui,
    css`
      :host {
        display: block;
      }
      ha-alert {
        margin-top: 8px;
      }
      /* Live: presses here reach Home Assistant, so it says so, in its own colour. */
      .live {
        outline: 2px solid var(--error-color, #db4437);
        outline-offset: 4px;
        border-radius: var(--ha-card-border-radius, 12px);
      }
      .badge {
        display: inline-block;
        margin-bottom: 8px;
        padding: 0 8px;
        border-radius: 999px;
        font-size: 12px;
        line-height: 18px;
        color: var(--text-primary-color, #fff);
        background: var(--error-color, #db4437);
      }
      .real {
        color: var(--secondary-text-color);
        font-size: 12px;
      }
    `,
  ];

  protected override willUpdate(changed: PropertyValues): void {
    const demo = this.demoing;
    if (changed.has("hass") || changed.has("mocks") || demo !== this.wasDemo)
      this.shownHass = mockedHass(this.hass, this.mocks ?? {}, this.report, demo);
    this.wasDemo = demo;
    if (!changed.has("tangrams") && !changed.has("instance")) return;
    const before = changed.get("instance") as Node | undefined;
    if (before && this.waits.size && JSON.stringify(before) !== JSON.stringify(this.instance))
      for (const entity of [...this.waits.keys()]) this.wait(entity);
    if (before && before.tangram !== this.instance.tangram) delete this.good;
    this.result = resolveInstance(this.instance, this.tangrams);
    if (this.result.ok) this.good = this.result.config;
  }

  private markedConfig(config: unknown): unknown {
    const { marked } = this;
    if (marked && marked.from === config) return marked.config;
    const annotated = annotate(config);
    this.marked = { from: config, config: annotated };
    return annotated;
  }

  override render() {
    const errors = this.result && !this.result.ok ? this.result.errors : [];
    // Templates and Home Assistant's conditions are worked out by Home Assistant, which never sees
    // the states made up here.
    const real = this.good ? templatesOnMocks(this.good, this.mocks ?? {}) : [];
    const live = !this.demoing;
    return html`${live ? html`<span class="badge">Live</span>` : nothing}${
      this.good
        ? html`<tgs-frame
            class=${live ? "live" : ""}
            .hass=${this.shownHass}
            .config=${this.builder ? this.markedConfig(this.good) : this.good}
            dir=${document.documentElement.dir === "rtl" ? "rtl" : "ltr"}
            ?editing=${!this.hiding}
          ></tgs-frame>`
        : nothing
    }
    ${
      errors.length === 0
        ? nothing
        : this.quiet
          ? html`<p class="dim">${errors[0]}</p>`
          : note(
              "error",
              html`${this.good ? "Showing the last version that works." : nothing}
                <ul class="errors">
                  ${errors.map((error) => html`<li>${this.explain?.(error) ?? error}</li>`)}
                </ul>`,
            )
    }
    ${
      real.length
        ? html`<p class="real">
            Templates and Home Assistant's conditions read the real ${real.join(", ")}: Home
            Assistant works them out, and it does not see made-up states.
          </p>`
        : nothing
    }`;
  }
}
define("tgs-studio-preview", StudioPreview);
