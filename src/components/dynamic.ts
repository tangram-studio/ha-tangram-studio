import type { ReactiveController, ReactiveControllerHost } from "lit";
import { forServer, holds, needs, truthy, type ConditionContext } from "../ha/conditions";
import { isMap, mapValue } from "../ha/maps";
import type { Hass } from "../ha/types";
import {
  CHILDREN,
  partsIn,
  coerce,
  isNode,
  isStatic,
  isTemplate,
  normalize,
  overlay,
  type Node,
} from "../schema/check";
import { COMPONENT_LEVEL, type When } from "../schema/components";
import type { AnyCondition } from "../schema/conditions";
import { hasNothing, partsNow } from "./made";
import { ServerConditions } from "./server-conditions";
import { TemplateSubscriptions } from "./templates";

export interface Now {
  config: Node;
  hidden: boolean;
  /** What hides it: its `visibility` conditions, or its `hidden` option. */
  hiddenBy?: "visibility" | "hidden" | "empty";
  /** Templates that failed or gave something their option cannot be. */
  problems: string[];
}

const listOf = (value: unknown): AnyCondition[] =>
  (value === undefined ? [] : [value].flat()) as AnyCondition[];

/**
 * What an action gives a pop-up's slots: parts of the pop-up, which work out their own options there,
 * for their own entity. Here they are passed on as they are written.
 */
const givenAway = (holder: Node, key: string): boolean =>
  key === "slots" && (holder.action === "popup" || typeof holder.tangram === "string");

/** Where templates stand in a component's own options, and in the places it gives its parts. */
function templatesIn(config: Node): string[] {
  const found: string[] = [];
  const visit = (value: unknown): void => {
    if (isTemplate(value)) found.push(value.template);
    else if (Array.isArray(value)) value.forEach(visit);
    else if (isNode(value))
      for (const [key, child] of Object.entries(value)) if (!givenAway(value, key)) visit(child);
  };
  for (const [key, value] of Object.entries(config)) if (!isStatic(key)) visit(value);
  if (Array.isArray(config.elements))
    for (const { part } of partsIn(config.elements)) visit(part.place);
  return found;
}

/** A component's options as they are at this moment: conditions applied, templates filled in. */
export class Dynamics implements ReactiveController {
  private readonly templates: TemplateSubscriptions;
  private readonly servers: ServerConditions;
  private readonly screens = new Map<string, MediaQueryList>();
  private readonly changed: () => void;
  private clock: ReturnType<typeof setTimeout> | undefined;
  private readonly host: ReactiveControllerHost;
  /** Watches the card's width while a width condition is used, and the answers given so far. */
  private resizes: ResizeObserver | undefined;
  private watched: Element | undefined;
  private width: number | undefined;
  private answers = "";
  private widths: Parameters<typeof answersAt>[1] = [];

  constructor(host: ReactiveControllerHost) {
    this.host = host;
    this.templates = new TemplateSubscriptions(host);
    this.servers = new ServerConditions(host);
    this.changed = () => host.requestUpdate();
    host.addController(this);
  }

  hostDisconnected(): void {
    this.resizes?.disconnect();
    this.resizes = undefined;
    this.watched = undefined;
    this.width = undefined;
    clearTimeout(this.clock);
    this.clock = undefined;
    for (const query of this.screens.values()) query.removeEventListener("change", this.changed);
    this.screens.clear();
  }

