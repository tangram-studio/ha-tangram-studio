import { css, html, nothing, type TemplateResult } from "lit";

export const ui = css`
  :host {
    box-sizing: border-box;
    color: var(--primary-text-color);
    font-family: var(--ha-font-family-body, Roboto, sans-serif);
    font-size: 14px;
    --tgs-link-color: color-mix(in srgb, var(--primary-color) 70%, var(--primary-text-color));
  }
  * {
    box-sizing: border-box;
  }
  h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 500;
  }
  h3,
  h2.small {
    margin: 16px 0 4px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--secondary-text-color);
  }
  p {
    margin: 4px 0;
    line-height: 1.4;
  }
  .dim {
    color: var(--secondary-text-color);
  }
  /* Home Assistant's own controls; ours only size them to one row height. */
  ha-icon-button {
    --ha-icon-button-size: 40px;
    --mdc-icon-size: 20px;
    color: var(--secondary-text-color);
    flex: none;
  }
  ha-select,
  ha-input {
    min-width: 0;
  }
  ha-dropdown.menu-button ha-button::part(label) {
    white-space: nowrap;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: start;
  }
  .menu-apart {
    height: 1px;
    margin: 4px 0;
    background: var(--divider-color);
  }
  ha-alert {
    display: block;
    overflow-wrap: anywhere;
  }
  /* A native button is never a control here, but a tile, a row or an item to choose; each draws
     its own look on this. Controls are Home Assistant's. */
  button {
    font: inherit;
    color: inherit;
    text-align: start;
    cursor: pointer;
    padding: 0;
    border: none;
    background: none;
  }
  button:disabled {
    cursor: default;
    opacity: 0.45;
  }
  :focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  /* For screen readers alone. */
  .spoken {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .tag {
    font-size: 12px;
    padding: 4px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
    color: var(--secondary-text-color);
    white-space: nowrap;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  /* The theme's primary colour, pulled toward the text colour so that links read at 4.5:1 or
     better on the default themes, light and dark. */
  a {
    color: var(--tgs-link-color);
  }
`;

/** An option, and the parameter that sets it. */
export const linkStyles = css`
  .option {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 8px 0;
  }
  .option > ha-form,
  .option > .bound {
    flex: 1;
    min-width: 0;
  }
  .bound {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 48px;
    padding: 8px 12px;
    border-radius: 8px;
    border: 1px solid color-mix(in srgb, var(--primary-color) 50%, transparent);
    background: color-mix(in srgb, var(--primary-color) 10%, transparent);
    overflow-wrap: anywhere;
  }
  ha-icon-button.link {
    --ha-icon-button-size: 40px;
    --mdc-icon-size: 18px;
  }
  ha-icon-button.link.on {
    color: var(--primary-color);
  }
  /* Home Assistant draws a switch at the top of its row: the link lines up with it. */
  .option.toggle {
    align-items: flex-start;
  }
  .option.toggle ha-icon-button.link {
    margin-top: -8px;
  }
  /* With a pointer, a link shows on its row's hover or focus, and always once a parameter is set. */
  @media (hover: hover) {
    .option ha-icon-button.link:not(.on) {
      opacity: 0;
    }
    .option:hover ha-icon-button.link,
    .option:focus-within ha-icon-button.link,
    .option ha-dropdown[open] ha-icon-button.link {
      opacity: 1;
    }
  }
`;

/**
 * An icon button, as Home Assistant's own; `run` gets the press, which goes no further. `spoken` is
 * for screen readers, where the label says too little without what is around the button.
 */
export const iconButton = (
  icon: string,
  label: string,
  run: () => void,
  disabled = false,
  spoken = label,
): TemplateResult =>
  html`<ha-icon-button
    .label=${spoken}
    title=${label}
    ?disabled=${disabled}
    @click=${(event: Event) => {
      event.stopPropagation();
      run();
    }}
  >
    <ha-icon icon=${icon}></ha-icon>
  </ha-icon-button>`;

/**
 * One of a set of choices that shows which is on, as a button that is filled when pressed. Every
 * state has the same size and weight, so pressing one moves nothing.
 */
