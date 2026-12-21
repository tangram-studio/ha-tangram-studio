import { LitElement, css, html, nothing } from "lit";
import type { Node } from "../schema/check";
import { ui } from "./ui";
import { useSteps, useYaml } from "./use-model";

/** The YAML that puts a tangram on a dashboard, to copy, with where it goes. */
class UseDialog extends LitElement {
  static override properties = {
    tangram: {},
    level: {},
    instance: { attribute: false },
    copied: { state: true },
    opened: { state: true },
  };
  declare tangram: string;
  declare level: string;
  declare instance: Node;
  declare copied: boolean | string;
  declare opened: boolean;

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
      .copied {
        min-height: 20px;
      }
    `,
  ];

  constructor() {
    super();
    this.copied = false;
    this.opened = false;
  }

  /** Opens it afresh. */
  open(): void {
    this.copied = false;
    this.opened = true;
  }

  override render() {
    if (!this.instance) return nothing;
    const text = useYaml(this.level, this.instance);
    return html`<ha-dialog
      .open=${this.opened}
      .headerTitle=${`Use ${this.tangram} on a dashboard`}
      width="medium"
      @closed=${() => {
        this.opened = false;
        this.copied = false;
      }}
    >
      <p class="dim">With the values the preview uses; change them to the ones you want.</p>
      <ul>
        ${useSteps(this.level, this.tangram).map((step) => html`<li>${step}</li>`)}
      </ul>
      <pre dir="ltr" tabindex="0" aria-label="The YAML to paste">${text}</pre>
      <p class="copied ${typeof this.copied === "string" ? "" : "dim"}" role="status">
        ${typeof this.copied === "string" ? this.copied : this.copied ? "Copied" : ""}
      </p>
      <ha-dialog-footer slot="footer">
        <ha-button slot="secondaryAction" appearance="plain" @click=${() => (this.opened = false)}
          >Close</ha-button
        >
        <ha-button slot="primaryAction" @click=${() => void this.copy(text)}>
          <ha-icon slot="start" icon="mdi:content-copy"></ha-icon>Copy
        </ha-button>
      </ha-dialog-footer>
    </ha-dialog>`;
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
customElements.define("tgs-use-dialog", UseDialog);
