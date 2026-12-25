import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import { messageOf, saveTangram } from "../studio/backend";
import { slug } from "../studio/draft";
import { PLACE, tangramOf } from "../studio/from-card";
import "./part-editor";
import "./tangram-editor";
import { renamedInCard, renamedNotice } from "./renamed";

type Config = Record<string, unknown>;

/** The options of a card that is one of our components used directly, such as a list. */
abstract class PartCardEditor extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { state: true },
    name: { state: true },
    problem: { state: true },
  };
  declare hass: Hass;
  declare config: Config | undefined;
  /** Of the tangram this card is being made into. */
  declare name: string | undefined;
  declare problem: string | undefined;
  protected abstract readonly component: string;

  static override styles = css`
    .make {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-top: 16px;
    }
    ha-input {
      flex: 1;
      min-width: 160px;
    }
    p {
      margin: 8px 0 0;
      color: var(--secondary-text-color);
    }
    .problem {
      color: var(--error-color);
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
    if (this.name === undefined) {
      return html`<div class="make">
        <ha-button appearance="plain" @click=${() => (this.name = "")}>Make it a tangram</ha-button>
      </div>`;
    }
    return html`<div class="make">
        <ha-input
          label="Name of the tangram"
          .value=${this.name}
          @input=${(event: Event) => (this.name = (event.target as HTMLInputElement).value)}
        ></ha-input>
        <ha-button appearance="plain" @click=${() => (this.name = undefined)}>Cancel</ha-button>
        <ha-button ?disabled=${!slug(this.name)} @click=${() => void this.create()}
          >Create</ha-button
        >
      </div>
      <p class=${this.problem ? "problem" : ""} role="status">
        ${
          this.problem ??
          "It becomes a tangram you can use in many places, and this card its first use. Edit it later in the Studio."
        }
      </p>`;
  }

  private async create(): Promise<void> {
    const { config, hass } = this;
    if (!config) return;
    const id = slug(this.name ?? "");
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
    } catch (error) {
      this.problem = messageOf(error);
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

customElements.define("tangram-button-editor", ButtonCardEditor);
customElements.define("tangram-list-editor", ListCardEditor);
customElements.define("tangram-badges-editor", BadgesCardEditor);
customElements.define("tangram-popup-editor", PopupCardEditor);
customElements.define("tangram-group-editor", GroupCardEditor);
customElements.define("tangram-heading-editor", HeadingCardEditor);
customElements.define("tangram-stack-editor", StackCardEditor);
customElements.define("tangram-tabs-editor", TabsCardEditor);
customElements.define("tangram-picture-editor", PictureCardEditor);
customElements.define("tangram-nav-bar-editor", NavBarCardEditor);
customElements.define("tangram-badge-editor", BadgeEditor);
