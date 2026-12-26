import { html, nothing, type TemplateResult } from "lit";
import { isNode, type Node } from "../schema/check";
import { helpText } from "../schema/help";
import { isPseudo, type OptionGroup, type Tab } from "./component-form";
import type { Field } from "./forms";
import {
  CONTROLS,
  JOINED,
  LINE_NONE,
  blockLayout,
  blockSays,
  layoutOf,
  needOf,
  usualOf,
  type Around,
  type Item,
  type Section,
} from "./option-layout";
import type { Usual } from "./rows";
import { label } from "./values";

// The options of a part, drawn: what is in which group is `option-layout.ts`'s, what a line does is
// the host's, which is the Studio or a card editor on a dashboard.

/** What a line has beside its option. */
export interface Extra {
  under?: boolean;
  /** Why the option does nothing now, though it is set. */
  unused?: unknown;
  usual?: Usual;
  none?: boolean;
}

export interface Host {
  type: string;
  node: Node;
  /** The part with what its inputs have in the preview. */
  resolved: Node;
  around: Around;
  /** One option. */
  row(field: Field, block: string | undefined, extra: Extra): unknown;
  /** Leaves an option out again. */
  clear(field: Field, block: string | undefined): void;
  /** What is open, and what was asked for from More. */
  isOpen(key: string): boolean;
  setOpen(key: string, open: boolean): void;
  /** Sets a block as a whole by an input. */
  blockEnd?(block: string): unknown;
  /** In place of a block's options, where an input gives them all. */
  blockGiven?(block: string): string | undefined;
  /** Turns a block on or off. */
  switch(field: Field, block: string, on: boolean): void;
  /** What a menu offers, in its own editor. */
  entries?(): unknown;
}

/** More that is on the card or among the rest, which only the host knows. */
export interface More {
  /** Lines at the end of the second column, such as the lists of small parts. */
  onCard?: readonly unknown[];
  /** Groups of the host's own. */
  sections?: readonly { title: string; side: Section["side"]; content: unknown }[];
  /** Lines after all the others, such as what repeats the part. */
  last?: unknown;
}

const fieldName = ({ name }: Field): string => name;

/** Whether an option of the part has a value of its own. */
export const isFieldSet = (node: Node, field: Field, block?: string): boolean => {
  const joined = block ? undefined : JOINED[field.name];
  if (joined) return joined.parts.some((name) => node[name] !== undefined);
  const holder = block ? node[block] : node;
  return isNode(holder) && holder[field.name] !== undefined;
};

/** A line, or nothing where the option could do nothing and is not set. */
export function lineOf(
  host: Host,
  field: Field,
  block: string | undefined,
  among: readonly string[],
  always = false,
): unknown {
  const { type, node, resolved, around } = host;
  const need = needOf(resolved, field.name, block, around);
  const has = isFieldSet(node, field, block);
  if (need && !need.met && !has && !always) return nothing;
  const usual = usualOf(type, field.name, block);
  return host.row(field, block, {
    under: Boolean(need?.under && among.includes(need.under)),
    ...(need &&
      !need.met && {
        unused: has
          ? html`Not used: ${need.why}.
              <a
                href="#"
                @click=${(event: Event) => {
                  event.preventDefault();
                  host.clear(field, block);
                }}
                >Clear</a
              >`
          : html`Does nothing now: ${need.why}.`,
      }),
    usual,
    none: !block && LINE_NONE[type] === field.name,
  });
}

const blockKey = ({ block, title }: OptionGroup): string => `block:${block ?? title}`;

/** A part's slider, menu and the like: whether it is there, what it has, and its options. */
function blockRow(host: Host, group: OptionGroup): TemplateResult {
  const { node, resolved, around } = host;
  const { block, title, fields } = group;
  const key = blockKey(group);
  const given = block && host.blockGiven?.(block);
  const toggle = fields.find((field) => isPseudo(field, block));
  const on = Boolean(block && isNode(node[block]) && node[block].enabled !== false);
  const { items, more } = blockLayout(group);
  const names = [...items, ...more].flatMap((item) =>
    item.kind === "field" ? [item.field.name] : [],
  );
  const lines = (some: readonly Item[]) =>
    some.map((item) => (item.kind === "field" ? lineOf(host, item.field, block, names) : nothing));
  const moreKey = `${key}:more`;
  const open = host.isOpen(moreKey);
  const set = more.filter((item) => item.kind === "field" && isFieldSet(node, item.field, block));
  const words = more
    .flatMap((item) => (item.kind === "field" ? [label(item.field).toLowerCase()] : []))
    .join(", ");
  const content = () =>
    given
      ? html`<p class="dim">Set by ${given}.</p>`
      : html`${lines(items)} ${block === "menu" && on ? host.entries?.() : nothing}
        ${
          more.length
            ? html`<tgs-fold-row
                .name=${`${more.length} more`}
                .said=${set.length ? `${set.length} set` : words}
                .open=${open}
                .content=${() => lines(more)}
                @fold-toggled=${(event: CustomEvent<boolean>) => {
                  event.stopPropagation();
                  host.setOpen(moreKey, event.detail);
                }}
              ></tgs-fold-row>`
            : nothing
        }`;
  return html`<div class="option row whole on-card">
    <div class="control" role="group" aria-label=${title}>
      <tgs-fold-row
        .name=${title}
        .said=${given ? `Input: ${given}` : on ? blockSays(resolved, group, around.entity) : ""}
        .about=${block ? helpText(host.type, block) : undefined}
        .open=${host.isOpen(key)}
        .content=${content}
        .head=${
          toggle && !given
            ? html`<ha-switch
                aria-label=${title}
                .checked=${on}
                @change=${(event: Event) => {
                  event.stopPropagation();
                  const now = (event.target as HTMLInputElement).checked;
                  host.setOpen(key, now);
                  host.switch(toggle, block!, now);
                }}
              ></ha-switch>`
            : undefined
        }
        @fold-toggled=${(event: CustomEvent<boolean>) => {
          event.stopPropagation();
          host.setOpen(key, event.detail);
        }}
      ></tgs-fold-row>
    </div>
    <span class="end">${block ? (host.blockEnd?.(block) ?? nothing) : nothing}</span>
  </div>`;
}

