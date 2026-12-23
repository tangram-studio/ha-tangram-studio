import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import type { Hass } from "../ha/types";
import { idOf } from "../tangram/resolve";
import { registry, type Snapshot } from "../tangram/registry-client";
import { loadHaElements } from "../ha/adapters/forms";
import { loadDashboards, navigate } from "./backend";
import "./editor-page";
import "./list-page";
import "./import-page";
import "./new-page";
import "./compat-page";
import "./themes-page";
import { ui } from "./ui";
import { reuseAdvice } from "./reuse";
import { rootsOf, type Dashboard, type Root } from "./usage";

export interface StudioProps {
  hass?: Hass;
  narrow?: boolean;
  route?: { prefix: string; path: string };
}

/** The Studio: lists the tangrams, makes new ones and edits them. */
class TangramStudioApp extends LitElement {
  static override properties = {
    hass: { attribute: false },
    narrow: { type: Boolean },
    route: { attribute: false },
    ready: { state: true },
    snapshot: { state: true },
    roots: { state: true },
    dashboards: { state: true },
  };
  declare hass: Hass | undefined;
  declare narrow: boolean | undefined;
  declare route: StudioProps["route"];
  declare ready: boolean;
  declare snapshot: Snapshot | undefined;
  /** Where tangrams are used; undefined until the dashboards are read. */
  declare roots: Root[] | undefined;
  /** The dashboards, as last read; undefined until then. */
  declare dashboards: Dashboard[] | undefined;
  private unsubscribe: (() => void) | undefined;

  static override styles = [
    ui,
    css`
      :host {
        display: flex;
        flex-direction: column;
        height: 100vh;
        height: 100dvh;
        background: var(--primary-background-color);
      }
      header {
        position: relative;
        display: flex;
        align-items: center;
        gap: 8px;
        flex: none;
        height: var(--header-height, 56px);
        padding: 0 12px;
        background: var(--app-header-background-color, var(--primary-color));
        color: var(--app-header-text-color, #fff);
        border-bottom: var(--app-header-border-bottom, none);
      }
      header ha-icon-button {
        --ha-icon-button-size: 48px;
        --mdc-icon-size: 24px;
        color: inherit;
      }
      h1 {
        margin: 0;
        font-size: 20px;
        font-weight: 400;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      main {
        flex: 1;
        min-height: 0;
        overflow: auto;
      }
      .where {
        flex: none;
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      h1.hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
      /* As Home Assistant's tabbed pages: in the header, centred; on a phone, a bar at the bottom. */
      header .tabs {
        display: flex;
        position: absolute;
        inset-inline: 0;
        justify-content: center;
        height: 100%;
        pointer-events: none;
      }
      .tabs a {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 32px;
        color: var(--app-header-text-color, var(--primary-text-color));
        font-size: 14px;
        text-decoration: none;
        white-space: nowrap;
        border-bottom: 2px solid transparent;
        pointer-events: auto;
      }
      .tabs a[aria-current="page"] {
        color: var(--primary-color);
        border-bottom-color: var(--primary-color);
      }
      .tabs a:hover {
        background: var(--secondary-background-color);
      }
      .tabs a:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: -2px;
      }
      :host > .tabs {
        display: flex;
        flex: none;
        justify-content: space-around;
        padding-bottom: env(safe-area-inset-bottom);
        border-top: 1px solid var(--divider-color);
        background: var(--app-header-background-color, var(--primary-background-color));
      }
      :host > .tabs a {
        flex: 1;
        flex-direction: column;
        justify-content: center;
        gap: 4px;
        height: 56px;
        padding: 0 8px;
        font-size: 12px;
        border-bottom: none;
      }
      .loading {
        padding: 24px;
      }
    `,
  ];

