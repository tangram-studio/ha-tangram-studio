import { define } from "../define";
import { css, html, nothing } from "lit";
import { inGroups, type Param } from "../schema/tangram";
import { isNode, type Node } from "../schema/check";
import { withDefaults, withParam } from "./defaults";
import { FormElement } from "./form-element";
import { paramField, passedTo } from "./forms";
import "./list-param-editor";
import { kindsOf } from "./kinds";
import { grouped } from "./rows";
import "./value-editors";

/**
 * What a tangram is given: a field for each parameter it declares, each in the editor its kind has.
 * On a dashboard, in the Studio's preview, and for a tangram inside another, however deep.
 * `value-changed` has what is given, without what the tangram has by itself.
 */
class ParamsEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    params: { attribute: false },
    without: { attribute: false },
    idle: { attribute: false },
    only: { attribute: false },
    says: { attribute: false },
  };
  declare params: Record<string, Param> | undefined;
  /** One that is not asked for, as something else gives it. */
  declare without: string | undefined;
  /** Those that do nothing, which are not asked for either. */
  declare idle: readonly string[] | undefined;
  /** The one that is asked for, where they are shown one at a time. */
  declare only: string | undefined;
  /** What is said under a field, in place of the parameter's description. */
  declare says: ((name: string) => string | undefined) | undefined;

  static override styles = [
    ...FormElement.styles,
    css`
      :host {
        display: block;
      }
      :host > * {
        min-width: 0;
      }
    `,
  ];

  protected override reset(): void {}

  override render() {
    const given: Node = isNode(this.value) ? this.value : {};
    const { params = {} } = this;
    const shown = withDefaults(params, given);
    // The first entity given is what the options that depend on one are about.
    const own = Object.entries(params).find(([, { type }]) => type === "entity")?.[0];
    const entity = own === undefined ? undefined : shown[own];
    const about = this.links ? this.links.resolve(entity, this.path) : entity;
    this.entity = typeof about === "string" ? about : undefined;
    const line = (name: string) => {
      if (name === this.without || this.idle?.includes(name)) return nothing;
      const param = params[name]!;
      const field = paramField(name, param);
      const put = (value: unknown) => this.emit(withParam(params, given, name, value));
      return this.linked(
        [name],
        passedTo(param),
        field,
        shown[name],
        put,
        this.says ? this.says(name) : param.description,
        given[name] ?? shown[name],
        kindsOf(field, shown[name], put),
        // In a list of them, which ones have a value of their own.
        this.only === undefined
          ? {
              classes: `explained ${given[name] === undefined ? "" : "set"}`,
              ...(param.default === undefined && { usual: { words: "Not set" } }),
            }
          : { open: true },
      );
    };
    if (this.only !== undefined) return this.only in params ? line(this.only) : nothing;
    return html`<div class="lines">
      ${grouped(inGroups(params), line, (name) => given[name] !== undefined)}
    </div>`;
  }
}
define("tgs-params-editor", ParamsEditor);
