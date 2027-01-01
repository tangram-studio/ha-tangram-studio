import { css, html, nothing, type TemplateResult } from "lit";
import type { Level } from "../schema/components";
import type { Tangrams } from "../tangram/resolve";
import { levelOf } from "../tangram/level";
import { SHELVES } from "../tangram/shelves";
import { categorised } from "./category";
import { shelved, type Shelf } from "./library";
import { choose, toggle } from "./ui";

// How tangrams are gone through, the same wherever there are many: first by what one wants, a card, a
// section or a part, then yours and the library's, each by what they are for.

export const LEVELS: readonly { level: Level; title: string; icon: string; says: string }[] = [
  {
    level: "card",
    title: "Cards",
    icon: "mdi:card-outline",
    says: "A card stands on a dashboard.",
  },
  {
    level: "section",
    title: "Sections",
    icon: "mdi:view-grid-outline",
    says: "A section is a whole block of a dashboard, with several cards in it.",
  },
  {
    level: "part",
    title: "Parts",
    icon: "mdi:puzzle-outline",
    says: "A part goes inside your other tangrams, not on a dashboard by itself. Use it in many, and change it once.",
  },
];

export type Side = "yours" | "library";

export interface Sides {
  yours: Shelf<{ id: string }>[];
  library: Shelf<{ id: string }>[];
}

/** Those of one level, by whose they are and what they are for. */
export function sidesOf(
  ids: readonly string[],
  tangrams: Tangrams,
  level: Level,
  mine: ReadonlySet<string>,
  ofLibrary: (id: string) => boolean,
): Sides {
  const all = ids
    .filter((id) => levelOf(tangrams[id]?.definition, tangrams) === level)
    .map((id) => ({ id }));
  const { yours, library } = shelved(all, mine, ofLibrary);
  return { yours: categorised(yours, tangrams), library };
}

/** What was found, the best first: by kind and whose, the group with the best of all before the rest. */
export function groupedFound<T extends { id: string }>(
  found: readonly T[],
  tangrams: Tangrams,
  sideOf: (id: string) => Side | undefined,
): (Shelf<T> & { side: Side; level: Level })[] {
  const groups = new Map<string, Shelf<T> & { side: Side; level: Level }>();
  for (const one of found) {
    const side = sideOf(one.id);
    if (!side) continue;
    const level = levelOf(tangrams[one.id]?.definition, tangrams);
    const title = `${LEVELS.find((its) => its.level === level)!.title}: ${side}`;
    const group = groups.get(title);
    if (group) group.of.push(one);
    else groups.set(title, { title, side, level, of: [one] });
  }
  return [...groups.values()];
}

export const countOf = (shelves: readonly Shelf<unknown>[]): number =>
  shelves.reduce((many, { of }) => many + of.length, 0);

/** What one of them is, in a word. */
export const LEVEL_NAME: Record<Level, string> = { card: "Card", section: "Section", part: "Part" };

/** What using one is called. */
export const useLabel = (level: Level): string =>
  level === "part" ? "Use in a tangram" : "Use on a dashboard";

/** Cards, sections or parts. */
export const levelSwitch = (level: Level, pick: (level: Level) => void): TemplateResult =>
  html`<div class="bar level-switch" role="group" aria-label="Kind">
    ${LEVELS.map((one) => toggle(one.title, one.level === level, () => pick(one.level)))}
  </div>`;

export const iconOf = (level: Level): string => LEVELS.find((one) => one.level === level)!.icon;

export const levelSays = (level: Level): string => LEVELS.find((one) => one.level === level)!.says;

export interface RailItem {
  id: string;
  title: string;
  icon: string;
  many?: number;
  /** One of several under the one before it, left out where there is room for a line only. */
  within?: boolean;
  /** Where it goes, for one that is a page of its own. */
  href?: string;
}

const ICONS = new Map(SHELVES.map(({ title, icon }) => [title, icon]));
const OWN_ICONS: Record<string, string> = {
  Other: "mdi:shape-outline",
  "With errors": "mdi:alert-circle-outline",
};

/** Yours or the library as items: all of it, then each of its shelves, where there are more. */
export function itemsOf(side: Side, shelves: Sides[Side]): RailItem[] {
  if (!shelves.length) return [];
  const all = {
    id: `${side}:`,
    title: side === "yours" ? "All of yours" : "All of the library",
    icon: side === "yours" ? "mdi:account-outline" : "mdi:bookshelf",
    many: countOf(shelves),
  };
  if (shelves.length < 2) return [all];
  return [
    all,
    ...shelves.map(({ title, of }) => ({
      id: `${side}:${title}`,
      title,
      icon: ICONS.get(title) ?? OWN_ICONS[title] ?? "mdi:folder-outline",
      many: of.length,
      within: true,
    })),
  ];
}

export interface RailGroup {
  title: string;
  items: readonly RailItem[];
}

/** The list at the side: along the top where there is no room beside. `foot` stays in view under the
 * rest, however many there are. */
