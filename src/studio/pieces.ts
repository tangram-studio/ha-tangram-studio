import { THEME_VARIABLES, variableKind } from "../tangram/themes";

/**
 * The pieces of what is drawn (a card, its icon, its title) and the theme's settings that shape each.
 *
 * Which do is measured, not listed: a setting is given another value where the piece is drawn, and
 * what the browser then makes of the piece is compared. So it is always true of the piece as it is
 * now, tinted or not, and a new part needs no more here than the names of its pieces.
 */
export interface Piece {
  name: string;
  element: HTMLElement;
  /** What it stands in, the nearest first. */
  within: Piece[];
}

/** What a piece is called, by the element it is, the first that fits; `in` is the part drawing it. */
const NAMES: { is: string; in?: string; name: string }[] = [
  { is: "ha-card.picture", name: "Picture" },
  { is: "ha-card", name: "Card" },
  { is: "tgs-sub-button", name: "Sub-button" },
  { is: "tgs-stepper", name: "Plus and minus" },
  { is: "tgs-badge", name: "Badge" },
  { is: "tgs-slider", name: "Slider" },
  { is: "tgs-divider", name: "Divider" },
  { is: "tgs-progress", name: "Progress bar" },
  { is: ".badge", in: "tgs-icon", name: "Icon badge" },
  { is: ".icon, :not(.icon) > tgs-icon", name: "Icon" },
  { is: "tgs-line.title", name: "Title" },
  { is: "tgs-line.subtitle", name: "Subtitle" },
  { is: "tgs-line", in: "tgs-heading", name: "Heading" },
  { is: ".line", in: "tgs-heading", name: "Line" },
  { is: "tgs-line", in: "tgs-sub-button", name: "Text" },
  { is: ".value", name: "Value" },
  { is: ".arrow", name: "Arrow" },
  { is: ".artworks", name: "Artwork" },
  { is: ".panel", in: "tgs-button", name: "Volume panel" },
  { is: "tgs-row", name: "Row" },
  { is: ".bullet", in: "tgs-row", name: "Bullet" },
  { is: ".press", in: "tgs-row", name: "Press button" },
  { is: ".box", in: "tgs-row", name: "Field" },
  { is: "[role=tablist]", in: "tgs-tabs", name: "Tabs" },
  { is: "tgs-tab", name: "Tab" },
  { is: "nav", name: "Nav bar" },
  { is: "dialog", in: "tgs-popup-dialog", name: "Pop-up" },
  { is: "[role=menu]", in: "tgs-menu", name: "Menu" },
];

const nameOf = (element: Element): string | undefined => {
  const part = (element.getRootNode() as ShadowRoot).host?.localName;
  return NAMES.find((one) => (!one.in || one.in === part) && element.matches(one.is))?.name;
};

/** What is drawn inside an element, a shadow root's before what is put into it. */
const inside = (element: Element): Element[] => [
  ...(element.shadowRoot?.children ?? []),
  ...element.children,
];

/** Home Assistant's own cards take none of these settings. */
const foreign = (element: Element): boolean => element.localName === "tgs-ha-card";

const hasPlace = (element: Element): boolean => {
  const { width, height } = element.getBoundingClientRect();
  return width > 0 && height > 0;
};

/** The pieces drawn in a preview, each before those in it. */
export function piecesIn(root: Element): Piece[] {
  const found: Piece[] = [];
  const visit = (element: Element, within: Piece[]) => {
    if (foreign(element)) return;
    const name = nameOf(element);
    let around = within;
    if (name && hasPlace(element) && getComputedStyle(element).visibility !== "hidden") {
      const piece = { name, element: element as HTMLElement, within };
      found.push(piece);
      around = [piece, ...within];
    }
    for (const one of inside(element)) visit(one, around);
  };
  visit(root, []);
  return found;
}

