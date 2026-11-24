import { html, type TemplateResult } from "lit";
import type { Hass } from "../ha/types";
import type { ComponentConfig } from "../schema/components";
import "./button";
import "./icon";
import "./slider";
import "./sub-button";
import "./text";

/** The only place that maps a component type to its element. Dashboards and the Studio share it. */
export function renderComponent(hass: Hass, config: ComponentConfig): TemplateResult {
  switch (config.type) {
    case "button":
      return html`<tgs-button .hass=${hass} .config=${config}></tgs-button>`;
    case "sub_button":
      return html`<tgs-sub-button .hass=${hass} .config=${config}></tgs-sub-button>`;
    case "slider":
      return html`<tgs-slider style="height: 56px" .hass=${hass} .config=${config}></tgs-slider>`;
    case "icon":
      return html`<tgs-icon .hass=${hass} .config=${config}></tgs-icon>`;
    case "text": {
      const { entity, name, title = "name", subtitle } = config;
      return html`<tgs-line .hass=${hass} .config=${{ entity, name, line: title }}></tgs-line> ${
          subtitle === undefined
            ? ""
            : html`<tgs-line .hass=${hass} .config=${{ entity, name, line: subtitle }}></tgs-line>`
        }`;
    }
  }
}
