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
  };
  declare tangram: string;
  declare level: string;
  declare instance: Node;
  declare copied: boolean | string;

  static override styles = [
    ui,
    css`
      dialog {
        width: min(560px, calc(100vw - 32px));
        max-height: calc(100vh - 32px);
        padding: 24px;
        border: none;
        border-radius: 12px;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        box-shadow: 0 8px 32px rgb(0 0 0 / 35%);
      }
      dialog::backdrop {
        background: rgb(0 0 0 / 40%);
      }
      pre {
        max-height: 320px;
        overflow: auto;
        margin: 8px 0;
        padding: 12px;
        border-radius: 8px;
        background: var(--primary-background-color);
        font-size: 12px;
      }
      .end {
        justify-content: flex-end;
        margin-top: 12px;
      }
    `,
  ];

  constructor() {
    super();
    this.copied = false;
  }

  /** Opens it afresh. */
  open(): void {
    this.copied = false;
    void this.updateComplete.then(() => this.renderRoot.querySelector("dialog")?.showModal());
  }

  override render() {
    if (!this.instance) return nothing;
    const text = useYaml(this.level, this.instance);
    return html`<dialog aria-labelledby="title" @close=${() => (this.copied = false)}>
      <h2 id="title">Use ${this.tangram} on a dashboard</h2>
      <p class="dim">With the values the preview uses; change them to the ones you want.</p>
      <ul>
        ${useSteps(this.level, this.tangram).map((step) => html`<li>${step}</li>`)}
      </ul>
      <pre dir="ltr" tabindex="0" aria-label="The YAML to paste">${text}</pre>
      <div class="bar end">
        ${
          typeof this.copied === "string"
            ? html`<span class="grow" role="alert">${this.copied}</span>`
            : this.copied
              ? html`<span class="grow dim" role="status">Copied</span>`
              : nothing
        }
        <button @click=${() => void this.copy(text)}>
          <ha-icon icon="mdi:content-copy"></ha-icon>Copy
        </button>
        <button @click=${() => this.renderRoot.querySelector("dialog")?.close()}>Close</button>
      </div>
    </dialog>`;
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