/** Where a piece is on the screen: a text as far as it goes, and a slider as far as it is filled. */
export function placeOf({ element }: Piece): DOMRect {
  const whole = element.getBoundingClientRect();
  const text = element.shadowRoot?.querySelector("bdi")?.getBoundingClientRect();
  if (element.localName === "tgs-line" && text?.width) {
    const left = Math.max(whole.left, text.left);
    return new DOMRect(left, whole.top, Math.min(whole.right, text.right) - left, whole.height);
  }
  const fill = element.shadowRoot?.querySelector<HTMLElement>(".fill");
  const cut = fill && /inset\(([^)]*)\)/.exec(fill.style.clipPath)?.[1];
  if (!cut) return whole;
  const sides = cut.split(" round ")[0]!.trim().split(/\s+/).map(parseFloat);
  const [top = 0, right = top, bottom = top, left = right] = sides;
  const x = whole.left + (whole.width * left) / 100;
  const y = whole.top + (whole.height * top) / 100;
  return new DOMRect(
    x,
    y,
    Math.max(0, whole.right - (whole.width * right) / 100 - x),
    Math.max(0, whole.bottom - (whole.height * bottom) / 100 - y),
  );
}

/** The smallest piece under a point, the last drawn of those as small. */
export function pieceAt(pieces: readonly Piece[], x: number, y: number): Piece | undefined {
  let best: { piece: Piece; area: number } | undefined;
  for (const piece of pieces) {
    const at = placeOf(piece);
    if (x < at.left || x > at.right || y < at.top || y > at.bottom) continue;
    const area = at.width * at.height;
    if (!best || area <= best.area) best = { piece, area };
  }
  return best?.piece;
}

/** An element of a piece, with those in it that are not a piece of their own. */
interface Drawn {
  element: Element;
  inside: Drawn[];
}

function drawnBy(piece: Piece, others: ReadonlySet<Element>): Drawn {
  const visit = (element: Element): Drawn => ({
    element,
    inside: inside(element)
      .filter((one) => !others.has(one) && !foreign(one) && one.localName !== "style")
      // Read while it is drawn: measuring hides it.
      .filter((one) => hasPlace(one) || isRoom(one) || isWrapper(one))
      .map(visit),
  });
  return visit(piece.element);
}

/** One without a place of its own that others are drawn in. */
const isWrapper = (element: Element): boolean =>
  Boolean(element.shadowRoot) && getComputedStyle(element).display !== "none";

/** The least room a card's text keeps: never seen, but it shapes the card. */
const isRoom = (element: Element): boolean => element.classList.contains("least");

const SIDES = ["Top", "Right", "Bottom", "Left"] as const;
const CORNERS = ["TopLeft", "TopRight", "BottomRight", "BottomLeft"] as const;
const SIZES = ["width", "height", "minWidth", "minHeight", "maxWidth", "maxHeight"] as const;
const isClear = (color: string): boolean => /^(transparent|rgba\(.*, 0\))$|\/ 0\)$/.test(color);

/** The shadows that have a size: one of none is a line that is left out. */
const seenShadow = (shadow: string): string =>
  shadow
    .split(/,(?![^(]*\))/)
    .filter((one) => /[1-9][\d.]*px|0\.\d*[1-9]\d*px/.test(one))
    .join();

/** What an element, or what is drawn before or after it, looks like, as far as it can be seen. */
function lookOf(element: Element, pseudo?: string): string {
  const style = getComputedStyle(element, pseudo);
  if (pseudo && pseudo !== "::backdrop" && ["none", "normal"].includes(style.content)) return "";
  if (style.visibility === "hidden") return isRoom(element) ? style.width : "";
  const shadow = seenShadow(style.boxShadow);
  const said: string[] = [style.opacity, style.filter, style.backdropFilter, shadow];
  const filled = !isClear(style.backgroundColor) || style.backgroundImage !== "none";
  if (filled) said.push(style.backgroundColor, style.backgroundImage);
  const lined = SIDES.filter(
    (side) => style[`border${side}Style`] !== "none" && style[`border${side}Width`] !== "0px",
  );
  for (const side of lined) said.push(style[`border${side}Width`], style[`border${side}Color`]);
  if (filled || lined.length || shadow || style.overflow !== "visible")
    said.push(...CORNERS.map((corner) => style[`border${corner}Radius`]));
  said.push(...SIZES.map((size) => style[size]), ...SIDES.map((side) => style[`padding${side}`]));
  said.push(...SIDES.map((side) => style[`margin${side}`]));
  if (element.children.length > 1 || element.shadowRoot) said.push(style.rowGap, style.columnGap);
  if (element instanceof SVGElement) said.push(style.fill);
  if (pseudo ? !["", '""'].includes(style.content) : hasText(element))
    said.push(style.color, style.fontSize, style.fontWeight, style.fontStyle, style.lineHeight);
  return said.join("|");
}