  constructor() {
    super();
    this.ready = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // The Studio's own words are English, so it reads left to right; its previews keep the
    // dashboard's direction (see preview.ts).
    this.dir = "ltr";
    void loadHaElements().then(() => (this.ready = true));
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  protected override updated(changed: PropertyValues): void {
    if (!this.hass || !this.isConnected) return;
    this.unsubscribe ??= registry.subscribe(this.hass, (snapshot) => (this.snapshot = snapshot));
    // A renamed tangram is found by its old name, and shown by its new one.
    const now = this.snapshot && idOf(this.pageId, this.snapshot.tangrams);
    if (now !== undefined && now !== this.pageId) navigate(`/tangram-studio/${now}`, true);
    if (changed.has("route") || !this.roots) void this.readDashboards();
    if (changed.has("route") && this.shown !== undefined && this.shown !== this.pageId) {
      // Another page: focus goes to its heading, if the press that led there left it nowhere.
      let active: Element | null = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      if (!active || active === document.body || !active.isConnected)
        this.renderRoot.querySelector<HTMLElement>("h1")?.focus();
    }
    this.shown = this.pageId;
  }

  /** The page last shown. */
  private shown: string | undefined;

  private reading = false;
  private async readDashboards(): Promise<void> {
    if (this.reading || !this.hass) return;
    this.reading = true;
    // The pages wait for the uses, but not for ever.
    const enough = setTimeout(() => (this.roots ??= []), 10000);
    try {
      this.dashboards = await loadDashboards(this.hass);
      this.roots = rootsOf(this.dashboards);
    } catch {
      this.roots ??= [];
    } finally {
      clearTimeout(enough);
      this.reading = false;
    }
  }

  private get pageId(): string {
    return decodeURIComponent((this.route?.path ?? "").replaceAll("/", ""));
  }

  override render() {
    const { hass, snapshot, ready } = this;
    const page = this.pageId;
    const tab = TABS.find(({ path }) => path === page);
    const title = tab?.label ?? TITLES[page] ?? page;
    return html`<header>
        ${
          tab
            ? html`<ha-menu-button .hass=${hass} .narrow=${this.narrow ?? false}></ha-menu-button>`
            : html`<ha-icon-button
                .label=${"Back to all tangrams"}
                @click=${() => navigate("/tangram-studio")}
              >
                <ha-icon icon="mdi:arrow-left"></ha-icon>
              </ha-icon-button>`
        }
        <h1 tabindex="-1" class=${tab && !this.narrow ? "hidden" : ""}>${title}</h1>
        ${this.where(page)} ${tab && !this.narrow ? this.tabs(page) : nothing}
      </header>
      <main>
        ${
          hass && snapshot && ready && (this.roots || !this.waits(page))
            ? this.page(page, hass, snapshot)
            : html`<p class="loading">Loading…</p>`
        }
      </main>
      ${tab && this.narrow ? this.tabs(page) : nothing}`;
  }

  /** Where the tangram being edited is kept, small beside its name. */
  private where(page: string) {
    const entry = this.snapshot?.tangrams[page];
    if (!entry) return nothing;
    const where =
      entry.origin === "shipped" ? "Standard" : entry.origin === "studio" ? "Studio" : entry.file;
    return html`<span class="where">${where}</span>`;
  }

  /** The Studio's three pages, as Home Assistant's own tabbed pages show theirs. */
  private tabs(page: string) {
    return html`<nav class="tabs" aria-label="Tangram Studio">
      ${TABS.map(
        ({ path, label, icon }) =>
          html`<a
            href="/tangram-studio/${path}"
            aria-current=${path === page ? "page" : "false"}
            @click=${(event: MouseEvent) => {
              if (event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              navigate(`/tangram-studio/${path}`);
            }}
          >
            <ha-icon icon=${icon}></ha-icon><span>${label}</span>
          </a>`,
      )}
    </nav>`;
  }

  /**
   * Whether a page can only be drawn once the dashboards are read: a tangram opens with what its
   * first use gives it. The list says the names meanwhile.
   */
  private waits(page: string): boolean {
    return !(page in TITLES) && !TABS.some(({ path }) => path === page);
  }

  private page(page: string, hass: Hass, snapshot: Snapshot) {
    if (page === "") {
      return html`<tgs-list-page
        .hass=${hass}
        .snapshot=${snapshot}
        .roots=${this.roots}
        .advice=${this.dashboards && reuseAdvice(this.dashboards, snapshot.tangrams)}
      ></tgs-list-page>`;
    }
    if (page === "_new") {
      return html`<tgs-new-page .hass=${hass} .snapshot=${snapshot}></tgs-new-page>`;
    }
    if (page === "_themes") {
      return html`<tgs-themes-page .hass=${hass} .snapshot=${snapshot}></tgs-themes-page>`;
    }
    if (page === "_compatibility") {
      return html`<tgs-compat-page .hass=${hass}></tgs-compat-page>`;
    }
    if (page === "_import") {
      return html`<tgs-import-page .hass=${hass} .snapshot=${snapshot}></tgs-import-page>`;
    }
    return html`<tgs-editor-page
      .hass=${hass}
      .snapshot=${snapshot}
      .roots=${this.roots}
      .tangram=${page}
    ></tgs-editor-page>`;
  }
}
customElements.define("tangram-studio-app", TangramStudioApp);

const TABS = [
  { path: "", label: "Tangrams", icon: "mdi:puzzle-outline" },
  { path: "_themes", label: "Themes", icon: "mdi:palette-outline" },
  { path: "_compatibility", label: "Compatibility", icon: "mdi:stethoscope" },
];
const TITLES: Record<string, string> = { _new: "New tangram", _import: "Import tangrams" };

/** Puts the Studio in the panel; the result passes on what Home Assistant gives it. */
export function mountStudio(host: HTMLElement): (props: StudioProps) => void {
  const app = document.createElement("tangram-studio-app") as TangramStudioApp;
  host.replaceChildren(app);
  return (props) => Object.assign(app, props);
}
