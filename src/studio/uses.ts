import { css, html, nothing } from "lit";
import { labelFor } from "../editor/forms";
import type { Hass } from "../ha/types";
import * as d from "./draft";
import { eachText, givenText, short } from "./editor-helpers";
import type { Instance } from "./usage";

/** What a use gives, for people: an entity by its name, and what sets it where something does. */
export function valueWords(
  value: unknown,
  hass: Hass,
  /** What a `$if` asks, in words. */
  asks: (ask: d.Ask) => string = ({ $if, is }) =>
    givenText(d.itemOf($if) ?? String($if), undefined, is),
): string {
  const param = d.paramOf(value);
  if (param !== undefined) return `input ${param}`;
  const item = d.itemOf(value);
  if (item !== undefined) return `set by ${eachText(item)}`;
  if (d.isAround(value)) {
    const source = d.sourceOf(value);
    const from = d.itemOf(source);
    if ("$if" in value) return `only if ${asks(d.askOf(value))}`;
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

/** What names a use, the best first. */
const NAMING = ["name", "title", "heading", "label"];

/**
 * A use as one can tell it from the others: what it is called, its icon, and in a few words the rest
 * of what it gives. Lists and slots are counted, not spelled out.
 */
export function tellUse(
  place: Pick<Instance, "params" | "slots" | "as" | "through">,
  hass: Pick<Hass, "states" | "areas">,
  words: (value: unknown) => string,
): { name: string; icon?: string; about: string } {
  const own = { ...place.params };
  const take = (key: string): unknown => {
    const value = own[key];
    delete own[key];
    return value;
  };
  const icon = typeof own.icon === "string" && own.icon.includes(":") ? take("icon") : undefined;
  const text = (key: string) => typeof own[key] === "string" && own[key] !== "";
  const key =
    NAMING.find(text) ??
    Object.keys(own).find(
      (one) => hass.states[String(own[one])] || hass.areas?.[String(own[one])],
    ) ??
    Object.keys(own).find(text);
  const given = key && String(take(key));
  const name = given && (hass.areas?.[given]?.name ?? words(given));
  const about = [
    ...(place.as ? [`as ${place.as}`] : []),
    ...Object.entries(own).map(([one, value]) => {
      const told = Array.isArray(value) && value.length !== 1 ? value.length : words(value);
      return `${labelFor(one)}: ${told}`;
    }),
    ...Object.entries(place.slots).map(
      ([one, cards]) => `${labelFor(one)}: ${Array.isArray(cards) ? cards.length : 1}`,
    ),
  ].join(" · ");
  return {
    name:
      name || (place.through ? "Through an input" : about ? "No name of its own" : "As it comes"),
    ...(icon ? { icon: String(icon) } : {}),
    about,
  };
}

/** From here on the rest of a view's uses wait behind a press. */
const FEW = 6;

/** Where a tangram is used, by view: a line for each use, and a press shows it as it is there. */
export function usesList(
  instances: readonly Instance[],
  hass: Hass,
  words: (value: unknown) => string,
  see: (place: Instance) => void,
) {
  const views = new Map<string, Instance[]>();
  for (const place of instances) views.set(place.where, [...(views.get(place.where) ?? []), place]);
  const lines = (places: readonly Instance[]) =>
    html`<ul class="uses">
      ${places.map((place) => use(place, hass, words, see))}
    </ul>`;
  return html`${[...views].map(([where, places]) => {
    // One more than a few is shown, not hidden behind a line as tall as itself.
    const few = places.length > FEW + 1 ? FEW : places.length;
    return html`<h3 class="where-used">
        <a href=${places[0]!.url} target="_blank">${where}</a>
        ${views.size > 1 ? html`<span class="count">${places.length}</span>` : nothing}
      </h3>
      ${lines(places.slice(0, few))}
      ${
        few < places.length
          ? html`<details class="more-uses">
              <summary>
                <ha-icon icon="mdi:chevron-down"></ha-icon
                ><span class="closed">Show ${places.length - few} more</span
                ><span class="opened">Show fewer</span>
              </summary>
              ${lines(places.slice(few))}
            </details>`
          : nothing
      }`;
  })}`;
}

function use(
  place: Instance,
  hass: Hass,
  words: (value: unknown) => string,
  see: (place: Instance) => void,
) {
  const { name, icon, about } = tellUse(place, hass, words);
  const told = html`${icon ? html`<ha-icon icon=${icon}></ha-icon>` : nothing}<span class="words"
      ><span class="name">${name}</span>${
        about ? html`<span class="about">${about}</span>` : nothing
      }</span
    >`;
  // With nothing of its own there is nothing to show it with.
  return html`<li>
    ${
      Object.keys(literalOf(place)).length
        ? html`<button title="Preview it like this" @click=${() => see(place)}>
            ${told}<ha-icon class="see" icon="mdi:eye-outline"></ha-icon>
          </button>`
        : html`<div>${told}</div>`
    }
  </li>`;
}

export const usesStyles = css`
  h3.where-used {
    letter-spacing: normal;
    text-transform: none;
    margin: 16px 0 4px;
    font-size: 14px;
    font-weight: 500;
  }
  .uses {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .uses :is(button, div) {
    display: flex;
    align-items: center;
    gap: 12px;
    box-sizing: border-box;
    width: calc(100% + 16px);
    min-height: 44px;
    margin-inline: -8px;
    padding: 4px 8px;
    border-radius: 8px;
    text-align: start;
    --mdc-icon-size: 20px;
  }
  .uses button:hover {
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
  }
  .uses button:focus-visible,
  .more-uses > summary:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: -2px;
  }
  .uses ha-icon {
    flex: none;
    color: var(--secondary-text-color);
  }
  .uses .words {
    flex: 1;
    display: grid;
    min-width: 0;
  }
  .uses .words > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .uses .name {
    font-size: 14px;
  }
  .uses .about {
    color: var(--secondary-text-color);
    font-size: 12px;
  }
  .more-uses {
    display: flex;
    flex-direction: column;
  }
  .more-uses > summary {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    border-radius: 8px;
    color: var(--primary-color);
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    list-style: none;
    --mdc-icon-size: 20px;
  }
  .more-uses > summary::-webkit-details-marker,
  .more-uses[open] .closed,
  .more-uses:not([open]) .opened {
    display: none;
  }
  .more-uses[open] > summary > ha-icon {
    transform: rotate(180deg);
  }
`;