const hasText = (element: Element): boolean =>
  element instanceof HTMLInputElement ||
  [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim() !== "");

function looksOf({ element, inside: rest }: Drawn): string {
  // Nothing in what is see-through is seen.
  if (getComputedStyle(element).opacity === "0") return "0";
  const own = [
    undefined,
    "::before",
    "::after",
    ...(element.localName === "dialog" ? ["::backdrop"] : []),
  ];
  return [...own.map((pseudo) => lookOf(element, pseudo)), ...rest.map(looksOf)].join("\n");
}

/** Two values unlike any other, by what a setting takes. One of them can be what it already has. */
function probesOf(name: string): [string, string] {
  if (name === "picture-overlay") return ["rgb(255, 0, 254)", "rgb(0, 254, 1)"];
  if (name.endsWith("shadow")) return ["0 0 0 9px rgb(255, 0, 254)", "0 0 0 7px rgb(0, 254, 1)"];
  if (name.endsWith("filter")) return ["invert(0.91)", "invert(0.83)"];
  switch (variableKind(name)) {
    case "color":
      return ["rgb(255, 0, 254)", "rgb(0, 254, 1)"];
    case "percent":
      return ["13%", "97%"];
    case "weight":
      return ["100", "900"];
    case "factor":
      return ["0.31", "1.53"];
    case "font_style":
      return ["italic", "oblique 12deg"];
    default:
      return ["41px", "3px"];
  }
}

const cssName = (name: string): string => `--tangram-${name}`;

/** Hides what a preview draws while `measure` reads it: then sizes are read as they are set, not as
    they come out, nothing that changes takes its time to, and the page is not laid out again. */
function hidden<T>(root: HTMLElement, measure: () => T): T {
  const { display } = root.style;
  // What was scrolled stays so: a box that goes takes that with it.
  const scrolled: [Element, number, number][] = [];
  const all: Element[] = [];
  const moved: [HTMLElement, string][] = [];
  const moving = new Map<string, CSSNumberish | null>();
  const nameOfMove = (index: number, one: Animation) =>
    `${index} ${(one as CSSAnimation).animationName ?? one.id}`;
  const visit = (element: Element) => {
    for (const one of element.getAnimations())
      moving.set(nameOfMove(all.length, one), one.currentTime);
    all.push(element);
    // What moves is read as where its movement starts, once it is hidden: without it, as it is.
    if (element instanceof HTMLElement && getComputedStyle(element).animationName !== "none")
      moved.push([element, element.style.animation]);
    if (element.scrollLeft || element.scrollTop)
      scrolled.push([element, element.scrollLeft, element.scrollTop]);
    inside(element).forEach(visit);
  };
  visit(root);
  const room = root.parentElement;
  if (room) room.style.height = `${room.offsetHeight}px`;
  root.style.display = "none";
  // A text that turns to be read on its card is not shaped by what is under it.
  root.style.setProperty("--tgs-plain-text", "var(--primary-text-color)");
  for (const [element] of moved) element.style.animation = "none";
  try {
    return measure();
  } finally {
    root.style.display = display;
    root.style.removeProperty("--tgs-plain-text");
    for (const [element, animation] of moved) element.style.animation = animation;
    if (room) room.style.height = "";
    for (const [element, left, top] of scrolled) {
      element.scrollLeft = left;
      element.scrollTop = top;
    }
    // Drawn again, what comes in with a movement would do so once more.
    for (const [index, element] of all.entries())
      for (const one of element.getAnimations()) {
        const was = moving.get(nameOfMove(index, one));
        if (was != null) one.currentTime = was;
        else if (one.effect?.getComputedTiming().endTime !== Infinity) one.finish();
      }
  }
}

/** Which of these settings change something, when they are set on an element. */
function changing(on: HTMLElement, names: readonly string[], read: () => string): string[] {
  const usual = read();
  const changed = (some: readonly string[], probe: 0 | 1): boolean => {
    const before = some.map((name) => on.style.getPropertyValue(cssName(name)));
    for (const name of some) on.style.setProperty(cssName(name), probesOf(name)[probe]);
    const now = read();
    for (const [i, name] of some.entries()) {
      if (before[i]) on.style.setProperty(cssName(name), before[i]);
      else on.style.removeProperty(cssName(name));
    }
    return now !== usual;
  };
  // Most change nothing, so they are tried together, and only a half that changes something is
  // looked through.
  const among = (some: readonly string[]): string[] => {
    if (!some.length || !(changed(some, 0) || changed(some, 1))) return [];
    if (some.length === 1) return [...some];
    const half = Math.ceil(some.length / 2);
    return [...among(some.slice(0, half)), ...among(some.slice(half))];
  };
  return among(names);
}