export const toggle = (
  label: string,
  pressed: boolean,
  run: () => void,
  icon?: string,
  disabled = false,
): TemplateResult =>
  html`<ha-button
    class="toggle"
    size="s"
    appearance=${pressed ? "filled" : "plain"}
    variant=${pressed ? "brand" : "neutral"}
    aria-pressed=${pressed ? "true" : "false"}
    title=${icon ? label : nothing}
    aria-label=${icon ? label : nothing}
    ?disabled=${disabled}
    @click=${run}
    >${icon ? html`<ha-icon icon=${icon}></ha-icon>` : label}</ha-button
  >`;

export interface Choice {
  value: string;
  label: string;
}

/** Home Assistant's select: it does not change its own value, so `pick` must. */
export const choose = (
  label: string,
  value: string,
  options: readonly Choice[],
  pick: (value: string) => void,
  disabled = false,
): TemplateResult =>
  html`<ha-select
    .label=${label}
    .value=${value}
    .options=${options}
    ?disabled=${disabled}
    @selected=${(event: CustomEvent<{ value: string }>) => {
      event.stopPropagation();
      if (event.detail.value !== value) pick(event.detail.value);
    }}
  ></ha-select>`;

/** Tabs, as Home Assistant's own; only the bar: what shows under it is the caller's. */
export const tabs = <T extends string>(
  items: readonly { value: T; label: string }[],
  current: T,
  pick: (value: T) => void,
): TemplateResult =>
  html`<ha-tab-group
    @wa-tab-show=${(event: CustomEvent<{ name: string }>) => {
      event.stopPropagation();
      if (event.detail.name !== current) pick(event.detail.name as T);
    }}
  >
    ${items.map(
      ({ value, label }) =>
        html`<ha-tab-group-tab slot="nav" .panel=${value} .active=${value === current}
          >${label}</ha-tab-group-tab
        >`,
    )}
  </ha-tab-group>`;

/** Smaller than this nothing can be read: a taller tangram shows its top (`cut`) instead. */
const SMALLEST = 0.6;

/**
 * Makes each `.fit` in a root small enough for its parent, the stage it is centred in: `--fit` is
 * the scale, which the stage's CSS applies. `watch` after each render, `stop` when disconnected.
 */
export class Fitter {
  private readonly observer = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const fit = target as HTMLElement;
      const room = (fit.parentElement?.clientHeight ?? 0) - 24;
      const scale = room > 0 && fit.offsetHeight > room ? room / fit.offsetHeight : 1;
      fit.style.setProperty("--fit", String(Math.round(Math.max(SMALLEST, scale) * 1000) / 1000));
      fit.toggleAttribute("cut", scale < SMALLEST);
    }
  });
  private watched = new WeakSet<Element>();

  watch(root: ParentNode): void {
    for (const fit of root.querySelectorAll(".fit")) {
      if (this.watched.has(fit)) continue;
      this.watched.add(fit);
      this.observer.observe(fit);
    }
  }

  stop(): void {
    this.observer.disconnect();
    this.watched = new WeakSet();
  }
}

/** Where the documentation is published. */
export const DOCS = "https://tangram-studio.github.io/ha-tangram-studio/";

/** A link to a page of the documentation, `page` as `studio/preview/#demo-and-live`, in a new tab. */
export const docsLink = (page: string, text: string): TemplateResult =>
  html`<a href=${DOCS + page} target="_blank" rel="noreferrer">${text}</a>`;

export interface MenuItem {
  value: string;
  label: string;
  icon?: string;
  disabled?: boolean;
  danger?: boolean;
}

