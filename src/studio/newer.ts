import { define } from "../define";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { notify } from "../ha/adapters/app-root";
import type { Hass } from "../ha/types";
import { definitionSchema } from "../schema/tangram";
import type { Snapshot } from "../tangram/registry-client";
import { messageOf, useNew } from "./backend";
import { newerOf, type Newer } from "./newer-model";
import "./preview";
import { sampleOf } from "./tangram-tile";
import { sampleStyles, themeSample } from "./theme-sample";
import { themesOf } from "./themes";
import { note, ui } from "./ui";
import type { Root } from "./usage";

/**
 * Says at the top of the Studio that some of what is used has a newer version, and shows each.
 * `none-left` says that it went with its dialog open, and that the focus needs another place.
 */
class NewerVersions extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    roots: { attribute: false },
    opened: { state: true },
    busy: { state: true },
    problem: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  declare roots: Root[] | undefined;
  declare opened: boolean;
  declare busy: boolean;
  declare problem: string | undefined;
  private all: Newer[] = [];
  private wentWhileOpen = false;
  /** What each is drawn with, now and after, for as long as nothing changes. */
  private drawings = new Map<Newer, ReturnType<typeof sampleOf> | undefined>();

  static override styles = [
    ui,
    sampleStyles,
    css`
      .open {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 36px;
        padding: 0 16px;
        border: 1px solid currentColor;
        border-radius: 999px;
        background: none;
        color: inherit;
        font: inherit;
        font-weight: 500;
        white-space: nowrap;
        cursor: pointer;
        --mdc-icon-size: 20px;
      }
      .open:hover {
        background: color-mix(in srgb, currentColor 10%, transparent);
      }
      .open:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: 2px;
      }
      ha-dialog > p {
        margin: 0 0 16px;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        padding: 16px 0;
        border-top: 1px solid var(--divider-color);
      }
      .line {
        display: flex;
        align-items: center;
        gap: 16px;
      }
      .line > .words {
        flex: 1;
        min-width: 0;
      }
      .line p {
        margin: 0;
      }
      .line ha-button {
        flex: none;
      }
      strong {
        font-size: 16px;
        font-weight: 500;
      }
      .both {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
        margin-top: 12px;
      }
      figure {
        margin: 0;
      }
      figcaption {
        margin-bottom: 4px;
        font-size: 12px;
      }
      /* A tall one shows its top, the same of both. */
      .drawn {
        max-height: 320px;
        overflow: hidden;
        padding: 12px;
        border-radius: 12px;
        background: var(--primary-background-color);
      }
      @media (max-width: 600px) {
        .both {
          grid-template-columns: minmax(0, 1fr);
        }
        .line {
          flex-wrap: wrap;
        }
        .line > .words {
          flex-basis: 100%;
        }
      }
    `,
  ];

  constructor() {
    super();
    this.opened = false;
    this.busy = false;
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (!changed.has("snapshot") && !changed.has("roots")) return;
    this.all = newerOf(this.snapshot, this.roots);
    this.drawings.clear();
    if (this.all.length || !this.opened) return;
    this.opened = false;
    this.wentWhileOpen = true;
  }

  protected override updated(): void {
    if (!this.wentWhileOpen) return;
    this.wentWhileOpen = false;
    this.dispatchEvent(new CustomEvent("none-left"));
  }

  private async take(taken: Newer[]): Promise<void> {
    this.busy = true;
    const ids = (kind: Newer["kind"]): string[] =>
      taken.flatMap((one) => (one.kind === kind ? one.id : []));
    try {
      await useNew(this.hass, ids("tangrams"), ids("themes"));
      this.problem = undefined;
      const what = taken.length === 1 ? taken[0]!.label : `All ${taken.length}`;
      const message = `${what} now ${taken.length === 1 ? "has" : "have"} the new version.`;
      notify("tangram-studio-newer", message, "OK", () => undefined, 5000);
    } catch (error) {
      this.problem = messageOf(error);
    } finally {
      this.busy = false;
    }
    // The button that was pressed may have gone with its line.
    await this.updateComplete;
    if (this.opened && !this.renderRoot.querySelector("li ha-button:focus"))
      this.renderRoot.querySelector<HTMLElement>("li ha-button")?.focus();
  }

  override render() {
    const { all } = this;
    if (!all.length) return nothing;
    return html`<button class="open" aria-haspopup="dialog" @click=${() => (this.opened = true)}>
        <ha-icon icon="mdi:arrow-up-circle-outline"></ha-icon>
        ${all.length === 1 ? "1 newer version" : `${all.length} newer versions`}
      </button>
      ${this.opened ? this.dialog() : nothing}`;
  }

  private dialog() {
    const { all } = this;
    return html`<ha-dialog
      open
      .headerTitle=${"Newer versions"}
      width="large"
      @closed=${(event: Event) => {
        if (event.target === event.currentTarget) this.opened = false;
      }}
    >
      <p>
        An update has new versions of these. Your dashboards still have the old ones. A new version
        changes every dashboard, for everyone, and you cannot go back to the old one here.
      </p>
      ${this.problem ? note("error", this.problem) : nothing}
      <ul>
        ${repeat(
          all,
          ({ kind, id }) => `${kind} ${id}`,
          (one) => this.line(one),
        )}
      </ul>
      <ha-dialog-footer slot="footer">
        <ha-button slot="secondaryAction" appearance="plain" @click=${() => (this.opened = false)}
          >Close</ha-button
        >
        ${
          all.length > 1
            ? html`<ha-button
                slot="primaryAction"
                ?disabled=${this.busy}
                @click=${() => void this.take(all)}
                >Use all new versions</ha-button
              >`
            : nothing
        }
      </ha-dialog-footer>
    </ha-dialog>`;
  }

  private line(one: Newer) {
    const { label, kind, changed } = one;
    return html`<li>
      <div class="line">
        <div class="words">
          <strong>${label}</strong>
          <span class="dim">${kind === "themes" ? "Theme" : "Tangram"}</span>
          ${changed.map((text) => html`<p>${text}</p>`)}
        </div>
        <ha-button
          appearance="filled"
          size="s"
          ?disabled=${this.busy}
          aria-label=${`Use the new version of ${label}`}
          @click=${() => void this.take([one])}
          >Use the new version</ha-button
        >
      </div>
      <div class="both">
        <figure>
          <figcaption class="dim">Now</figcaption>
          ${this.drawn(one, this.snapshot)}
        </figure>
        <figure>
          <figcaption class="dim">New</figcaption>
          ${this.drawn(one, one.after)}
        </figure>
      </div>
    </li>`;
  }

  private drawn(one: Newer, snapshot: Snapshot) {
    const { shown } = one;
    if ("themes" in shown)
      return themeSample(
        this.hass,
        snapshot,
        shown.themes,
        themesOf(this.hass).darkMode === true,
        2,
      );
    const sample = this.sample(one, shown.tangram);
    if (!sample) return html`<p class="dim">This tangram has an error.</p>`;
    if (sample.missing.length)
      return html`<p class="dim">Nothing in this house fits ${sample.missing.join(", ")}.</p>`;
    return html`<div class="drawn" inert>
      <tgs-studio-preview
        quiet
        demo
        .hass=${this.hass}
        .tangrams=${snapshot.tangrams}
        .instance=${sample.instance}
        .mocks=${sample.mocks}
      ></tgs-studio-preview>
    </div>`;
  }

  /** The same card for both: as it is used first, or the variant that stands for it. */
  private sample(one: Newer, id: string): ReturnType<typeof sampleOf> | undefined {
    if (!this.drawings.has(one)) {
      const { hass, roots } = this;
      const { tangrams } = this.snapshot;
      const parsed = definitionSchema.safeParse(tangrams[id]?.definition);
      if (!parsed.success) return undefined;
      const definition = { ...parsed.data, thumbnail: undefined };
      this.drawings.set(one, sampleOf(id, definition, { hass, tangrams, roots }));
    }
    return this.drawings.get(one);
  }
}
define("tgs-newer", NewerVersions);
