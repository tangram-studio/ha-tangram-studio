import { css, html, type TemplateResult } from "lit";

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
  button,
  select,
  input {
    font: inherit;
    color: inherit;
    height: 36px;
    padding: 0 12px;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    background: var(--card-background-color);
    min-width: 0;
  }
  button {
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    white-space: nowrap;
  }
  button:hover:not(:disabled),
  select:hover {
    background: color-mix(in srgb, var(--primary-text-color) 7%, var(--card-background-color));
  }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  /* Darkened, so that white text on it reads at 4.5:1 with Home Assistant's own blue. */
  button.primary {
    background: color-mix(in srgb, #000 25%, var(--primary-color));
    border-color: color-mix(in srgb, #000 25%, var(--primary-color));
    color: var(--text-primary-color, #fff);
  }
  button.primary:hover:not(:disabled) {
    background: color-mix(in srgb, #000 35%, var(--primary-color));
  }
  button.danger {
    color: var(--error-color);
  }
  button.icon {
    width: 32px;
    height: 32px;
    padding: 0;
    border-color: transparent;
    background: none;
  }
  button.icon ha-icon {
    --mdc-icon-size: 18px;
  }
  /* The colour is in the border and fill; the text keeps the text colour, to stay legible. */
  button[aria-pressed="true"] {
    border-color: var(--primary-color);
    background: color-mix(in srgb, var(--primary-color) 14%, transparent);
    font-weight: 600;
  }
  :focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  .tag {
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
    color: var(--secondary-text-color);
    white-space: nowrap;
  }
  .note {
    padding: 10px 14px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--info-color, #039be5) 12%, transparent);
    overflow-wrap: anywhere;
  }
  .note.warning {
    background: color-mix(in srgb, var(--warning-color) 16%, transparent);
  }
  .note.error {
    background: color-mix(in srgb, var(--error-color) 14%, transparent);
  }
  .note ul {
    margin: 4px 0;
    padding-left: 20px;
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
    gap: 6px;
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
    padding: 6px 12px;
    border-radius: 8px;
    border: 1px solid color-mix(in srgb, var(--primary-color) 50%, transparent);
    background: color-mix(in srgb, var(--primary-color) 10%, transparent);
    overflow-wrap: anywhere;
  }
  .link {
    position: relative;
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 8px;
    display: grid;
    place-items: center;
    color: var(--secondary-text-color);
  }
  .link.on {
    color: var(--primary-color);
  }
  .link:hover,
  .link:focus-within {
    background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
  }
  .link:focus-within {
    outline: 2px solid var(--primary-color);
  }
  .link ha-icon {
    --mdc-icon-size: 18px;
    pointer-events: none;
  }
  .link select {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
  }
`;

export const iconButton = (
  icon: string,
  label: string,
  run: () => void,
  disabled = false,
): TemplateResult =>
  html`<button
    class="icon"
    title=${label}
    aria-label=${label}
    ?disabled=${disabled}
    @click=${(event: Event) => {
      event.stopPropagation();
      run();
    }}
  >
    <ha-icon icon=${icon}></ha-icon>
  </button>`;
