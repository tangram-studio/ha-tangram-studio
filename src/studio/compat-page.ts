import { define } from "../define";
import { LitElement, css, html, nothing } from "lit";
import { ADAPTERS, checkAll, type Checked } from "../ha/adapters";
import type { Hass } from "../ha/types";
import { VERSION } from "../version";
import { docsLink, panel, ui } from "./ui";

/** Broken, not checked, works. */
const COLOR = ["bad", "unchecked", "ok"];
const ICON = ["mdi:alert-circle", "mdi:help-circle-outline", "mdi:check-circle"];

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
      /* Only what is wrong stands out from the rest, by its text too. */
      .ok ha-icon {
        color: var(--success-color, #43a047);
      }
      .bad ha-icon {
        color: var(--error-color);
      }
      .bad .said {
        color: var(--tangram-error-text-color, var(--error-color));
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
      ${(checked ?? ADAPTERS.map((adapter) => ({ adapter, result: "" })))
        // What is wrong comes first.
        .map((one) => ({
          ...one,
          rank: one.result === "ok" || one.result === "" ? 2 : one.result === "unchecked" ? 1 : 0,
        }))
        .sort((a, b) => Number(b.rank === 0) - Number(a.rank === 0))
        .map(
          ({ adapter, result, rank }) =>
            html`<div class=${COLOR[rank]!}>
              ${panel(
                adapter.name,
                html`${rank === 0 ? html`<p>${result}</p>` : nothing}
                  <p>Used for ${adapter.used}.</p>
                  <p>
                    Relies on
                    ${adapter.relies.map((part, at) => html`${at ? ", " : ""}<code>${part}</code>`)}.
                  </p>
                  <p>Where it is missing: ${adapter.fallback}.</p>`,
                {
                  icon: result === "" ? "mdi:progress-clock" : ICON[rank]!,
                  said:
                    result === ""
                      ? "Checking…"
                      : rank === 2
                        ? "Works"
                        : rank === 1
                          ? "Only checked when it is used"
                          : result,
                },
              )}
            </div>`,
        )}`;
  }
}
define("tgs-compat-page", CompatPage);
