// Arming and disarming an alarm panel that wants a code, and a lock's where a part says `ask_code`. Home Assistant's own cards ask for it in a
// dialog that custom cards cannot open, so this is ours, by the same rules (frontend 2026.12): asked
// only when the panel wants one, never when the entity has a default code, with a keypad when the
// code is a number. The code is kept nowhere: it goes into the one service call it was typed for.
import { define } from "../define";
import { LitElement, css, html, nothing } from "lit";
import { domainOf, type Hass, type HassEntity } from "../ha/types";
import { wantsCode } from "../schema/alarm";
import { shared } from "./base";
import { entityName } from "./text";

const LOCK_WORDS: Record<string, string> = { lock: "Lock", unlock: "Unlock", open: "Open" };

/** Whether a lock's code, by the pattern it gives for one, is digits alone. */
const onlyDigits = (format: unknown): boolean =>
  typeof format === "string" && /^\^?(?:\\d|\[0-9\])(?:\{\d+(?:,\d*)?\}|\+|\*)?\$?$/.test(format);

/** Whether a code is one the lock would take; a pattern that cannot be read takes any. */
function fits(format: unknown, code: string): boolean {
  try {
    return typeof format !== "string" || new RegExp(`^(?:${format})$`).test(code);
  } catch {
    return true;
  }
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

class AlarmCode extends LitElement {
  static override properties = {
    hass: { attribute: false },
    entity: { attribute: false },
    service: { attribute: false },
    wrong: { state: true },
  };
  declare hass: Hass;
  declare entity: string;
  declare service: string;
  declare wrong: boolean;
  constructor() {
    super();
    this.wrong = false;
  }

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
      /* Its line is always there, so the keys do not move when it says something. */
      p#wrong {
        min-height: 20px;
        margin: 4px 0 0;
        color: var(--error-color, #db4437);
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
    const format = this.hass.states[this.entity]?.attributes.code_format;
    const isLock = domainOf(this.entity) === "lock";
    const numeric = isLock ? onlyDigits(format) : format === "number";
    const of = "ui.card.alarm_control_panel";
    const title = isLock
      ? this.word(`ui.card.lock.${this.service}`, LOCK_WORDS[this.service] ?? "Unlock")
      : this.service === "alarm_disarm"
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
          const { value } = this.input;
          if (!value) return;
          // A lock says what its codes look like, and refuses any other.
          this.wrong = isLock && !fits(format, value);
          if (!this.wrong) this.finish(value);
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
          aria-invalid=${this.wrong ? "true" : "false"}
          aria-describedby="wrong"
          @input=${() => (this.wrong = false)}
        />
        <p id="wrong" role="alert">${this.wrong ? "This lock's codes look different" : ""}</p>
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
define("tgs-alarm-code", AlarmCode);

/** Whether the entity has a code of its own in Home Assistant's settings, used when none is given. */
async function hasDefaultCode(hass: Hass, entity: string): Promise<boolean> {
  try {
    const entry = await hass.connection.sendMessagePromise<{
      options?: Record<string, { default_code?: string | null } | undefined>;
    }>({ type: "config/entity_registry/get", entity_id: entity });
    return !!entry.options?.[domainOf(entity)]?.default_code;
  } catch {
    // Not in the registry, or not to be read: then it is asked for.
    return false;
  }
}

/**
 * What to add to a service call on an alarm panel or a lock: its code, asked for over `element` if it wants one,
 * or nothing. Undefined when the question was closed, so the call is not to be made.
 */
export async function withCode(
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
  if (!stateObj) return false;
  const domain = domainOf(entity);
  if (domain === "lock") return !!stateObj.attributes.code_format && service in LOCK_WORDS;
  return domain === "alarm_control_panel" && wantsCode(stateObj.attributes, service);
}

/** What toggling a lock does, as Home Assistant's own toggle: unlocks a locked one, or locks it. */
export function lockService(stateObj: HassEntity | "" | undefined): string | undefined {
  if (!stateObj || domainOf(stateObj.entity_id) !== "lock") return undefined;
  return stateObj.state === "locked" ? "unlock" : "lock";
}