export const rail = (
  label: string,
  groups: readonly RailGroup[],
  chosen: string | undefined,
  pick: (item: RailItem) => void,
  foot: readonly RailGroup[] = [],
): TemplateResult => {
  const drawn = (shown: readonly RailGroup[]) =>
    shown
      .filter(({ items }) => items.length)
      .map(
        ({ title, items }) =>
          html`<h2 class="small">${title}</h2>
            ${items.map((item) => railItem(item, chosen, pick))}`,
      );
  // Where there is room for a line only, what is within the chosen one is a menu.
  const around = groups.find(({ items }) => items.some(({ id }) => id === chosen));
  const [all, ...within] = around?.items ?? [];
  const titled = ({ title, many }: RailItem) => (many === undefined ? title : `${title} (${many})`);
  return html`<nav class="rail" aria-label=${label}>
    <div>${drawn(groups)}</div>
    ${
      all && within.length
        ? html`<div class="within-menu">
            ${choose(
              "What for",
              chosen ?? all.id,
              [
                { value: all.id, label: "Everything" },
                ...within.map((item) => ({ value: item.id, label: titled(item) })),
              ],
              (id) => pick(around!.items.find((item) => item.id === id)!),
            )}
          </div>`
        : nothing
    }
    ${foot.length ? html`<div class="foot">${drawn(foot)}</div>` : nothing}
  </nav>`;
};

function railItem(item: RailItem, chosen: string | undefined, pick: (item: RailItem) => void) {
  const inside = html`<ha-icon icon=${item.icon}></ha-icon
    ><span class="grow">${item.title}</span
    >${item.many === undefined ? nothing : html`<span class="many">${item.many}</span>`}`;
  const kind = item.within ? "within" : "";
  if (!item.href)
    return html`<button
      class=${kind}
      aria-pressed=${item.id === chosen ? "true" : "false"}
      @click=${() => pick(item)}
    >
      ${inside}
    </button>`;
  return html`<a
    class=${kind}
    href=${item.href}
    @click=${(event: MouseEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      pick(item);
    }}
    >${inside}</a
  >`;
}

/** For an element whose container is `browse`: beside each other, or one over the other on a phone. */
export const railStyles = css`
  .browse {
    container: browse / inline-size;
  }
  .browse > div {
    display: grid;
    grid-template-columns: 216px minmax(0, 1fr);
    gap: 16px;
  }
  .rail {
    position: sticky;
    top: 0;
    align-self: start;
    display: flex;
    flex-direction: column;
    /* What there is of the window under it, so its foot is in view however long it is. */
    max-height: calc(100dvh - var(--rail-above, 216px));
    margin-inline-start: -12px;
  }
  .rail > div {
    display: flex;
    flex-direction: column;
    flex: none;
    gap: 4px;
  }
  .rail > div:first-child {
    flex: 0 1 auto;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    /* A shade at the cut says that there is more, and goes at the end of it. */
    background:
      linear-gradient(transparent, var(--primary-background-color) 70%) bottom / 100% 32px no-repeat
        local,
      linear-gradient(transparent, color-mix(in srgb, var(--primary-text-color) 16%, transparent))
        bottom / 100% 12px no-repeat scroll;
  }
  .rail .within-menu {
    display: none;
  }
  .rail .foot {
    border-top: 1px solid var(--divider-color);
    margin-top: 8px;
  }
  .rail h2 {
    margin: 16px 12px 4px;
  }
  .rail h2:first-child {
    margin-top: 4px;
  }
  .rail button,
  .rail a {
    display: flex;
    flex: none;
    align-items: center;
    gap: 12px;
    box-sizing: border-box;
    min-height: 34px;
    padding: 0 12px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--primary-text-color);
    font: inherit;
    text-align: start;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
  }
  .rail .grow {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .rail ha-icon {
    flex: none;
    --mdc-icon-size: 18px;
    color: var(--secondary-text-color);
  }
  .rail button:hover,
  .rail a:hover {
    background: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
  }
  .rail button[aria-pressed="true"] {
    background: color-mix(in srgb, var(--primary-color) 18%, transparent);
  }
  .rail button:focus-visible,
  .rail a:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: -2px;
  }
  .rail .many {
    color: var(--secondary-text-color);
  }
  .level-switch {
    margin-inline-start: -12px;
  }
  @container browse (max-width: 620px) {
    .browse > div {
      display: block;
    }
    .rail {
      position: static;
      max-height: none;
      margin: 0 0 8px;
    }
    .rail > div,
    .rail > div:first-child {
      flex: none;
      flex-flow: row wrap;
      overflow: visible;
      background: none;
    }
    .rail > div:first-child {
      margin-inline: -12px;
    }
    .rail .within-menu {
      display: block;
      margin: 4px 0;
    }
    .rail .foot {
      margin: 0 -12px;
      border: 0;
    }
    .rail .foot ha-icon {
      display: none;
    }
    .rail h2,
    .rail .within {
      display: none;
    }
    .rail button,
    .rail a {
      flex: none;
      min-height: 44px;
    }
  }
`;
