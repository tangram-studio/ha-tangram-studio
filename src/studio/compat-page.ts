import { LitElement, css, html, nothing } from "lit";
import { ADAPTERS, checkAll, type Checked } from "../ha/adapters";
import type { Hass } from "../ha/types";
import { VERSION } from "../version";
import { docsLink, ui } from "./ui";

/**
 * The parts of Home Assistant's frontend this library relies on that are not promised to custom
 * cards, each checked on this Home Assistant, with what happens where
 * one is missing. A report of a break can copy the list.
 */
class CompatPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    checked: { state: true },
  };
  declare hass: Hass;
  declare checked: Checked[] | undefined;

  static override styles = [
    ui,
    css`
      :host {
        display: block;
        padding: 16px;
        max-width: 900px;
        margin: 0 auto;
      }
      ul {
        list-style: none;
        padding: 0;
        display: grid;
        gap: 8px;
      }
      li {
        padding: 12px 16px;
        border-radius: 12px;
        border: 1px solid var(--divider-color);
        background: var(--card-background-color);
      }
      .head {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 500;
      }
      .ok {
        color: var(--success-color, #43a047);
      }
      .bad {
        color: var(--tangram-error-text-color, var(--error-color));
      }
      .dim {
        color: var(--secondary-text-color);
        font-size: 14px;
      }
      code {
        font-size: 12px;
      }
    `,
  ];

  override connectedCallback(): void {
    super.connectedCallback();
    void this.check();
  }

  private async check(): Promise<void> {
    this.checked = undefined;
    this.checked = await checkAll();
  }

  private report(): string {
    const version = (this.hass as { config?: { version?: string } }).config?.version ?? "?";
    return [
      `Tangram Studio ${VERSION}`,
      `Home Assistant ${version}`,
      ...(this.checked ?? []).map(({ adapter, result }) => `${adapter.name}: ${result}`),
    ].join("\n");
  }

  override render() {
    const checked = this.checked;
    const ha = (this.hass as { config?: { version?: string } }).config?.version ?? "?";
    return html`<p>
        Tangram Studio ${VERSION === "0.0.0" ? "(development version)" : VERSION} on Home Assistant
        ${ha}
      </p>
      <p class="dim">
        What Tangram Studio uses of Home Assistant's frontend beyond what custom cards are promised.
        ${docsLink("updating/#when-home-assistant-updates", "When Home Assistant updates")}
      </p>
      <div class="bar">
        <ha-button appearance="plain" ?disabled=${!checked} @click=${() => void this.check()}
          >Check again</ha-button
        >
        <ha-button
          appearance="plain"
          ?disabled=${!checked}
          @click=${() => void navigator.clipboard?.writeText(this.report())}
        >
          <ha-icon slot="start" icon="mdi:content-copy"></ha-icon>Copy for a report
        </ha-button>
      </div>
      ${checked ? nothing : html`<p role="status">Checking…</p>`}
      <ul>
        ${(checked ?? ADAPTERS.map((adapter) => ({ adapter, result: "" }))).map(
          ({ adapter, result }) => {
            const ok = result === "ok";
            const shown =
              result === ""
                ? ""
                : ok
                  ? "Works"
                  : result === "unchecked"
                    ? "Cannot be checked without acting"
                    : result;
            return html`<li>
              <div class="head">
                ${
                  result === ""
                    ? nothing
                    : html`<ha-icon
                        class=${ok ? "ok" : result === "unchecked" ? "dim" : "bad"}
                        icon=${ok ? "mdi:check-circle" : result === "unchecked" ? "mdi:help-circle-outline" : "mdi:alert-circle"}
                      ></ha-icon>`
                }
                <span>${adapter.name}</span>
                <span class=${ok || result === "unchecked" ? "dim" : "bad"}>${shown}</span>
              </div>
              <div class="dim">Used for ${adapter.used}.</div>
              <div class="dim">
                Relies on
                ${adapter.relies.map((part, at) => html`${at ? ", " : ""}<code>${part}</code>`)}.
              </div>
              <div class="dim">Where it is missing: ${adapter.fallback}.</div>
            </li>`;
          },
        )}
      </ul>`;
  }
}
customElements.define("tgs-compat-page", CompatPage);