  compute(hass: Hass, raw: Node): Now {
    const { when, visibility, hidden, ...base } = raw;
    const branches = (when ?? []) as When[];
    const conditions = [...listOf(visibility), ...branches.flatMap((branch) => listOf(branch.if))];
    const wanted = needs(conditions);
    this.tick(wanted.clock);
    this.measure(wanted.widths, mayHide(listOf(visibility), branches));
    this.templates.sync(
      hass,
      [
        ...new Set([
          ...wanted.templates,
          ...templatesIn(raw),
          ...branches.flatMap((branch) => templatesIn(branch.set)),
        ]),
      ],
      typeof base.entity === "string" ? base.entity : undefined,
    );

    const problems: string[] = [];
    const note = (problem: string) => {
      if (!problems.includes(problem)) problems.push(problem);
    };
    const read = (template: string): unknown => {
      const error = this.templates.error(template);
      if (error !== undefined) note(error);
      return this.templates.raw(template);
    };
    let entity: string | undefined;
    if (isTemplate(base.entity)) {
      const id = read(base.entity.template);
      entity = typeof id === "string" ? id : undefined;
    } else entity = base.entity as string | undefined;
    const servers = wanted.servers.map((condition) => forServer(condition, entity));
    this.servers.sync(hass, servers);
    for (const condition of servers) {
      const error = this.servers.error(condition);
      if (error !== undefined) note(`Condition error: ${error}`);
    }
    const context: ConditionContext = {
      hass,
      entity,
      template: read,
      screen: (query) => this.matches(query),
      width: () => this.width,
      server: (condition) => this.servers.result(condition),
    };

    let config: Node = base;
    let concealed: unknown = hidden;
    for (const branch of branches) {
      if (!listOf(branch.if).every((condition) => holds(condition, context))) continue;
      const { hidden: over, ...set } = branch.set;
      if (over !== undefined) concealed = over;
      config = overlay(config, set);
    }
    if (branches.length) config = normalize(config);

    const type = String(base.type ?? "");
    const fill = (value: unknown, path: string[]): unknown => {
      if (isMap(value)) {
        const given = mapValue(hass, value, entity);
        if (given === undefined) return undefined;
        const result = coerce(type, path, given);
        if (!result.ok) note(`${path.join(".")}: the map gave ${JSON.stringify(given)}`);
        return result.value;
      }
      if (isTemplate(value)) {
        const given = read(value.template);
        if (given === undefined) return undefined;
        const result = coerce(type, path, given);
        if (!result.ok) note(`${path.join(".")}: the template gave ${JSON.stringify(given)}`);
        return result.value;
      }
      if (Array.isArray(value)) return value.map((item, i) => fill(item, [...path, String(i)]));
      if (!isNode(value)) return value;
      const result: Node = {};
      for (const [key, child] of Object.entries(value)) {
        const filled = givenAway(value, key) ? child : fill(child, [...path, key]);
        if (filled !== undefined) result[key] = filled;
      }
      return result;
    };
    // Each part computes its own options, but its place on a canvas or a picture is theirs.
    const placed = (item: unknown, index: number): unknown => {
      if (!isNode(item) || item.place === undefined) return item;
      const { place, ...part } = item;
      const now = fill(place, ["elements", String(index), "place"]);
      // As it is written, the part is the same object, and is not drawn again for it.
      if (JSON.stringify(now) === JSON.stringify(place)) return item;
      return now === undefined ? part : { ...part, place: now };
    };
    const filled: Node = {};
    for (const [key, value] of Object.entries(config)) {
      const now = isStatic(key)
        ? key in CHILDREN && Array.isArray(value)
          ? partsNow(hass, key, value)
          : value
        : fill(value, [key]);
      if (now !== undefined)
        filled[key] = key === "elements" && Array.isArray(now) ? now.map(placed) : now;
    }

    const shown = listOf(visibility).every((condition) => holds(condition, context));
    // Not yet known counts as hidden, so nothing flashes up and goes away again.
    const isHidden = isTemplate(concealed)
      ? ((value) => value === undefined || truthy(value))(read(concealed.template))
      : concealed === true;
    const empty = filled.hide_empty === true && hasNothing(hass, config);
    const hiddenBy = !shown ? "visibility" : isHidden ? "hidden" : empty ? "empty" : undefined;
    return { config: filled, hidden: hiddenBy !== undefined, hiddenBy, problems };
  }