const moreName = ({ name }: Field): string => `more:${name}`;

/** One tab of a part's options. */
export function optionsPanel(
  host: Host,
  tab: Tab,
  groups: readonly OptionGroup[],
  { onCard = [], sections: own = [], last = nothing }: More = {},
): TemplateResult {
  const { type, node } = host;
  const { sections, more } = layoutOf(type, tab, groups, node);
  const all = [...sections.flatMap(({ items }) => items), ...more].flatMap((item) =>
    item.kind === "field" ? [item.field] : [],
  );
  const among = all.map(fieldName);
  const line = (item: Item, always = false) =>
    item.kind === "block"
      ? blockRow(host, item.group)
      : lineOf(host, item.field, undefined, among, always);
  const shown = (item: Item): boolean =>
    item.kind === "field" && (isFieldSet(node, item.field) || host.isOpen(moreName(item.field)));
  const rare = more.filter(shown);
  const offered = more.flatMap((item) =>
    item.kind === "field" &&
    !shown(item) &&
    needOf(host.resolved, item.field.name, undefined, host.around)?.met !== false
      ? [item.field]
      : [],
  );
  const drawn: { title: string; side: Section["side"]; content: unknown; said?: string }[] =
    sections.map(({ title, side, items }) => {
      const blocks = items.filter((item) => item.kind === "block");
      const used = blocks.filter(({ group }) => on(node, group)).length;
      return {
        title,
        side,
        ...(used && { said: `${used} used` }),
        content: items.map((item) => line(item)),
      };
    });
  if (onCard.length) {
    const there = drawn.find(({ title }) => title === CONTROLS);
    if (there) there.content = [there.content, ...onCard];
    else drawn.push({ title: CONTROLS, side: "end", content: onCard });
  }
  drawn.push(...own);
  const there = drawn.filter(({ content }) => !empty(content));
  // One group alone needs no title: the tab says what it is.
  const titled = there.length > 1;
  const column = (side: Section["side"]) =>
    there
      .filter((section) => section.side === side)
      .map(
        ({ title, content, said }) =>
          html`<section class="section ${side}" aria-label=${title || nothing}>
            ${
              title && titled
                ? html`<div class="title">
                    <h3>${title}</h3>
                    ${said ? html`<span class="dim">${said}</span>` : nothing}
                  </div>`
                : nothing
            }
            ${content}
          </section>`,
      );
  const [start, end] = [column("start"), column("end")];
  const two = start.length > 0 && end.length > 0;
  return html`<div class="sections ${two ? "two" : ""}">
      ${start.length ? html`<div class="column">${start}</div>` : nothing}
      ${end.length ? html`<div class="column">${end}</div>` : nothing}
    </div>
    ${
      rare.length
        ? html`<div class="sections ${two ? "two" : ""}">
            <div class="column">${rare.map((item) => line(item, true))}</div>
          </div>`
        : nothing
    }
    ${last === nothing ? nothing : html`<div class="sections ${two ? "two" : ""}"><div class="column">${last}</div></div>`}
    ${
      offered.length
        ? html`<div class="more-options" role="group" aria-label="More options">
            <span>More</span>
            ${offered.map(
              (field) =>
                html`<button
                  type="button"
                  title=${helpText(type, field.name) ?? nothing}
                  @click=${() => host.setOpen(moreName(field), true)}
                >
                  ${label(field)}
                </button>`,
            )}
          </div>`
        : nothing
    }`;
}

const on = (node: Node, { block }: OptionGroup): boolean =>
  Boolean(block && isNode(node[block]) && node[block].enabled !== false);

const empty = (content: unknown): boolean =>
  Array.isArray(content) && content.flat().every((one) => one === nothing);
