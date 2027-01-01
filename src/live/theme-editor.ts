// The Studio's theme editor on the documentation site: its own preview, its own way to pick a piece
// and its own settings, over the made-up entities of the Themes page. Nothing is a copy, so the site
// shows the editor as it is. What is changed is an add-on over a look, as in the Studio.
import { LitElement, css, html, nothing, unsafeCSS } from "lit";
import type { Hass } from "../ha/types";
import { define } from "../define";
import { DARK } from "../studio/dark-palette";
import { after, type MockAction } from "../studio/mock";
import { panes } from "../studio/panes";
import "../studio/piece-picker";
import type { PiecePicker, Picked } from "../studio/piece-picker";
import "../studio/settings-list";
import type { SettingsList } from "../studio/settings-list";
import { namesSet, withValueOver, type Column } from "../studio/theme-draft";
import { GALLERY_STATES } from "../studio/theme-gallery";
import {
  PRESS_PICKS,
  PRESS_WORKS,
  inspectButton,
  outsidePreview,
  ownAddOn,
  pieceHead,
  settingsOf,
  themePaneStyles,
} from "../studio/theme-pane";
import { galleryView, previewPane, themeLook } from "../studio/theme-sample";
import { ui } from "../studio/ui";
import type { Snapshot } from "../tangram/registry-client";
import { DARK_DEFAULTS, readTheme, type Theme } from "../tangram/themes";
import { LIGHT, hassWith, tangramsFrom, themesFrom } from "./live";

/** Home Assistant's buttons, as far as the editor uses them. */
class HaButton extends LitElement {
  static override properties = {
    appearance: { reflect: true },
    variant: { reflect: true },
    size: { reflect: true },
    disabled: { type: Boolean, reflect: true },
  };
  declare appearance: string;
  declare variant: string;
  declare size: string;
  declare disabled: boolean;
  static override shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static override styles = css`
    :host {
      display: inline-flex;
    }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 40px;
      padding: 0 16px;
      border: none;
      border-radius: 9999px;
      background: none;
      color: var(--primary-color);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      white-space: nowrap;
      cursor: pointer;
    }
    :host([size="s"]) button {
      min-height: 32px;
      padding: 0 12px;
    }
    :host([variant="neutral"]) button {
      color: var(--secondary-text-color);
    }
    :host([appearance="filled"]) button {
      background: color-mix(in srgb, var(--primary-color) 16%, transparent);
    }
    button:hover {
      background: color-mix(in srgb, var(--primary-color) 8%, transparent);
    }
    button:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 2px;
    }
  `;
  override render() {
    return html`<button
      type="button"
      ?disabled=${this.disabled}
      aria-pressed=${(this.getAttribute("aria-pressed") as "true" | null) ?? nothing}
    >
      <slot name="start"></slot><slot></slot>
    </button>`;
  }
}

class HaIconButton extends LitElement {
  static override properties = { label: {}, disabled: { type: Boolean, reflect: true } };
  declare label: string;
  declare disabled: boolean;
  static override shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static override styles = css`
    :host {
      display: inline-flex;
      flex: none;
    }
    button {
      display: grid;
      place-items: center;
      width: var(--ha-icon-button-size, 40px);
      height: var(--ha-icon-button-size, 40px);
      padding: 0;
      border: none;
      border-radius: 50%;
      background: none;
      color: inherit;
      cursor: pointer;
    }
    button:hover {
      background: color-mix(in srgb, currentColor 8%, transparent);
    }
    button:focus-visible {
      outline: 2px solid var(--primary-color);
    }
  `;
  override render() {
    return html`<button type="button" aria-label=${this.label} ?disabled=${this.disabled}>
      <slot></slot>
    </button>`;
  }
}
define("ha-button", HaButton);
define("ha-icon-button", HaIconButton);

const declared = (values: Record<string, string>): string =>
  Object.entries(values)
    .map(([name, value]) => `${name}:${value};`)
    .join("");

