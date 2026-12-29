import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import type { Hass } from "../ha/types";
import type { Node } from "../schema/check";
import { isGiven, type Path } from "../studio/draft";
import { linkStyles, moreMenu, ui } from "../studio/ui";
import { startDrag } from "./drag";
import type { Field } from "./forms";
import { kindMenu, type Kinds } from "./kinds";
import { isLine, optionLine, valueEditor, type Line } from "./values";

/** Lets the Studio hand an option to a parameter. Dashboards have none. */
export interface Links {
  /**
   * The menu beside an option that chooses what gives it `value`: itself, in one of `kinds`, a
   * parameter or an item. Without `kind`, no parameter can.
   */
  link(at: Path, kind: Node | undefined, value: unknown, kinds?: Kinds): unknown;
  /** In place of the field of an option that a parameter or an item gives `value`. */
  bound(value: unknown, option: string): unknown;
  /** Under an option that an item gives: what it is for an item without. */
  otherwise(at: Path, field: Field, value: unknown): unknown;
  /** The value as the preview has it, with what parameters and items give in their place. */
  resolve(value: unknown, at?: Path): unknown;
  /** Home Assistant as the preview has it: with the made-up states, or a made-up house. */
  home(): Hass;
  /** The value in a few words. */
  words(value: unknown): string;
  /** The form of what is made for each item of a list, or only if something is given. */
  around(at: Path): unknown;
  /** The menus that make what is there so. */
  wrap(at: Path): unknown;
  /** The menu that adds the items of a list to a list of values. */
  each(at: Path, kind: Node): unknown;
}

/** An editor of one value made of Home Assistant's form fields; `value-changed` has the new one. */
export abstract class FormElement extends LitElement {
  static override properties = {
    hass: { attribute: false },
    value: { attribute: false },
    entity: { attribute: false },
    links: { attribute: false },
    path: { attribute: false },
  };
  declare hass: Hass;
  declare value: unknown;
  /** The component's own. */
  declare entity: string | undefined;
  declare links: Links | undefined;
  /** Where the value is, for parameters. */
  declare path: Path;

  static override styles = [
    ui,
    linkStyles,
    css`
      :host {
        display: block;
      }
      .card {
        border: 1px solid var(--divider-color);
        border-radius: 12px;
        margin: 8px 0;
        padding: 0 4px;
      }
      .card > .body {
        padding: 0 8px 12px;
      }
      .head {
        display: flex;
        align-items: center;
        min-height: 48px;
        gap: 4px;
      }
      .toggle {
        display: flex;
        align-items: center;
        gap: 12px;
        flex: 1;
        min-width: 0;
        justify-content: flex-start;
        border: 0;
        padding: 4px;
        height: auto;
        min-height: 36px;
        background: none;
        border-radius: 8px;
        text-align: start;
        white-space: normal;
        overflow-wrap: anywhere;
      }
      .toggle ha-icon,
      .toggle ha-state-icon {
        flex: none;
        --mdc-icon-size: 20px;
        color: var(--secondary-text-color);
      }
      .dot {
        flex: none;
        margin-inline-start: 8px;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        border: 2px solid var(--secondary-text-color);
      }
      .dot.yes {
        border-color: var(--success-color, #43a047);
        background: var(--success-color, #43a047);
      }
      .dot.unknown {
        border-style: dotted;
      }
      .wide {
        width: 100%;
        margin: 4px 0;
      }
      ha-form,
      .value {
        display: block;
      }
      .drag {
        display: flex;
        flex: none;
        padding: 6px 2px;
        cursor: grab;
        touch-action: none;
        color: var(--secondary-text-color);
      }
      .drag ha-icon {
        --mdc-icon-size: 18px;
      }
    `,
  ];

  constructor() {
    super();
    this.path = [];
    this.addEventListener("focusout", () => {
      if (this.emptied === undefined) return;
      this.emptied = undefined;
      this.requestUpdate();
    });
  }

  /**
   * The field that was just emptied. It stays empty until it is left, or a default would come back
   * into it while something else is being typed.
   */
  private emptied: string | undefined;

  protected override willUpdate(changed: PropertyValues): void {
    const before: unknown = changed.get("path");
    // Reused for another part.
    if (before !== undefined && JSON.stringify(before) !== JSON.stringify(this.path)) {
      this.reset();
    }
  }
  /** Folds everything up. */
  protected abstract reset(): void;

  protected emit(value: unknown): void {
    this.dispatchEvent(new CustomEvent("value-changed", { detail: { value } }));
  }

