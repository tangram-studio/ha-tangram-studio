import { LitElement, css, html, nothing } from "lit";
import { note, ui } from "./ui";

/** What a theme is to be saved as. */
export interface Answer {
  name: string;
  /** A look of its own, not an add-on. */
  whole: boolean;
  /** For every tangram card at once. */
  use: boolean;
}

export interface Asked {
  title: string;
  name: string;
  /** The look the changes are to: asks whether they stay on top of any, or become a copy of it. */
  look?: string;
  /** Offers to use it for every tangram card, with what that does to the ones in use. */
  use?: string;
  /** Saves it; why it could not, when it could not. The dialog stays open then. */
  save: (answer: Answer) => Promise<string | undefined>;
}

/** Names a theme, and asks what a new one is to be: opened by `askTheme`. */
class ThemeDialog extends LitElement {
  static override properties = {
    asked: { attribute: false },
    opened: { state: true },
    whole: { state: true },
    use: { state: true },
    busy: { state: true },
    problem: { state: true },
  };
  declare asked: Asked;
  declare opened: boolean;
  declare whole: boolean;
  declare use: boolean;
  declare busy: boolean;
  declare problem: string | undefined;
  private name = "";
  saved = false;

  static override styles = [
    ui,
    css`
      ha-input {
        display: block;
      }
      fieldset {
        margin: 16px 0;
        padding: 0;
        border: none;
      }
      label {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        align-items: center;
        gap: 4px 12px;
        padding: 8px 0;
        cursor: pointer;
      }
      label .dim {
        grid-column: 2;
        font-size: 12px;
      }
      input[type="radio"] {
        width: 20px;
        height: 20px;
        margin: 0;
        accent-color: var(--primary-color);
      }
    `,
  ];

  constructor() {
    super();
    this.opened = true;
    this.whole = false;
    this.use = true;
    this.busy = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.name = this.asked.name;
  }

  private kind(whole: boolean, label: string, says: string) {
    return html`<label>
      <input
        type="radio"
        name="kind"
        .checked=${this.whole === whole}
        @change=${() => (this.whole = whole)}
      />
      <span>${label}</span>
      <span class="dim">${says}</span>
    </label>`;
  }

  override render() {
    const { asked } = this;
    return html`<ha-dialog
      .open=${this.opened}
      .headerTitle=${asked.title}
      width="small"
      @closed=${() => this.dispatchEvent(new CustomEvent("done"))}
    >
      <ha-input
        autofocus
        label="Name"
        .value=${asked.name}
        @input=${(event: Event) => (this.name = (event.target as HTMLInputElement).value)}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key === "Enter") void this.save();
        }}
      ></ha-input>
      ${
        asked.look === undefined
          ? nothing
          : html`<fieldset aria-label="What they are">
              ${this.kind(
                false,
                "Keep them on top of any look",
                "Switch to another look later and they stay.",
              )}
              ${this.kind(
                true,
                "Make a look of its own",
                `A full copy of ${asked.look} with your changes.`,
              )}
            </fieldset>`
      }
      ${
        asked.use === undefined
          ? nothing
          : html`<label>
              <ha-switch
                .checked=${this.use}
                @change=${(event: Event) => (this.use = (event.target as HTMLInputElement).checked)}
              ></ha-switch>
              <span
                >${this.whole || asked.look === undefined ? "Switch to it now" : "Apply it now"}</span
              >
              <span class="dim">${asked.use}</span>
            </label>`
      }
      ${this.problem ? note("error", this.problem) : nothing}
      <ha-dialog-footer slot="footer">
        <ha-button slot="secondaryAction" appearance="plain" @click=${() => (this.opened = false)}
          >Cancel</ha-button
        >
        <ha-button slot="primaryAction" ?disabled=${this.busy} @click=${() => this.save()}
          >Save</ha-button
        >
      </ha-dialog-footer>
    </ha-dialog>`;
  }

  private async save(): Promise<void> {
    if (this.busy) return;
    const name = this.name.trim();
    if (!name) {
      this.problem = "Give it a name";
      return;
    }
    this.busy = true;
    this.problem = await this.asked.save({ name, whole: this.whole, use: this.use });
    this.busy = false;
    if (this.problem) return;
    this.saved = true;
    this.opened = false;
  }
}
customElements.define("tgs-theme-dialog", ThemeDialog);

/** Asks for a theme's name and what else is wanted, and saves it; whether it was saved. */
export function askTheme(asked: Asked): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = document.createElement("tgs-theme-dialog") as ThemeDialog;
    dialog.asked = asked;
    dialog.addEventListener("done", () => {
      dialog.remove();
      resolve(dialog.saved);
    });
    document.body.append(dialog);
  });
}