/** Says `theme-made` with what was changed, as an add-on, and with nothing in it after Start again. */
export class ThemeEditor extends LitElement {
  static override properties = {
    look: {},
    addOns: { attribute: "add-ons" },
    mode: {},
    tangrams: {},
    waiting: { type: Boolean },
    snapshot: { state: true },
    draft: { state: true },
    states: { state: true },
    dark: { state: true },
    picked: { state: true },
    inspecting: { state: true },
  };
  /** The look that is changed, by its name. */
  declare look: string;
  /** The library's add-ons on top, with spaces between them. */
  declare addOns: string;
  /** Light or dark, whatever the page is in. */
  declare mode: "light" | "dark" | null;
  declare tangrams: string;
  /** Not seen yet, as in a tab that is closed: nothing is drawn until this goes. */
  declare waiting: boolean;
  declare snapshot: Snapshot | undefined;
  declare draft: Theme;
  declare states: typeof GALLERY_STATES;
  /** What the preview is in, once it was chosen over it. */
  declare dark: boolean | undefined;
  declare picked: (Picked & { at: number }) | undefined;
  declare inspecting: boolean;
  private hass?: Hass;
  private changed = new Set<string>();
  private menus: HTMLElement[] = [];
  private readonly watch = new MutationObserver(() => {
    this.dark = undefined;
    this.requestUpdate();
  });

  static override styles = [
    ui,
    panes,
    themePaneStyles,
    css`
      :host {
        overflow: hidden;
        border-radius: 12px;
        background: var(--primary-background-color);
        color: var(--primary-text-color);
        font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif);
        font-size: 14px;
        line-height: 20px;
        text-align: start;
        -webkit-font-smoothing: antialiased;
      }
      h2 {
        margin: 0;
        font-size: 16px;
        font-weight: 500;
      }
    `,
  ];

  constructor() {
    super();
    this.look = "pill";
    this.addOns = "";
    this.mode = null;
    this.tangrams = "";
    this.waiting = false;
    this.draft = ownAddOn();
    this.states = GALLERY_STATES;
    this.inspecting = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    window.addEventListener("click", this.elsewhere, { capture: true });
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.watch.disconnect();
    window.removeEventListener("click", this.elsewhere, { capture: true });
  }

  private loading = false;
  protected override willUpdate(): void {
    if (this.waiting || this.loading) return;
    this.loading = true;
    void this.load();
  }

  private async load(): Promise<void> {
    const [tangrams, themes] = await Promise.all([
      tangramsFrom(this.tangrams),
      themesFrom(this.tangrams.replace(/[^/]*$/, "themes.json")),
    ]);
    this.hass = hassWith(tangrams, themes);
    this.snapshot = { tangrams, themes, errors: [] } as Snapshot;
  }

  private readonly elsewhere = (event: Event): void => {
    if (!event.composedPath().includes(this.renderRoot)) this.picked = undefined;
    else if (!outsidePreview(event)) return;
    this.inspecting = false;
  };

  private async inspect(on: boolean): Promise<void> {
    const open = on ? this.menus.filter((one) => one.isConnected) : [];
    this.menus = [];
    this.inspecting = on;
    await this.updateComplete;
    for (const menu of open) if (!menu.matches(":popover-open")) menu.showPopover();
  }

  private get pickers(): PiecePicker[] {
    return [...this.renderRoot.querySelectorAll<PiecePicker>("tgs-pieces")];
  }

  /** Marks the pieces that the setting pointed at shapes, while inspecting. */
  private point(name: string | undefined): void {
    for (const picker of this.pickers)
      picker.pointed = this.inspecting && picker.inSight ? name : undefined;
  }

  private play({ entity, after: change }: MockAction): void {
    if (!entity || !change) return;
    this.states = { ...this.states, [entity]: after(this.states[entity], change) };
  }

  private pick(at: number, picked: Picked | undefined): void {
    if (!picked?.again) this.changed = new Set();
    if (picked) this.picked = { ...picked, at };
    else if (this.picked?.at === at) this.picked = undefined;
  }

