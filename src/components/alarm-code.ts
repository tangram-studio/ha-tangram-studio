// Arming and disarming an alarm panel that wants a code. Home Assistant's own cards ask for it in a
// dialog that custom cards cannot open, so this is ours, by the same rules (frontend 2026.12): asked
// only when the panel wants one, never when the entity has a default code, with a keypad when the
// code is a number. The code is kept nowhere: it goes into the one service call it was typed for.
import { LitElement, css, html, nothing } from "lit";
import { domainOf, type Hass } from "../ha/types";
import { wantsCode } from "../schema/alarm";
import { shared } from "./base";
import { entityName } from "./text";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

class AlarmCode extends LitElement {
  static override properties = {
    hass: { attribute: false },
    entity: { attribute: false },
    service: { attribute: false },
  };
  declare hass: Hass;
  declare entity: string;
  declare service: string;
  private done: ((code: string | undefined) => void) | undefined;

  static override styles = [
    shared,
    css`
      :host {
        display: contents;
      }
      dialog {
        box-sizing: border-box;
        width: min(320px, calc(100vw - 32px));
        padding: 20px;
        border: 1px solid var(--tangram-menu-border-color, var(--divider-color));
        border-radius: var(--tangram-menu-radius, 14px);
        background: var(--tangram-menu-background, var(--card-background-color, #fff));
        color: var(--primary-text-color);
        box-shadow: 0 6px 24px rgb(0 0 0 / 25%);
        pointer-events: auto;
        text-align: start;
        cursor: default;
      }
      dialog::backdrop {
        background: rgb(0 0 0 / 45%);
      }
      h2 {
        margin: 0;
        font-size: 18px;
        font-weight: 500;
      }
      p {
        margin: 2px 0 16px;
        font-size: 14px;
        color: var(--secondary-text-color);
      }
      input {
        box-sizing: border-box;
        width: 100%;
        height: 48px;
        padding: 0 12px;
        border: 1px solid var(--divider-color);
        border-radius: 10px;
        background: var(--tgs-surface);
        color: inherit;
        font: inherit;
        font-size: 20px;
        text-align: center;
      }
      .keys {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
        margin-top: 12px;
        /* A phone's keypad reads the same way in every language. */
        direction: ltr;
      }
      button {
        min-height: 48px;
        border: 0;
        border-radius: 10px;
        background: var(--tgs-surface);
        color: inherit;
        font: inherit;
        font-size: 18px;
        cursor: pointer;
        touch-action: manipulation;
      }
      .keys .clear {
        font-size: 14px;
      }
      .end {
        display: flex;
        gap: 8px;
        margin-top: 16px;
      }
      .end button {
        flex: 1;
        font-size: 14px;
        font-weight: 500;
      }
      .end .go {
        background: var(--primary-color);
        color: var(--text-primary-color, #fff);
      }
    `,
  ];

  private get dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector("dialog");
  }
  private get input(): HTMLInputElement {
    return this.renderRoot.querySelector("input")!;
  }

  /** The code typed, or undefined when it was closed without one. */
  async ask(): Promise<string | undefined> {
    await this.updateComplete;
    return new Promise((resolve) => {
      this.done = resolve;
      this.dialog?.showModal();
    });
  }

  private finish(code?: string): void {
    const { done } = this;
    this.done = undefined;
    done?.(code);
    // Closing gives focus back to what had it.
    if (this.dialog?.open) this.dialog.close();
    this.remove();
  }

  /** The card went away, by a change of view for example. */
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this.done) this.finish();
  }

  private word(key: string, plain: string): string {
    return this.hass.localize?.(key) || plain;
  }

  override render() {
    if (!this.hass || !this.entity) return nothing;
    const numeric = this.hass.states[this.entity]?.attributes.code_format === "number";
    const of = "ui.card.alarm_control_panel";
    const title =
      this.service === "alarm_disarm"
        ? this.word(`${of}.disarm`, "Disarm")
        : this.word(`${of}.arm`, "Arm");
    const type = (key: string) => () => {
      this.input.value += key;
    };
    const key = (digit: string) =>
      html`<button type="button" @click=${type(digit)}>${digit}</button>`;
    // What is pressed or typed in here is not for the card it was opened from.
    const stop = (event: Event) => event.stopPropagation();
    return html`<dialog
      aria-labelledby="title"
      @close=${() => this.finish()}
      @click=${(event: MouseEvent) => {
        event.stopPropagation();
        // A press beside the dialog lands on the dialog element itself, outside its box.
        if (event.target !== this.dialog) return;
        const { left, right, top, bottom } = this.dialog!.getBoundingClientRect();
        const { clientX: x, clientY: y } = event;
        if (x < left || x > right || y < top || y > bottom) this.finish();
      }}
      @keydown=${stop}
      @pointerdown=${stop}
      @pointerup=${stop}
    >
      <form
        @submit=${(event: Event) => {
          event.preventDefault();
          if (this.input.value) this.finish(this.input.value);
        }}
      >
        <h2 id="title">${title}</h2>
        <p>${entityName(this.hass, this.entity)}</p>
        <input
          type="password"
          autofocus
          autocomplete="off"
          inputmode=${numeric ? "none" : "text"}
          aria-label=${this.word(`${of}.code`, "Code")}
        />
        ${
          // A press on the keypad leaves the focus in the box, so Enter sends the code.
          numeric
            ? html`<div class="keys" @mousedown=${(event: Event) => event.preventDefault()}>
                ${KEYS.map(key)}
                <button
                  type="button"
                  class="clear"
                  @click=${() => {
                    this.input.value = "";
                  }}
                >
                  ${this.word(`${of}.clear_code`, "Clear")}
                </button>
                ${key("0")}
              </div>`
            : nothing
        }
        <div class="end">
          <button type="button" @click=${() => this.finish()}>
            ${this.word("ui.common.cancel", "Cancel")}
          </button>
          <button class="go">${title}</button>
        </div>
      </form>
    </dialog>`;
  }
}
customElements.define("tgs-alarm-code", AlarmCode);

/** Whether the entity has a code of its own in Home Assistant's settings, used when none is given. */
async function hasDefaultCode(hass: Hass, entity: string): Promise<boolean> {
  try {
    const entry = await hass.connection.sendMessagePromise<{
      options?: { alarm_control_panel?: { default_code?: string | null } };
    }>({ type: "config/entity_registry/get", entity_id: entity });
    return !!entry.options?.alarm_control_panel?.default_code;
  } catch {
    // Not in the registry, or not to be read: then it is asked for.
    return false;
  }
}

/**
 * What to add to an alarm panel's service call: its code, asked for over `element` if it wants one,
 * or nothing. Undefined when the question was closed, so the call is not to be made.
 */
export async function withAlarmCode(
  element: HTMLElement,
  hass: Hass,
  entity: string,
  service: string,
): Promise<{ code?: string } | undefined> {
  if (!asksCode(hass, entity, service)) return {};
  if (await hasDefaultCode(hass, entity)) return {};
  const root = element.shadowRoot ?? document.body;
  const question = document.createElement("tgs-alarm-code") as AlarmCode;
  Object.assign(question, { hass, entity, service });
  root.append(question);
  const code = await question.ask();
  return code === undefined ? undefined : { code };
}

/** Whether this call on this entity may need a code to be typed first. */
export function asksCode(hass: Hass, entity: string, service: string): boolean {
  const stateObj = hass.states[entity];
  return (
    !!stateObj &&
    domainOf(entity) === "alarm_control_panel" &&
    wantsCode(stateObj.attributes, service)
  );
}