  /** Looks again at the next turn of the clock, so a time condition changes when it should. */
  private tick(every: number): void {
    clearTimeout(this.clock);
    this.clock = undefined;
    if (!every) return;
    const wait = every - (Date.now() % every) + 20;
    this.clock = setTimeout(this.changed, wait);
  }

  /**
   * Watches the width of the card the part is in, while a width condition asks for it, and redraws
   * only when one of their answers changes, not at every pixel. Where a width may hide the part, it
   * is read at once: a hidden card has no width to be told of. Elsewhere the observer tells it before
   * anything is painted, as reading it here would lay the page out once for each card.
   */
  private measure(widths: Parameters<typeof answersAt>[1], atOnce: boolean): void {
    this.widths = widths;
    if (!widths.length) {
      this.resizes?.disconnect();
      this.resizes = undefined;
      this.watched = undefined;
      return;
    }
    if (typeof HTMLElement === "undefined" || !(this.host instanceof HTMLElement)) return;
    const card = cardOf(this.host);
    if (this.watched === card) return;
    this.resizes?.disconnect();
    this.watched = card;
    this.width = undefined;
    if (atOnce && card.isConnected) this.width = card.getBoundingClientRect().width || undefined;
    else this.width = expectedWidth(card);
    this.answers = answersAt(this.width, widths);
    if (typeof ResizeObserver === "undefined") return;
    this.resizes = new ResizeObserver(([entry]) => {
      if (!entry) return;
      this.width = entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width;
      const answers = answersAt(this.width, this.widths);
      if (answers === this.answers) return;
      this.answers = answers;
      this.changed();
    });
    this.resizes.observe(card);
  }

  private matches(query: string): boolean {
    let list = this.screens.get(query);
    if (!list) {
      list = window.matchMedia(query);
      list.addEventListener("change", this.changed);
      this.screens.set(query, list);
    }
    return list.matches;
  }
}

const expected = new WeakMap<Element, number>();

/** How wide a dashboard card is before anything is drawn in it, for what fills it. */
export function expectWidth(card: Element, width: number): void {
  if (width) expected.set(card, width);
}

/** The width told for the dashboard card that this one fills; the observer corrects it. */
function expectedWidth(card: HTMLElement): number | undefined {
  const root = card.getRootNode();
  return root instanceof ShadowRoot ? expected.get(root.host) : undefined;
}

/** Whether a width condition decides if the part is there at all. */
function mayHide(visibility: ReturnType<typeof listOf>, branches: When[]): boolean {
  return (
    needs(visibility).widths.length > 0 ||
    branches.some((branch) => "hidden" in branch.set && needs(listOf(branch.if)).widths.length > 0)
  );
}

/** What each width condition says at this width, as one string to compare. */
function answersAt(
  width: number | undefined,
  widths: { above?: number | undefined; below?: number | undefined }[],
): string {
  return widths
    .map(({ above, below }) =>
      width !== undefined &&
      (above === undefined || width > above) &&
      (below === undefined || width < below)
        ? "1"
        : "0",
    )
    .join("");
}

/**
 * The card a part is in, or is: the nearest one, across shadow roots. A sub-button's width
 * conditions read its button's width, and a button's in a stack or a group its own, not that of all
 * of them together.
 */
function cardOf(element: HTMLElement): HTMLElement {
  let card = element;
  let at: Element = element;
  for (;;) {
    if (isCard(at)) return at as HTMLElement;
    const root = at.getRootNode();
    if (!(root instanceof ShadowRoot)) return card;
    at = root.host;
    if (at instanceof HTMLElement && PART in at) card = at;
  }
}

/** Whether an element is the outer one of a card: its frame, or its place in a stack. */
function isCard(element: Element): boolean {
  const { config } = element as { config?: { type?: unknown } };
  return (
    PART in element && COMPONENT_LEVEL[config?.type as keyof typeof COMPONENT_LEVEL] === "card"
  );
}

/** Set on every component element (`Part`), so a part can find the card it is in. */
export const PART = "tangramPart";