  private set(draft: Theme): void {
    this.draft = draft;
    this.dispatchEvent(new CustomEvent("theme-made", { detail: draft, bubbles: true }));
  }

  private again(): void {
    this.changed = new Set();
    this.states = GALLERY_STATES;
    this.picked = undefined;
    this.renderRoot.querySelector<SettingsList>("tgs-settings")?.forget(true);
    this.set(ownAddOn());
  }

  override render() {
    const { snapshot, hass, draft, picked } = this;
    const onDark = (this.mode ?? document.documentElement.dataset.theme) === "dark";
    const dark = this.dark ?? onDark;
    const colours = (to: boolean) => ({ ...LIGHT, ...(to && { ...DARK, ...DARK_DEFAULTS }) });
    const page = html`<style>
      :host {
        color-scheme: ${unsafeCSS(onDark ? "dark" : "light")};
        ${unsafeCSS(declared(colours(onDark)))}
      }
    </style>`;
    if (!snapshot || !hass) return page;
    const over = readTheme(snapshot, this.look).theme;
    const addOns = this.addOns.split(" ").filter(Boolean);
    const drawn = themeLook(hass, snapshot, draft, this.look, addOns, dark);
    drawn.style = { ...colours(dark), ...drawn.style };
    const count = namesSet(draft).size;
    const named = over?.name ?? this.look;
    const only = picked && settingsOf(picked, this.changed, drawn.style);
    return html`${page}
      ${previewPane({
        said: `In ${dark ? "dark" : "light"} mode`,
        more: inspectButton(
          this.inspecting,
          () => void this.inspect(!this.inspecting),
          () => (this.menus = this.pickers.flatMap((picker) => picker.menus())),
        ),
        dark,
        setDark: (to) => (this.dark = to),
        look: drawn,
        drawn: html`<p class="dim hint">${this.inspecting ? PRESS_PICKS : PRESS_WORKS}</p>
          ${galleryView(
            hass,
            snapshot,
            this.states,
            (action) => this.play(action),
            (part, title, at) =>
              html`<tgs-pieces
                .label=${title}
                ?inspecting=${this.inspecting}
                ?picking=${picked?.at === at}
                .drawn=${JSON.stringify([drawn.style, this.states])}
                @piece-picked=${(event: CustomEvent<Picked | undefined>) =>
                  this.pick(at, event.detail)}
                @piece-entered=${() =>
                  this.renderRoot.querySelector<HTMLElement>(".piece h3")?.focus()}
                >${part}</tgs-pieces
              >`,
          )}`,
      })}
      <aside
        aria-label="Options"
        @keydown=${(event: KeyboardEvent) => event.key === "Escape" && (this.inspecting = false)}
      >
        <div class="top">
          <div class="grow">
            <h2>${count ? `My add-on, on top of ${named}` : named}</h2>
            <div class="dim">Press any value to change it</div>
          </div>
          ${
            count || this.states !== GALLERY_STATES
              ? html`<ha-button appearance="plain" @click=${() => this.again()}
                  >Start again</ha-button
                >`
              : nothing
          }
        </div>
        <div class="scroll values">
          ${
            picked && only
              ? pieceHead(
                  picked,
                  only.names.size,
                  (steps) => this.pickers[picked.at]?.outwards(steps),
                  () => (this.picked = undefined),
                )
              : nothing
          }
          <tgs-settings
            .theme=${draft}
            .under=${over}
            .underName=${named}
            .follows=${true}
            .over=${[]}
            .editable=${true}
            .only=${only}
            @setting-point=${(event: CustomEvent<string | undefined>) => this.point(event.detail)}
            @setting-set=${(event: CustomEvent<{ name: string; column: Column; text: string }>) => {
              const { name, column, text } = event.detail;
              this.changed.add(name);
              this.set(withValueOver(draft, over, column, name, text));
            }}
          ></tgs-settings>
        </div>
      </aside>`;
  }
}
define("tangram-theme-editor", ThemeEditor);
