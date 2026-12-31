import { define } from "../define";
import type { Hass } from "../ha/types";
import { LitElement, css, html } from "lit";
import { actionChoices, type ActionChoice } from "../ha/action-words";
import { runAction, withDefaults, type ActionHost } from "../ha/actions";
import { shared } from "./base";
import { focusLeftOn, menuKey, menuStyles, placeNear } from "./menu";

// The list of a part's actions (tap, hold, double tap), opened from the keyboard with Shift+F10 or
// the Menu key, for whoever cannot hold or double-tap: a keyboard, or a screen reader that only
// sends presses.

class ActionList extends LitElement {
  static override properties = { choices: { attribute: false }, label: { attribute: false } };
  declare choices: ActionChoice[];
  declare label: string;
  static override styles = [
    shared,
    menuStyles,
    css`
      [popover] {
        min-width: 200px;
      }
    `,
  ];
  private run: ((choice: ActionChoice) => void) | undefined;
  private back: HTMLElement | undefined;

  constructor() {
    super();
    this.choices = [];
    this.label = "Actions";
  }

  private get popup(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>("[popover]");
  }

  async show(anchor: HTMLElement, choices: ActionChoice[], run: (choice: ActionChoice) => void) {
    this.choices = choices;
    this.label = `Actions of ${anchor.getAttribute("aria-label") ?? "this part"}`;
    this.run = run;
    this.back = anchor;
    await this.updateComplete;
    const { popup } = this;
    if (!popup) return;
    popup.showPopover();
    placeNear(popup, anchor.getBoundingClientRect());
    this.buttons()[0]?.focus();
  }

  private buttons(): HTMLElement[] {
    return [...this.renderRoot.querySelectorAll<HTMLElement>("button")];
  }

  override render() {
    return html`<div
      popover="auto"
      role="menu"
      aria-label=${this.label}
      @beforetoggle=${(event: ToggleEvent) => {
        if (event.newState !== "closed") return;
        window.setTimeout(() => {
          if (focusLeftOn(this)) this.back?.focus();
        });
      }}
      @keydown=${this.key}
    >
      ${this.choices.map(
        (choice) =>
          html`<button role="menuitem" @click=${() => this.choose(choice)}>
            <span>${choice.label}</span>
          </button>`,
      )}
    </div>`;
  }

  private readonly key = (event: KeyboardEvent): void =>
    menuKey(event, this.buttons(), () => this.popup?.hidePopover());

  private choose(choice: ActionChoice): void {
    this.popup?.hidePopover();
    this.back?.focus();
    this.run?.(choice);
  }
}
define("tgs-action-list", ActionList);

/**
 * Opens the list of `host`'s actions beside `anchor`, the control that has focus; choosing one
 * runs it as that gesture would, from `element`.
 */
export function showActions(
  anchor: HTMLElement,
  element: HTMLElement,
  host: ActionHost,
  hass?: Hass,
): void {
  const choices = actionChoices(host, hass);
  if (!choices.length) return;
  const root = anchor.getRootNode();
  const parent = root instanceof ShadowRoot ? root : document.body;
  let list = parent.querySelector<ActionList>(":scope > tgs-action-list");
  if (!list) {
    list = document.createElement("tgs-action-list") as ActionList;
    parent.append(list);
  }
  const filled = withDefaults(host);
  void list.show(anchor, choices, ({ gesture }) => runAction(element, filled, gesture));
}
