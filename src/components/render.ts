import { html, nothing, type TemplateResult } from "lit";
import type { Hass } from "../ha/types";
import type { ComponentConfig } from "../schema/components";
import "./badge";
import "./badges";
import "./button";
import "./canvas";
import "./forecast";
import "./graph";
import "./heading";
import "./icon";
import "./row";
import "./shape";
import "./slider";
import "./stepper";
import "./sub-button";
import "./stack";
import "./text";

/** The only place that maps a component type to its element. Dashboards and the Studio share it. */
export function renderComponent(
  hass: Hass,
  config: ComponentConfig,
  problems: string[] = [],
): TemplateResult {
  const said = problems.length
    ? html`<div
        role="alert"
        style="padding: 0 8px 4px; font-size: 12px; color: var(--tgs-error-text, var(--error-color))"
      >
        ${problems.join("; ")}
      </div>`
    : nothing;
  return html`${component(hass, config)}${said}`;
}

function component(hass: Hass, config: ComponentConfig): TemplateResult | typeof nothing {
  switch (config.type) {
    case "button":
      return html`<tgs-button .hass=${hass} .config=${config}></tgs-button>`;
    case "sub_button":
      return html`<tgs-sub-button .hass=${hass} .config=${config}></tgs-sub-button>`;
    case "slider":
      return html`<tgs-slider style="height: 56px" .hass=${hass} .config=${config}></tgs-slider>`;
    case "stepper":
      return html`<tgs-stepper .hass=${hass} .config=${config}></tgs-stepper>`;
    case "row":
      return html`<tgs-row .hass=${hass} .config=${config}></tgs-row>`;
    case "list":
      return html`<tgs-list .hass=${hass} .config=${config}></tgs-list>`;
    case "badge":
      return html`<tgs-badge .hass=${hass} .config=${config}></tgs-badge>`;
    case "badges":
      return html`<tgs-badges .hass=${hass} .config=${config}></tgs-badges>`;
    case "heading":
      return html`<tgs-heading .hass=${hass} .config=${config}></tgs-heading>`;
    case "icon":
      return html`<tgs-icon standalone .hass=${hass} .config=${config}></tgs-icon>`;
    case "shape":
      return html`<tgs-shape .hass=${hass} .config=${config}></tgs-shape>`;
    case "text": {
      const { entity, name, title = "name", subtitle } = config;
      return html`${
        title === false
          ? ""
          : html`<tgs-line
              class="title"
              .hass=${hass}
              .config=${{ entity, name, line: title }}
            ></tgs-line>`
      }
      ${
        subtitle === undefined || subtitle === false
          ? ""
          : html`<tgs-line
              class="subtitle"
              .hass=${hass}
              .config=${{ entity, name, line: subtitle }}
            ></tgs-line>`
      }`;
    }
    // Drawn by the frame around them, since they bring their own cards.
    case "ha_card":
    case "picture":
    case "group":
    case "tabs":
    case "tab":
    case "popup":
    case "nav_bar":
    case "section":
      return nothing;
    // A stack draws its own parts, dividers among them.
    case "stack":
      return html`<tgs-stack .hass=${hass} .config=${config}></tgs-stack>`;
    case "canvas":
      return html`<tgs-canvas .hass=${hass} .config=${config}></tgs-canvas>`;
    case "divider":
    case "spacer":
      return nothing;
    case "forecast":
      return html`<tgs-forecast .hass=${hass} .config=${config}></tgs-forecast>`;
    case "graph":
      return html`<tgs-graph .hass=${hass} .config=${config}></tgs-graph>`;
  }
}