const valueOn = (element: Element, name: string): string =>
  getComputedStyle(element).getPropertyValue(cssName(name)).trim();

/** The settings that a card, or a part of one, gives itself, by its `style` or a theme of its own. */
function ownOf(element: HTMLElement): string[] {
  const { config, command } = element as { config?: Record<string, unknown>; command?: boolean };
  // A card's play button is as large as the part makes it: nobody set that.
  if (command) return [];
  const outer = outOf(element);
  if (!outer || !["style", "theme", "use_light_color"].some((key) => config?.[key] !== undefined))
    return [];
  return [...THEME_VARIABLES].filter((name) => valueOn(element, name) !== valueOn(outer, name));
}

const outOf = (element: Element): Element | null =>
  element.parentElement ?? (element.getRootNode() as ShadowRoot).host ?? null;

/** The elements around a piece, from it to the preview it is drawn in. */
function around({ element }: Piece, root: Element): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (let at: Element | null = element; at && at !== root; at = outOf(at))
    if (at instanceof HTMLElement) found.push(at);
  return found;
}

export interface Shaping {
  /** The settings of the theme that shape it, as it is now. */
  theme: string[];
  /** Those that its card sets itself, whatever the theme has, with their values. */
  card: Record<string, string>;
}

/** What shapes a piece of what `root` draws. */
export function shapingOf(piece: Piece, pieces: readonly Piece[], root: HTMLElement): Shaping {
  const others = new Set(pieces.filter((one) => one !== piece).map((one) => one.element));
  const drawn = drawnBy(piece, others);
  return hidden(root, () => {
    const read = () => looksOf(drawn);
    const theme = changing(root, [...THEME_VARIABLES], read);
    const card: Record<string, string> = {};
    // The nearest to it that sets one is the one that counts.
    for (const at of around(piece, root))
      for (const name of changing(at, ownOf(at), read)) card[name] ??= valueOn(at, name);
    return { theme: theme.filter((name) => !(name in card)), card };
  });
}

/** The settings that shape a piece, when the part `on` that it is of has values of its own for them. */
export function shapedBy(piece: Piece, pieces: readonly Piece[], on: HTMLElement): string[] {
  const others = new Set(pieces.filter((one) => one !== piece).map((one) => one.element));
  const drawn = drawnBy(piece, others);
  return hidden(on, () => changing(on, [...THEME_VARIABLES], () => looksOf(drawn)));
}

/**
 * Says which of the pieces that `root` draws a setting of the theme shapes. All are read at once, and
 * an answer is kept: it is true for as long as `root` draws the same.
 */
export function shapedIn(pieces: readonly Piece[], root: HTMLElement): (name: string) => Piece[] {
  const all = new Set(pieces.map(({ element }) => element));
  const drawn = pieces.map((piece) => drawnBy(piece, all));
  const read = () => drawn.map(looksOf);
  const found = new Map<string, Piece[]>();
  let usual: string[] | undefined;
  const measure = (name: string) => {
    usual ??= read();
    const before = root.style.getPropertyValue(cssName(name));
    const looks = probesOf(name).map((probe) => {
      root.style.setProperty(cssName(name), probe);
      return read();
    });
    if (before) root.style.setProperty(cssName(name), before);
    else root.style.removeProperty(cssName(name));
    return pieces.filter((_, at) => looks.some((look) => look[at] !== usual![at]));
  };
  return (name) => {
    const shaped = found.get(name) ?? hidden(root, () => measure(name));
    found.set(name, shaped);
    return shaped;
  };
}

/** With the settings that the values of these refer to. */
export function withReferred(
  names: readonly string[],
  valueOf: (name: string) => string | undefined,
): Set<string> {
  const all = new Set<string>();
  const add = (name: string) => {
    if (all.has(name) || !THEME_VARIABLES.has(name)) return;
    all.add(name);
    for (const [, other] of (valueOf(name) ?? "").matchAll(/--tangram-([a-z0-9-]+)/g)) add(other!);
  };
  names.forEach(add);
  return all;
}
