// "Add to my Studio" on an example that does not ship: it opens the reader's own Home Assistant at
// the Studio's Import page, with the tangram in the address (src/studio/from-link.ts). Where that
// Home Assistant is, only the reader knows: it is asked once and kept in this browser alone.
import { LitElement, css, html } from "lit";
import { homeOf } from "./model";

const KEPT = "tangram-home-assistant";
const FIRST = "http://homeassistant.local:8123";

const kept = (): string | undefined => {
  try {
    return homeOf(localStorage.getItem(KEPT) ?? "");
  } catch {
    return undefined;
  }
};

/** `<tangram-add yaml="…">`: the packed YAML, as site/scripts/gather.mjs packs it. */
class TangramAdd extends LitElement {
  static override properties = {
    yaml: {},
    home: { state: true },
    asking: { state: true },
    wrong: { state: true },
  };
  declare yaml: string;
  declare home: string | undefined;
  declare asking: boolean;
  declare wrong: boolean;

  static override styles = css`
    :host {
      display: block;
      margin-block: 16px;
      font-size: 0.9em;
    }
    button,
    a.add {
      display: inline-block;
      box-sizing: border-box;
      padding: 8px 20px;
      border: 0;
      border-radius: 999px;
      background: var(--sl-color-text-accent);
      color: var(--sl-color-text-invert);
      font: inherit;
      font-weight: 500;
      text-decoration: none;
      cursor: pointer;
    }
    button.plain {
      padding: 0;
      background: none;
      color: inherit;
      font-weight: inherit;
      text-decoration: underline;
    }
    form {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: 12px;
    }
    label {
      flex: 0 1 320px;
    }
    input {
      display: block;
      box-sizing: border-box;
      width: 100%;
      margin-top: 4px;
      padding: 8px 12px;
      border: 1px solid var(--sl-color-gray-4);
      border-radius: 8px;
      background: none;
      color: inherit;
      font: inherit;
    }
    p {
      margin: 8px 0 0;
      opacity: 0.8;
    }
    :focus-visible {
      outline: 2px solid var(--sl-color-text-accent);
      outline-offset: 2px;
    }
  `;

  constructor() {
    super();
    this.home = kept();
    this.asking = false;
    this.wrong = false;
  }

  private link(home: string): string {
    return `${home}/tangram-studio/_import?yaml=${this.yaml}`;
  }

  private ask = async (): Promise<void> => {
    this.asking = true;
    await this.updateComplete;
    this.renderRoot.querySelector("input")?.select();
  };

  private given = (event: SubmitEvent): void => {
    event.preventDefault();
    const home = homeOf(this.renderRoot.querySelector("input")!.value);
    this.wrong = home === undefined;
    if (!home) return;
    try {
      localStorage.setItem(KEPT, home);
    } catch {
      // Asked again next time.
    }
    this.home = home;
    this.asking = false;
    window.open(this.link(home), "_blank", "noopener");
  };

  override render() {
    if (this.asking)
      return html`<form @submit=${this.given}>
          <label
            >Your Home Assistant's address
            <input
              type="text"
              inputmode="url"
              autocomplete="url"
              aria-invalid=${this.wrong ? "true" : "false"}
              .value=${this.home ?? FIRST}
          /></label>
          <button>Open the Studio</button>
        </form>
        <p role="status">
          ${this.wrong ? "That is not an address, such as " + FIRST + "." : "Kept in this browser only."}
        </p>`;
    const { home } = this;
    return html`${
        home
          ? html`<a class="add" href=${this.link(home)} target="_blank" rel="noopener"
              >Add to my Studio</a
            >`
          : html`<button @click=${this.ask}>Add to my Studio</button>`
      }
      <p>
        ${
          home
            ? html`Opens ${new URL(home).host}, where you see it before it is imported.
                <button class="plain" @click=${this.ask}>Change</button>`
            : "Opens your own Home Assistant, where you see it before it is imported."
        }
      </p>`;
  }
}

if (!customElements.get("tangram-add")) customElements.define("tangram-add", TangramAdd);
