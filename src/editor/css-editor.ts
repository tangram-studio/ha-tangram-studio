import { define } from "../define";
import { css, html, nothing } from "lit";
import { PIECES, wrongIn } from "../components/custom-css";
import { note } from "../studio/ui";
import { FormElement } from "./form-element";

/** How long after the last letter the preview takes it, so that half a word draws nothing. */
const PAUSE = 500;

/** A part's own CSS: the text, its pieces to pick from, and what of it does nothing. */
class CssEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    type: { attribute: false },
    typed: { state: true },
  };
  /** The part's type, for the pieces it has. */
  declare type: string;
  /** What is typed and not handed on yet. */
  declare typed: string | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  static override styles = [
    ...FormElement.styles,
    css`
      textarea {
        display: block;
        field-sizing: content;
        box-sizing: border-box;
        width: 100%;
        min-height: calc(5lh + 24px);
        padding: 12px;
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        font: 13px/1.5 var(--ha-font-family-code, monospace);
        tab-size: 2;
        resize: vertical;
      }
      textarea:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: -1px;
      }
      .pieces {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        margin: 8px 0;
      }
      .pieces button {
        height: 32px;
        border-radius: 16px;
        padding: 0 10px;
        border: 1px solid var(--divider-color);
        font: 12px var(--ha-font-family-code, monospace);
      }
    `,
  ];

  constructor() {
    super();
    this.typed = undefined;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.hand();
  }

  protected override reset(): void {
    clearTimeout(this.timer);
    this.typed = undefined;
  }

  private get text(): string {
    return this.typed ?? (typeof this.value === "string" ? this.value : "");
  }

  private write(text: string): void {
    this.typed = text;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.hand(), PAUSE);
  }

  /** Hands on what was typed. */
  private hand(): void {
    clearTimeout(this.timer);
    const { typed } = this;
    if (typed === undefined) return;
    this.typed = undefined;
    const next = typed.trim() ? typed : undefined;
    if (next === this.value) return;
    this.value = next;
    this.emit(next);
  }

  /** Starts a rule for a piece, at the end, with the cursor in it. */
  private async start(name: string): Promise<void> {
    const text = this.text.trimEnd();
    this.write(`${text}${text ? "\n" : ""}${name} {\n  \n}\n`);
    await this.updateComplete;
    const area = this.renderRoot.querySelector("textarea")!;
    area.focus();
    area.setSelectionRange(area.value.length - 3, area.value.length - 3);
  }

  override render() {
    const value = typeof this.value === "string" ? this.value : "";
    // Of what was handed on, not of a word half typed.
    const { problems, unknown } = wrongIn(value, this.type);
    const wrong = [
      ...problems.map((one) => one.replace(/^css: ./, (start) => start.at(-1)!.toUpperCase())),
      ...unknown.map((one) => `This browser does not know "${one}"`),
    ];
    const names = ["&:hover", ...Object.keys(PIECES[this.type] ?? {}).map((name) => `.${name}`)];
    return html`<p class="dim">
        For what no option does. On its own a line is about the whole part; in a piece's rule, about
        that piece.
      </p>
      <textarea
        aria-label="Custom CSS"
        dir="ltr"
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
        placeholder="letter-spacing: 1px;"
        .value=${this.text}
        @input=${(event: Event) => this.write((event.target as HTMLTextAreaElement).value)}
        @change=${() => this.hand()}
      ></textarea>
      <div class="pieces" role="group" aria-label="Add a rule for">
        <span class="dim">Add a rule for</span>
        ${names.map(
          (name) =>
            html`<button
              dir="ltr"
              title="Add a rule for ${name}"
              @click=${() => void this.start(name)}
            >
              ${name}
            </button>`,
        )}
      </div>
      ${
        wrong.length
          ? note(
              "warning",
              wrong.map((one) => html`<div>${one}</div>`),
            )
          : nothing
      }`;
  }
}
define("tgs-css-editor", CssEditor);