/** A menu of things to add, as Home Assistant's own, opened from a button that says `text`. */
export const addMenu = (
  label: string,
  items: readonly MenuItem[],
  pick: (value: string) => void,
  text = "Add",
): TemplateResult =>
  html`<ha-dropdown
    placement="bottom-end"
    @wa-select=${(event: CustomEvent<{ item?: { value?: string } }>) => {
      event.stopPropagation();
      const value = event.detail.item?.value;
      if (value) pick(value);
    }}
  >
    <ha-button
      slot="trigger"
      size="s"
      appearance="plain"
      aria-label=${label}
      title=${text === label ? nothing : label}
    >
      <ha-icon slot="start" icon="mdi:plus"></ha-icon>${text}
    </ha-button>
    ${items.map(
      ({ value, label: text, icon }) =>
        html`<ha-dropdown-item value=${value}>
          ${icon ? html`<ha-icon slot="icon" icon=${icon}></ha-icon>` : nothing}${text}
        </ha-dropdown-item>`,
    )}
  </ha-dropdown>`;

export interface MenuEntry extends MenuItem {
  /** A choice: a check mark beside it when chosen, room for one when not. */
  checked?: boolean;
  /** A line above it, to set it apart from what comes before. */
  apart?: boolean;
}

/**
 * A toolbar menu, as Home Assistant's own: a small button saying `text`, at a fixed width so that
 * a change of text moves nothing beside it, opening choices and actions.
 */
export const menuButton = (
  label: string,
  text: string,
  width: number,
  entries: readonly MenuEntry[],
  pick: (value: string) => void,
  icon?: string,
): TemplateResult =>
  html`<ha-dropdown
    class="menu-button"
    placement="bottom-start"
    @wa-select=${(event: CustomEvent<{ item?: { value?: string } }>) => {
      event.stopPropagation();
      const value = event.detail.item?.value;
      if (value !== undefined) pick(value);
    }}
  >
    <ha-button
      slot="trigger"
      size="s"
      appearance="plain"
      variant="neutral"
      .withCaret=${true}
      style="width: ${width}px"
      title=${`${label}: ${text}`}
      aria-label=${`${label}: ${text}`}
    >
      ${icon ? html`<ha-icon slot="start" icon=${icon}></ha-icon>` : nothing}${text}
    </ha-button>
    ${entries.map(
      (entry) =>
        html`${entry.apart ? html`<div class="menu-apart" role="separator"></div>` : nothing}
          <ha-dropdown-item
            .value=${entry.value}
            ?disabled=${entry.disabled === true}
            variant=${entry.danger ? "danger" : "default"}
          >
            <ha-icon
              slot="icon"
              icon=${
                entry.checked === undefined
                  ? (entry.icon ?? "mdi:blank")
                  : entry.checked
                    ? "mdi:check"
                    : "mdi:blank"
              }
            ></ha-icon
            >${entry.label}
          </ha-dropdown-item>`,
    )}
  </ha-dropdown>`;

/** Rarer actions behind a ⋮ button, as Home Assistant's own pages keep theirs. */
export const moreMenu = (
  items: readonly MenuItem[],
  pick: (value: string) => void,
  label = "More actions",
  trigger = "mdi:dots-vertical",
): TemplateResult =>
  html`<ha-dropdown
    placement="bottom-end"
    @wa-select=${(event: CustomEvent<{ item?: { value?: string } }>) => {
      event.stopPropagation();
      const value = event.detail.item?.value;
      if (value) pick(value);
    }}
  >
    <ha-icon-button slot="trigger" .label=${label} title=${label}>
      <ha-icon icon=${trigger}></ha-icon>
    </ha-icon-button>
    ${items.map(
      ({ value, label: text, icon, disabled, danger }) =>
        html`<ha-dropdown-item
          value=${value}
          ?disabled=${disabled === true}
          variant=${danger ? "danger" : "default"}
        >
          ${icon ? html`<ha-icon slot="icon" icon=${icon}></ha-icon>` : nothing}${text}
        </ha-dropdown-item>`,
    )}
  </ha-dropdown>`;

/** A note, as Home Assistant's own: info, warning or error. */
export const note = (
  kind: "info" | "warning" | "error" | "success",
  content: unknown,
  title?: string,
): TemplateResult =>
  html`<ha-alert
    alert-type=${kind}
    title=${title ?? nothing}
    role=${kind === "error" || kind === "warning" ? "alert" : "status"}
    >${content}</ha-alert
  >`;
