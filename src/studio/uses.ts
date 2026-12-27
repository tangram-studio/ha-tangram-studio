import { css, html, nothing } from "lit";
import { labelFor } from "../editor/forms";
import type { Hass } from "../ha/types";
import * as d from "./draft";
import { eachText, short } from "./editor-helpers";
import { iconButton } from "./ui";
import type { Instance } from "./usage";

/** What a use gives, for people: an entity by its name, and what sets it where something does. */
export function valueWords(
  value: unknown,
  hass: Hass,
  /** What a `$if` asks, in words. */
  asks: (condition: unknown) => string = (condition) =>
    `${d.itemOf(condition) ?? String(condition)} is given`,
): string {
  const param = d.paramOf(value);
  if (param !== undefined) return `input ${param}`;
  const item = d.itemOf(value);
  if (item !== undefined) return `set by ${eachText(item)}`;
  if (d.isAround(value)) {
    const source = d.sourceOf(value);
    const from = d.itemOf(source);
    if ("$if" in value) return `only if ${asks(value.$if)}`;
    const list = from === undefined ? String(source) : eachText(from);
    return "$find" in value ? `one of ${list}` : `each of ${list}`;
  }
  if (value === undefined || value === "") return "not set";
  if (typeof value === "boolean") return value ? "on" : "off";
  if (
    Array.isArray(value) &&
    value.length &&
    value.every((one) => typeof one === "string" || d.hasReference(one))
  )
    return short(value.map((one) => valueWords(one, hass, asks)).join(", "));
  const name = typeof value === "string" && hass.states[value]?.attributes.friendly_name;
  return typeof name === "string" ? name : short(value);
}

/** What a use sets itself that means something outside the place it is in. */
export const literalOf = ({ params }: Instance): Record<string, unknown> =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => !d.hasReference(value)));

/** Where a tangram is used, by view: a row for each use, with what it sets and a way to see it so. */
export function usesList(
  instances: readonly Instance[],
  words: (value: unknown) => string,
  see: (place: Instance) => void,
) {
  const views = new Map<string, Instance[]>();
  for (const place of instances) views.set(place.where, [...(views.get(place.where) ?? []), place]);
  return html`${[...views].map(
    ([where, places]) =>
      html`<h3 class="where-used">
          <a href=${places[0]!.url} target="_blank">${where}</a>
        </h3>
        <table class="uses-table">
          ${places.map((place) => use(place, words, see))}
        </table>`,
  )}`;
}

function use(place: Instance, words: (value: unknown) => string, see: (place: Instance) => void) {
  const own = Object.entries(place.params);
  const slots = Object.keys(place.slots);
  return html`<tr>
    <td>
      ${place.as ? html`<span class="dim">as ${place.as}</span>` : nothing}
      ${
        place.through
          ? html`<span class="dim">through an input</span>`
          : own.length || slots.length
            ? html`${own.map(
                ([name, value]) =>
                  html`<span class="set"
                    ><span class="dim">${labelFor(name)}</span> ${words(value)}</span
                  >`,
              )}
              ${slots.map(
                (name) =>
                  html`<span class="set"
                    ><span class="dim">${labelFor(name)}</span>
                    ${(place.slots[name] as unknown[]).length} in its slot</span
                  >`,
              )}`
            : html`<span class="dim">Everything from the tangram</span>`
      }
    </td>
    <td class="act">
      ${iconButton(
        "mdi:eye-outline",
        "Preview it like this",
        () => see(place),
        !Object.keys(literalOf(place)).length,
      )}
    </td>
  </tr>`;
}

export const usesStyles = css`
  h3.where-used {
    letter-spacing: normal;
    text-transform: none;
    margin: 16px 0 4px;
    font-size: 14px;
    font-weight: 500;
  }
  .uses-table {
    width: 100%;
    border-collapse: collapse;
  }
  .uses-table td {
    padding: 4px 0;
    border-bottom: 1px solid var(--divider-color);
    vertical-align: middle;
    font-size: 14px;
  }
  .uses-table td.act {
    width: 40px;
  }
  .uses-table .set {
    margin-inline-end: 16px;
    overflow-wrap: anywhere;
  }
`;
