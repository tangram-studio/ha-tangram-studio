import { define } from "../define";
import { LitElement, css, html, nothing } from "lit";
import { nameCard } from "../ha/adapters/app-root";
import type { Hass } from "../ha/types";
import { messageOf, saveTangram } from "../studio/backend";
import { PLACE, tangramOf } from "../studio/from-card";
import { namesIn } from "../studio/usage";
import { registry } from "../tangram/registry-client";
import { nameDialog, type Naming } from "./name-dialog";
import "./part-editor";
import "./tangram-editor";
import { nounOf } from "./parts-model";
import { renamedInCard, renamedNotice } from "./renamed";

type Config = Record<string, unknown>;

/** The options of a card that is one of our components used directly, such as a list. */
abstract class PartCardEditor extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { state: true },
    naming: { state: true },
  };
  declare hass: Hass;
  declare config: Config | undefined;
  /** Of the tangram this card is being made into. */
  declare naming: Naming | undefined;
  protected abstract readonly component: string;
  private unname: (() => void) | undefined;

  override connectedCallback(): void {
    super.connectedCallback();
    // A badge has an entry in Home Assistant's own list.
    if (this.component !== "badge")
      this.unname = nameCard(
        this,
        `tangram-${this.component.replace("_", "-")}`,
        `Tangram ${nounOf(this.component)}`,
      );
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unname?.();
    this.unname = undefined;
  }

  static override styles = css`
    ha-button {
      margin-top: 16px;
    }
  `;

  setConfig(config: Config): void {
    this.config = config;
  }

  override render() {
    const { hass, config } = this;
    if (!hass || !config) return nothing;
    const { type, ...options } = config;
    return html`${renamedNotice(renamedInCard(this.component, options))}<tgs-part-editor
        .hass=${hass}
        .value=${options}
        .type=${this.component}
        .top=${true}
        @value-changed=${(event: CustomEvent<{ value: Config }>) => {
          event.stopPropagation();
          this.save({ type, ...event.detail.value });
        }}
      ></tgs-part-editor>
      ${hass.user?.is_admin ? this.make() : nothing}`;
  }

  private make() {
    const { config } = this;
    return html`<ha-button
        appearance="plain"
        @click=${() => {
          this.naming = { name: typeof config?.name === "string" ? config.name : "" };
        }}
        >Make it a tangram</ha-button
      >
      ${nameDialog({
        title: "Make it a tangram",
        about:
          "It becomes a tangram you can use in many places, and this card its first use. Edit it later in the Studio.",
        taken: namesIn(registry.current?.tangrams ?? {}),
        naming: this.naming,
        change: (naming) => (this.naming = naming),
        create: (id) => void this.create(id),
      })}`;
  }

  private async create(id: string): Promise<void> {
    const { config, hass } = this;
    if (!config) return;
    this.naming = { name: id, busy: true };
    const placed = Object.fromEntries(Object.entries(config).filter(([k]) => PLACE.includes(k)));
    const { draft, params } = tangramOf(config, id);
    try {
      await saveTangram(hass, draft);
      this.save({
        type: `custom:tangram-${this.component === "badge" ? "badge" : "card"}`,
        tangram: id,
        ...(Object.keys(params).length && { params }),
        ...placed,
      });
      this.naming = undefined;
    } catch (error) {
      this.naming = { name: id, problem: messageOf(error) };
    }
  }

  protected save(config: Config): void {
    this.config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config } }),
    );
  }
}

class ButtonCardEditor extends PartCardEditor {
  protected readonly component = "button";
}

class ListCardEditor extends PartCardEditor {
  protected readonly component = "list";
}

class PopupCardEditor extends PartCardEditor {
  protected readonly component = "popup";
}

class PictureCardEditor extends PartCardEditor {
  protected readonly component = "picture";
}

class GroupCardEditor extends PartCardEditor {
  protected readonly component = "group";
}

class TabsCardEditor extends PartCardEditor {
  protected readonly component = "tabs";
}

class StackCardEditor extends PartCardEditor {
  protected readonly component = "stack";
}

class CanvasCardEditor extends PartCardEditor {
  protected readonly component = "canvas";
}

class HeadingCardEditor extends PartCardEditor {
  protected readonly component = "heading";
}

class NavBarCardEditor extends PartCardEditor {
  protected readonly component = "nav_bar";
}

class BadgesCardEditor extends PartCardEditor {
  protected readonly component = "badges";
}

/** A badge, or an instance of a tangram that renders one. */
class BadgeEditor extends PartCardEditor {
  protected readonly component = "badge";

  override render() {
    const { hass, config } = this;
    if (hass && config && "tangram" in config) {
      return html`<tangram-card-editor .hass=${hass} .config=${config}></tangram-card-editor>`;
    }
    return super.render();
  }
}

define("tangram-button-editor", ButtonCardEditor);
define("tangram-list-editor", ListCardEditor);
define("tangram-badges-editor", BadgesCardEditor);
define("tangram-popup-editor", PopupCardEditor);
define("tangram-group-editor", GroupCardEditor);
define("tangram-heading-editor", HeadingCardEditor);
define("tangram-stack-editor", StackCardEditor);
define("tangram-canvas-editor", CanvasCardEditor);
define("tangram-tabs-editor", TabsCardEditor);
define("tangram-picture-editor", PictureCardEditor);
define("tangram-nav-bar-editor", NavBarCardEditor);
define("tangram-badge-editor", BadgeEditor);
