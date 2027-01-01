import { define } from "../define";
import { LitElement, css, html, nothing } from "lit";
import { openWithCard, pasteSteps } from "../ha/adapters/card-clipboard";
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { loadDashboards } from "./backend";
import { recall, remember } from "./remembered";
import { choose, note, panel, ui } from "./ui";
import { useCard, useSteps, useYaml, withEntities } from "./use-model";

const domainOf = (id: string): string => id.split(".")[0]!;

/** The last dashboard opened with a card. */
const LAST = "tangram-studio:use-on";

/**
 * Puts a tangram on a dashboard: a card goes to a dashboard's editor, ready to paste; anything else,
 * or by hand, as YAML to copy with where it goes.
 */
class UseDialog extends LitElement {
  static override properties = {
    hass: { attribute: false },
    tangram: {},
    level: {},
    instance: { attribute: false },
    made: { attribute: false },
    copied: { state: true },
    opened: { state: true },
    dashboards: { state: true },
    on: { state: true },
    mine: { state: true },
  };
  declare hass: Hass;
  declare tangram: string;
  declare level: string;
  declare instance: Node;
  /** The entities it uses that this Home Assistant does not have, such as a variant's. */
  declare made: string[];
  declare copied: boolean | string;
  declare opened: boolean;
  /** The dashboards the interface can change; undefined until they are read. */
  declare dashboards: { value: string; label: string }[] | undefined;
  /** The entity of this home for each that was made up. */
  declare mine: Record<string, string>;
  /** The one to open. */
  declare on: string;

  static override styles = [
    ui,
    css`
      pre {
        max-height: 320px;
        overflow: auto;
        margin: 8px 0;
        padding: 12px;
        border-radius: 8px;
        background: var(--primary-background-color);
        font-size: 12px;
      }
      ul {
        margin: 8px 0;
        padding-inline-start: 24px;
      }
      ha-selector {
        display: block;
        margin-block: 8px;
      }
      .copied {
        min-height: 20px;
      }
    `,
  ];

  constructor() {
    super();
    this.copied = false;
    this.opened = false;
    this.made = [];
    this.on = "";
    this.mine = {};
  }

  /** Opens it afresh. */
  open(): void {
    this.copied = false;
    this.opened = true;
    // Something to start from, of the same kind.
    const { states } = this.hass;
    this.mine = Object.fromEntries(
      this.made.flatMap((id) => {
        const like = Object.keys(states).find((one) => domainOf(one) === domainOf(id));
        return like ? [[id, like]] : [];
      }),
    );
    if (this.level === "card") void this.read();
  }

  private async read(): Promise<void> {
    const all = await loadDashboards(this.hass).catch(() => []);
    this.dashboards = all
      // One that is generated whole has no place to add a card.
      .filter(({ fixed, config }) => !fixed && isNode(config) && !config.strategy)
      .map(({ title, url }) => ({ value: url, label: title }));
    const last = recall(LAST);
    this.on =
      (this.dashboards.find(({ value }) => value === last) ?? this.dashboards[0])?.value ?? "";
  }

  /** Whether a dashboard can be opened with it ready to paste. */
  private get pasted(): boolean {
    return this.level === "card" && this.dashboards?.length !== 0;
  }

  override render() {
    if (!this.instance) return nothing;
    const instance = withEntities(this.instance, this.mine) as Node;
    const text = useYaml(this.level, instance);
    const { made } = this;
    const lacking = made.filter((id) => !this.mine[id]);
    const { tab, paste } = pasteSteps(this.hass);
    return html`<ha-dialog
      .open=${this.opened}
      .headerTitle=${`Use ${this.tangram} ${this.level === "part" ? "in a tangram" : "on a dashboard"}`}
      width="medium"
      @closed=${() => {
        this.opened = false;
        this.copied = false;
      }}
    >
      ${
        this.pasted
          ? html`${choose("Dashboard", this.on, this.dashboards ?? [], (on) => (this.on = on))}
              <p>
                It opens for editing. Add a card where you want it, and press
                ${tab ? html`<strong>${tab}</strong>, then ` : nothing}<strong>${paste}</strong>.
              </p>`
          : nothing
      }
      <p class="dim">With the values the preview uses; change them to the ones you want.</p>
      ${made.map(
        (id) =>
          html`<ha-selector
            .hass=${this.hass}
            .label=${`Instead of ${id}, which is made up`}
            .selector=${{ entity: { filter: { domain: domainOf(id) } } }}
            .value=${this.mine[id]}
            @value-changed=${(event: CustomEvent<{ value?: string }>) => {
              event.stopPropagation();
              this.mine = { ...this.mine, [id]: event.detail.value ?? "" };
            }}
          ></ha-selector>`,
      )}
      ${
        lacking.length
          ? note("warning", html`Not in this Home Assistant: ${lacking.join(", ")}.`)
          : nothing
      }
      ${this.pasted ? panel("Add it by hand", this.byHand(text), { icon: "mdi:code-braces" }) : this.byHand(text)}
      <ha-dialog-footer slot="footer">
        <ha-button slot="secondaryAction" appearance="plain" @click=${() => (this.opened = false)}
          >Close</ha-button
        >
        ${
          this.pasted
            ? html`<ha-button
                slot="primaryAction"
                ?disabled=${!this.on}
                @click=${() => {
                  remember(LAST, this.on);
                  if (!openWithCard(this.on, useCard(instance))) this.dashboards = [];
                }}
              >
                Open the dashboard
              </ha-button>`
            : html`<ha-button slot="primaryAction" @click=${() => void this.copy(text)}>
                <ha-icon slot="start" icon="mdi:content-copy"></ha-icon>Copy
              </ha-button>`
        }
      </ha-dialog-footer>
    </ha-dialog>`;
  }

  /** The steps, and the YAML to paste. */
  private byHand(text: string) {
    return html`<ul>
        ${useSteps(this.level, this.tangram).map((step) => html`<li>${step}</li>`)}
      </ul>
      <pre dir="ltr" tabindex="0" aria-label="The YAML to paste">${text}</pre>
      <div class="bar">
        ${
          this.pasted
            ? html`<ha-button size="s" appearance="plain" @click=${() => void this.copy(text)}>
                <ha-icon slot="start" icon="mdi:content-copy"></ha-icon>Copy
              </ha-button>`
            : nothing
        }
        <span class="copied ${typeof this.copied === "string" ? "" : "dim"}" role="status"
          >${typeof this.copied === "string" ? this.copied : this.copied ? "Copied" : ""}</span
        >
      </div>`;
  }

  private async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.copied = true;
    } catch {
      this.copied = "The browser did not allow copying. Select the text and copy it instead.";
    }
  }
}
define("tgs-use-dialog", UseDialog);
