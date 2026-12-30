import { define } from "../define";
import { css, html, nothing } from "lit";
import { isNode, type Node } from "../schema/check";
import type { StyleConfig } from "../schema/components";
import { isGiven } from "../studio/draft";
import type { LineParts } from "../studio/settings-list";
import "../studio/settings-list";
import {
  asStyleValue,
  styleAsTheme,
  styleProblem,
  styledAs,
  themeOfModes,
} from "../studio/style-values";
import { themeBox, themeBoxStyles } from "../studio/theme-box";
import type { Listed } from "../studio/ui";
import type { Hass } from "../ha/types";
import { themesOf } from "../studio/themes";
import { registry } from "../tangram/registry-client";
import { globalThemes, themeChoices, themeList, themeOn } from "../tangram/themes";
import { paramFor } from "./component-form";
import { FormElement } from "./form-element";
import { styleField, themeFields, type Field } from "./forms";
import { drawBox, type Box } from "./options-panel";
import { label } from "./values";

/** How a part looks, in the card editors: its theme, and the theme's values that it has its own of. */
class PartLook extends FormElement {
  static override properties = {
    ...FormElement.properties,
    type: { attribute: false },
    boxes: { state: true },
    folds: { state: true },
    listed: { state: true },
  };
  /** Which settings matter to it. */
  declare type: string;
  declare boxes: Readonly<Record<string, Listed>>;
  declare folds: Readonly<Record<string, Listed>>;
  /** Whether Home Assistant's own themes are listed. */
  declare listed: boolean;

  static override styles = [
    ...FormElement.styles,
    ...themeBoxStyles,
    css`
      :host {
        margin-top: 12px;
      }
    `,
  ];

  constructor() {
    super();
    this.boxes = {};
    this.folds = {};
    this.listed = false;
  }

  protected override reset(): void {
    this.boxes = {};
    this.folds = {};
    this.listed = false;
  }

  private get node(): Node {
    return isNode(this.value) ? this.value : {};
  }

  private put(key: "theme" | "style", value: unknown): void {
    const next: Node = { ...this.node, [key]: value };
    if (value === undefined || (isNode(value) && !Object.keys(value).length)) delete next[key];
    this.emit(next);
  }

  override render() {
    const snapshot = registry.current;
    if (!this.hass || !snapshot) return nothing;
    return html`${drawBox(
      {
        listedIn: (title) => this.boxes[title],
        list: (title, listed) => (this.boxes = { ...this.boxes, [title]: listed }),
        kept: new Set(),
      },
      this.theme(),
    )}
    ${this.settings()}`;
  }

  private theme(): Box {
    const { hass, links, node } = this;
    const choices = themeChoices(hass, registry.current);
    const field: Field | undefined = themeFields(choices)[0];
    const raw = node.theme;
    const link =
      links && field ? links.link([...this.path, "theme"], paramFor(field, raw), raw) : nothing;
    if (links && isGiven(raw))
      return {
        title: "Theme",
        said: links.words(raw),
        own: 1,
        content: () => html`<div class="option">${links.bound(raw, "Theme")} ${link}</div>`,
      };
    return themeBox({
      hass,
      snapshot: registry.current!,
      choices,
      raw,
      dark: themesOf(hass).darkMode === true,
      set: (theme) => this.put("theme", theme),
      field,
      form: (theirs, value, set) => this.form(theirs, value, set),
      listed: this.listed,
      list: () => (this.listed = true),
      link,
    });
  }

  /** What it is drawn with before its own style. */
  private around(dark: boolean): Record<string, string> {
    const hass = { ...this.hass, themes: { ...themesOf(this.hass), darkMode: dark } } as Hass;
    const { look, addOns } = globalThemes(registry.current);
    const { theme } = this.node;
    const own = themeList(this.links ? this.links.resolve(theme, this.path) : theme);
    return themeOn(hass, registry.current, [look, ...addOns, ...own]).variables;
  }

  private settings() {
    const { links, type } = this;
    const { style } = this.node;
    const { first, holds } = styledAs(type);
    if (!first.length && style === undefined) return nothing;
    const at = [...this.path, "style"];
    const head = html`<div class="theme-head">
      <h3>Theme values, for this part</h3>
      ${links ? links.link(at, { type: "style" }, style) : nothing}
    </div>`;
    if (links && isGiven(style)) return html`${head}${links.bound(style, "Style")}`;
    const rawOf = (name: string) => (isNode(style) ? style[styleField(name).name] : undefined);
    const parts: LineParts = {
      given: (name) => isGiven(rawOf(name)),
      instead: (name) => {
        const raw = rawOf(name);
        return links && isGiven(raw)
          ? html`${links.bound(raw, label(styleField(name)))}`
          : undefined;
      },
      end: (name) => {
        const field = styleField(name);
        const raw = rawOf(name);
        const kind = paramFor(field, raw);
        return links && (kind || isGiven(raw))
          ? html`${links.link([...at, field.name], kind ?? { type: "string" }, raw)}`
          : nothing;
      },
      problem: (name) => styleProblem(name, rawOf(name)),
    };
    return html`${head}
      <tgs-settings
        .theme=${styleAsTheme(style as StyleConfig | undefined)}
        .under=${themeOfModes(this.around(false), this.around(true))}
        .underName=${"the theme"}
        .editable=${true}
        .first=${first}
        .holds=${holds}
        .search=${""}
        .listed=${"none"}
        .cards=${this.folds}
        .parts=${parts}
        @setting-folds=${(event: CustomEvent<Readonly<Record<string, Listed>>>) =>
          (this.folds = event.detail)}
        @setting-set=${(event: CustomEvent<{ name: string; text: string }>) => {
          const { name, text } = event.detail;
          const next: Node = { ...(isNode(style) ? style : {}) };
          const value = asStyleValue(name, text);
          if (value === undefined) delete next[styleField(name).name];
          else next[styleField(name).name] = value;
          this.put("style", next);
        }}
      ></tgs-settings>`;
  }
}
define("tgs-part-look", PartLook);