  /**
   * One field, in the editor its value has. `at` is where the value is in this one, for parameters
   * that give parts of it.
   */
  protected form(
    field: Field,
    value: unknown,
    set: (value: unknown) => void,
    helper?: string,
    at?: Path,
  ): unknown {
    const { hass, entity, links } = this;
    const context = {
      hass,
      entity,
      area: this.ownArea,
      links: at && links,
      path: [...this.path, ...(at ?? [field.name])],
    };
    return isLine(field)
      ? optionLine(context, { field, value, raw: undefined, set, about: helper })
      : valueEditor(context, field, value, set, helper);
  }
  /** The component's own area, where it is known. */
  protected get ownArea(): string | undefined {
    return undefined;
  }

  /** A field that a parameter can set instead, or that can have its value in one of `kinds`. */
  protected linked(
    at: Path,
    kind: Node | undefined,
    field: Field,
    value: unknown,
    set: (value: unknown) => void,
    helper?: string,
    raw = value,
    kinds?: Kinds,
    more: Partial<Line> = {},
  ): unknown {
    const { links, hass, entity } = this;
    const given = links !== undefined && isGiven(raw);
    const path = [...this.path, ...at];
    const key = at.join(".");
    const put = (next: unknown) => {
      this.emptied = next === undefined || next === null || next === "" ? key : undefined;
      set(next);
    };
    return html`${optionLine(
      { hass, entity, area: this.ownArea, links, path },
      {
        ...more,
        field,
        value: this.emptied === key ? undefined : value,
        raw,
        set: put,
        about: helper,
        end: given
          ? links.link(path, kind ?? { type: "string" }, raw, kinds)
          : links && (kind || kinds)
            ? links.link(path, kind, raw, kinds)
            : kinds
              ? kindMenu(kinds)
              : undefined,
      },
    )}
    ${given ? links.otherwise(path, field, raw) : nothing}`;
  }

  /** For what is nothing its place can hold, so that it can still be put right. */
  protected yaml(value: unknown, set: (value: unknown) => void) {
    return this.form({ name: "yaml", title: "YAML", selector: { object: {} } }, value, set);
  }

  /**
   * The handle an item of a list is dragged by. The menu beside it does the same from the keyboard,
   * so the handle is left out of the tab order and of what screen readers read.
   */
  protected dragHandle() {
    return html`<span
      class="drag"
      aria-hidden="true"
      title="Drag to move"
      @pointerdown=${startDrag}
    >
      <ha-icon icon="mdi:drag"></ha-icon>
    </span>`;
  }

  /** What can be done with an item of a list: moved, copied where that can be, and removed. */
  protected rowMenu(
    index: number,
    length: number,
    move: (by: number) => void,
    remove?: () => void,
    copy?: () => void,
  ) {
    return moreMenu(
      [
        { value: "up", label: "Move up", icon: "mdi:arrow-up", disabled: index === 0 },
        {
          value: "down",
          label: "Move down",
          icon: "mdi:arrow-down",
          disabled: index === length - 1,
        },
        ...(copy ? [{ value: "copy", label: "Duplicate", icon: "mdi:content-duplicate" }] : []),
        ...(remove
          ? [{ value: "remove", label: "Remove", icon: "mdi:delete-outline", danger: true }]
          : []),
      ],
      (what) => {
        if (what === "copy") copy?.();
        else if (what === "remove") remove?.();
        else {
          const by = what === "up" ? -1 : 1;
          move(by);
          void this.follow(index + by, length);
        }
      },
      "Actions",
    );
  }

  /** An icon, what an item is, and under it what tells it from others. */
  protected words(icon: unknown, title: unknown, about?: string) {
    return html`${icon}<span class="words"
        ><span>${title}</span>${about ? html`<span class="dim">${about}</span>` : nothing}</span
      >`;
  }

  /**
   * After a move the items are drawn again in place, so the focus would be left on the item that
   * took the moved one's place: it goes along, and where it went is said to screen readers.
   */
  private async follow(index: number, length: number): Promise<void> {
    // The new list comes back from whoever holds it, some renders later, and the menu gives the
    // focus back to its own button as it closes.
    await new Promise((done) => setTimeout(done, 250));
    const cards = this.renderRoot.querySelectorAll(".card");
    cards[index]?.querySelector<HTMLElement>(":scope > .head ha-dropdown ha-icon-button")?.focus();
    this.say(`Moved to ${index + 1} of ${length}`);
  }

  private told: HTMLElement | undefined;
  /** Says it to screen readers. In here, not on the page: under a dialog, the page is not read. */
  private say(words: string): void {
    if (!this.told) {
      this.told = document.createElement("div");
      this.told.className = "spoken";
      this.told.setAttribute("role", "status");
      this.renderRoot.append(this.told);
    }
    const { told } = this;
    // Heard only as a change, which the same words twice are not.
    told.textContent = "";
    window.setTimeout(() => (told.textContent = words), 50);
  }
}
