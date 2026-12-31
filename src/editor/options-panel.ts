import { html, nothing, type TemplateResult } from "lit";
import { isNode, type Node } from "../schema/check";
import { helpText } from "../schema/help";
import { CSS_BOX, isPseudo, type OptionGroup, type Tab } from "./component-form";
import type { Field } from "./forms";
import { moreLines, panel, type Listed } from "../studio/ui";
import {
  CHANGES,
  JOINED,
  LINE_NONE,
  SHOWN,
  blockLayout,
  blockSays,
  layoutOf,
  needOf,
  usualOf,
  type Around,
  type Item,
} from "./option-layout";
import type { Usual } from "./rows";
import { switchName } from "./spoken";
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
  /** It has a value of its own. */
  set?: boolean;
}

/** Which lines the boxes list. */
export interface Listing {
  /** Which ones a box does, where that was chosen. */
  listedIn(title: string): Listed | undefined;
  list(title: string, listed: Listed): void;
  /** What had a value while only what is set is listed: emptied, its line stays. */
  readonly kept: Set<string>;
}

export interface Host extends Listing {
  type: string;
  node: Node;
  /** What counts as set, where that is not the part itself: what a rule changes. */
  own?: Node;
  /** The part with what its inputs have in the preview. */
  resolved: Node;
  around: Around;
  /** One option. */
  row(field: Field, block: string | undefined, extra: Extra): unknown;
  /** Leaves an option out again. */
  clear(field: Field, block: string | undefined): void;
  /** Which blocks are open. */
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

/** What the host adds to a box. */
export interface Added {
  content: unknown;
  /** Whether it has something, for what the box counts and lists. */
  set?: boolean;
}
/** A box of the host's own. */
export interface Box {
  title: string;
  content: () => unknown;
  /** What it has, in words, or as a count. */
  said?: string;
  own?: number;
  total?: number;
  /** Open until it is closed. */
  open?: boolean;
}
export interface More {
  /** At the end of the boxes named. */
  added?: Readonly<Record<string, readonly Added[]>>;
  /** In place of what a box counts. */
  said?: Readonly<Record<string, string>>;
  before?: readonly Box[];
  after?: readonly Box[];
}

const fieldName = ({ name }: Field): string => name;

/** Whether an option of the part has a value of its own. */
export const isFieldSet = (node: Node, field: Field, block?: string): boolean => {
  const joined = block ? undefined : JOINED[field.name];
  if (joined) return joined.parts.some((name) => node[name] !== undefined);
  const holder = block ? node[block] : node;
  return isNode(holder) && holder[field.name] !== undefined;
};

/** Whether an option could do nothing and is not set: it has no line. */
const idle = ({ node, resolved, around }: Host, field: Field, block?: string): boolean =>
  needOf(resolved, field.name, block, around)?.met === false && !isFieldSet(node, field, block);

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
    set: has,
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
  // In a rule, only what it changes.
  const set = host.own && block ? host.own[block] !== undefined : on;
  const { items, more } = blockLayout(group);
  const names = [...items, ...more].flatMap((item) =>
    item.kind === "field" ? [item.field.name] : [],
  );
  const lines = (some: readonly Item[]) =>
    some.map((item) => (item.kind === "field" ? lineOf(host, item.field, block, names) : nothing));
  const moreKey = `${key}:more`;
  const open = host.isOpen(moreKey);
  const changed = more.filter(
    (item) => item.kind === "field" && isFieldSet(node, item.field, block),
  );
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
                .said=${changed.length ? `${changed.length} set` : words}
                .open=${open}
                .content=${() => lines(more)}
                @fold-toggled=${(event: CustomEvent<boolean>) => {
                  event.stopPropagation();
                  host.setOpen(moreKey, event.detail);
                }}
              ></tgs-fold-row>`
            : nothing
        }`;
  return html`<div class="option row whole on-card ${set || given ? "set" : ""}">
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
                .checked=${on}
                @change=${(event: Event) => {
                  event.stopPropagation();
                  const now = (event.target as HTMLInputElement).checked;
                  host.setOpen(key, now);
                  host.switch(toggle, block!, now);
                }}
                >${switchName(title)}</ha-switch
              >`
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

/** Closed until they are asked for: what most parts leave as it is. */
const CLOSED = new Set(["When pressed", "Opens by itself", SHOWN, CHANGES, "Movement"]);

const many = (count: number, one: string): string => `${count} ${one}${count === 1 ? "" : "s"}`;

/** What these two have is said in words: a count of options says nothing there. */
const saysOf = (title: string, node: Node): string | undefined => {
  const count = (value: unknown) => (Array.isArray(value) ? value.length : value ? 1 : 0);
  if (title === CHANGES) return node.when === undefined ? "Never" : many(count(node.when), "rule");
  if (title !== SHOWN) return undefined;
  if (node.hidden === true) return "Hidden";
  return node.visibility === undefined ? "Always" : many(count(node.visibility), "condition");
};

/** One box: what it has while it is closed, and its lines while it is open. */
function boxOf(
  host: Listing,
  title: string,
  meter: { said?: string | undefined; own: number; total: number; has: boolean },
  start: Listed,
  lines: (listed: Listed) => { content: unknown; left: number },
): TemplateResult {
  const listed = host.listedIn(title) ?? start;
  // With nothing set, there is nothing to list.
  const open = listed !== "none" && !(listed === "set" && !meter.has);
  const { content, left } = open ? lines(listed) : { content: nothing, left: 0 };
  return panel(
    title,
    html`${content}${
      left
        ? moreLines(`Show ${left} more`, true, () => host.list(title, "all"))
        : open && listed === "all" && host.listedIn(title) === "all" && lines("usual").left
          ? moreLines("Show less", false, () => host.list(title, "usual"))
          : nothing
    }`,
    {
      open,
      ...(meter.said === undefined
        ? { meter: { own: meter.own, total: meter.total } }
        : { said: meter.said }),
      toggled: (now) => host.list(title, now ? "usual" : "none"),
    },
  );
}

/** A box with content of its own, beside those of the options. */
export const drawBox = (
  host: Listing,
  { title, content, said, own = 0, total = 0, open = false }: Box,
): TemplateResult =>
  boxOf(
    host,
    title,
    { said: said ?? (total ? undefined : ""), own, total, has: own > 0 },
    open ? "usual" : "none",
    () => ({ content: content(), left: 0 }),
  );

/** A part's own CSS, for the end of its Style tab: closed until it is asked for. */
export function cssBox(host: Host, groups: readonly OptionGroup[]): unknown {
  const field = groups.find(({ title }) => title === CSS_BOX)?.fields[0];
  if (!field) return nothing;
  const set = isFieldSet(host.own ?? host.node, field);
  return drawBox(host, {
    title: CSS_BOX,
    said: set ? "Set" : "",
    own: set ? 1 : 0,
    content: () => host.row(field, undefined, { set }),
  });
}

/** A tab of a part's options, in boxes that open, as a theme's settings are. */
export function optionsPanel(
  host: Host,
  tab: Tab,
  groups: readonly OptionGroup[],
  { added = {}, said = {}, before = [], after = [] }: More = {},
): TemplateResult {
  const { type, node, own = node, kept } = host;
  const sections = layoutOf(type, tab, groups, node);
  // The host may add to a box that has nothing else.
  for (const title of Object.keys(added))
    if (added[title]!.length && !sections.some((one) => one.title === title))
      sections.push({ title, items: [], rare: [] });
  const among = sections
    .flatMap(({ items, rare }) => [...items, ...rare])
    .flatMap((item) => (item.kind === "field" ? [fieldName(item.field)] : []));
  const isSet = (item: Item): boolean =>
    item.kind === "block" ? on(own, item.group) : isFieldSet(own, item.field);
  const named = (item: Item): string =>
    item.kind === "block" ? blockKey(item.group) : item.field.name;
  const line = (item: Item) =>
    item.kind === "block" ? blockRow(host, item.group) : lineOf(host, item.field, undefined, among);
  // Where all of them would be closed, they are open: a tab with only titles says nothing.
  const alone =
    sections.length + before.length + after.length === 1 ||
    (!before.length && sections.every(({ title }) => CLOSED.has(title)));
  return html`${before.map((box) => drawBox(host, box))}
  ${sections.map(({ title, items, rare }) => {
    const useful = (some: readonly Item[]) =>
      some.filter((item) => item.kind === "block" || !idle(host, item.field));
    const [common, seldom] = [useful(items), useful(rare)];
    const extra = added[title] ?? [];
    const all = [...common, ...seldom];
    // Every one of its options is for something this part is not.
    if (!all.length && !extra.length && !said[title]) return nothing;
    const count = all.filter(isSet).length + extra.filter(({ set }) => set).length;
    const words = said[title] ?? saysOf(title, node);
    return boxOf(
      host,
      title,
      {
        said: words,
        own: count,
        total: all.length + extra.length,
        has: count > 0 || all.some((item) => kept.has(named(item))),
      },
      !alone && (CLOSED.has(title) || !(common.length || extra.length || count)) ? "none" : "usual",
      (listed) => {
        const shown = (item: Item): boolean => {
          if (isSet(item)) kept.add(named(item));
          return listed === "all" || isSet(item) || kept.has(named(item))
            ? true
            : listed === "usual" && (!common.length || !seldom.includes(item));
        };
        const some = all.filter(shown);
        const parts = listed === "set" ? extra.filter(({ set }) => set) : extra;
        return {
          content: html`${some.map(line)}${parts.map(({ content }) => content)}`,
          left: all.length + extra.length - some.length - parts.length,
        };
      },
    );
  })}
  ${after.map((box) => drawBox(host, box))}`;
}

const on = (node: Node, { block }: OptionGroup): boolean =>
  Boolean(block && isNode(node[block]) && node[block].enabled !== false);
