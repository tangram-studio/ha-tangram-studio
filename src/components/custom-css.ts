// A part's own CSS (`css`), for what no option or variable reaches. In it `&`, or nothing, is the part
// itself, and its pieces have names of ours (`.title`, `.icon`): the selectors of what draws them are
// put in their place, so what a part is made of can change without breaking anyone's CSS.

/** The pieces of each type, by the name they have in CSS, and what draws each inside the part. */
export const PIECES: Record<string, Record<string, string>> = {
  button: {
    title: "#title",
    subtitle: "#subtitle",
    icon: ":is(.icon, .row > tgs-icon)",
    value: ".value",
    arrow: ".arrow",
    artwork: ".artworks",
    sub_buttons: ".subs",
  },
  row: {
    title: "#title",
    subtitle: "#subtitle",
    icon: ":is(.icon, .row > tgs-icon)",
    value: "#value",
    bullet: ".bullet",
    press: ".press",
    field: ".box",
    sub_buttons: ".subs",
  },
  badge: { title: ".title", subtitle: ".subtitle", icon: "tgs-icon", arrow: ".arrow" },
  sub_button: { title: "tgs-line", icon: "tgs-icon", arrow: ".arrow" },
  heading: { title: "tgs-line", icon: "tgs-icon", line: ".line", sub_buttons: ".subs" },
  text: { title: ".title", subtitle: ".subtitle" },
  icon: { icon: ":is(ha-icon, ha-state-icon, img):not(.badge > *)" },
  slider: { fill: ".fill", value: ".value" },
};

/** One rule on its own: what it is within (`@media`), whom it is about, from `&`, and what it says. */
interface Rule {
  within: string[];
  selector: string;
  says: string[];
}

interface Read {
  rules: Rule[];
  /** Whole at-rules that stand apart: `@keyframes`. */
  apart: string[];
  problems: string[];
}

const NOTHING: Read = { rules: [], apart: [], problems: [] };

/** Without its comments, but not what looks like one in quotes or an address; undefined if one stays open. */
function bare(text: string): string | undefined {
  let open = false;
  const said = text.replace(
    /("(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|url\([^)"']*\))|\/\*[\s\S]*?(\*\/|$)/gi,
    (_, kept?: string, end?: string) => {
      if (kept === undefined && !end) open = true;
      return kept ?? " ";
    },
  );
  return open ? undefined : said;
}

const CLOSES: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

/**
 * Goes through the signs that are not in quotes, each with the brackets around it; false if a bracket
 * or a quote is left open, or closed by another.
 */
function walk(text: string, visit: (sign: string, at: number, within: string) => void): boolean {
  let within = "";
  let quote = "";
  for (let at = 0; at < text.length; at++) {
    const sign = text[at]!;
    if (sign === "\\") at++;
    else if (quote) {
      if (sign === "\n") return false;
      if (sign === quote) quote = "";
    } else if (sign === '"' || sign === "'") quote = sign;
    else if (sign in CLOSES) {
      visit(sign, at, within);
      within += CLOSES[sign];
    } else if (")]}".includes(sign)) {
      if (!within.endsWith(sign)) return false;
      within = within.slice(0, -1);
      visit(sign, at, within);
    } else visit(sign, at, within);
  }
  return !within && !quote;
}

/** Splits at a sign, but not within brackets or quotes. */
function splitAt(text: string, sign: string): string[] {
  const found: string[] = [];
  let from = 0;
  walk(text, (one, at, within) => {
    if (one !== sign || within) return;
    found.push(text.slice(from, at));
    from = at + 1;
  });
  return [...found, text.slice(from)].map((part) => part.trim()).filter(Boolean);
}

/** A block's own declarations, and the blocks in it, in their order; undefined if a bracket is missing. */
function blocksIn(text: string): { says: string[]; blocks: [string, string][] } | undefined {
  const says: string[] = [];
  const blocks: [string, string][] = [];
  let from = 0;
  let open = 0;
  let head = "";
  const whole = walk(text, (sign, at, within) => {
    if (within) return;
    if (sign === "{") {
      // What stands before it and ends in a semicolon is said by this block itself.
      const before = splitAt(text.slice(from, at), ";");
      head = before.pop() ?? "";
      says.push(...before);
      open = at + 1;
    } else if (sign === "}") {
      blocks.push([head, text.slice(open, at)]);
      from = at + 1;
    }
  });
  if (!whole) return undefined;
  says.push(...splitAt(text.slice(from), ";"));
  return { says, blocks };
}

const read = new Map<string, Read>();
/** As many as are kept: while one is typed in the Studio, each letter makes another. */
const KEPT = 200;

function remember<T>(cache: Map<string, T>, key: string, make: () => T): T {
  let found = cache.get(key);
  if (found === undefined) {
    if (cache.size >= KEPT) cache.delete(cache.keys().next().value!);
    cache.set(key, (found = make()));
  }
  return found;
}

/** More than anyone writes: rules within rules multiply, and would stop the page. */
const MOST = 500;

/** A selector within another's rule. A state alone is the other's own: `:hover` is `&:hover`. */
const joined = (parent: string, one: string): string =>
  one.includes("&")
    ? one.replaceAll("&", parent)
    : one.startsWith(":")
      ? parent + one
      : `${parent} ${one}`;

/** Its rules, each on its own, however they were nested. */
function readCss(text: string): Read {
  return remember(read, text, () => {
    const rules: Rule[] = [];
    const apart: string[] = [];
    const problems = new Set<string>();
    let whole = true;
    const stop = (why: string): void => {
      whole = false;
      problems.add(why);
    };
    const visit = (body: string, about: string[], within: string[]): void => {
      if (!whole) return;
      const found = blocksIn(body);
      if (!found) return stop("css: a bracket or a quote is not closed");
      const refuse = (head: string): void => {
        problems.add(`css: ${head.split(/[\s({]/)[0]} is not taken here`);
      };
      const says = found.says.filter((one) => !one.startsWith("@") || refuse(one));
      if (says.length) for (const selector of about) rules.push({ within, selector, says });
      if (rules.length > MOST) return stop(`css: more than ${MOST} rules`);
      for (const [head, inside] of found.blocks) {
        if (/^@(media|supports|container|starting-style)\b/i.test(head))
          visit(inside, about, [...within, head]);
        else if (/^@keyframes\s/i.test(head)) apart.push(wrapped(within, `${head} {${inside}}`));
        else if (head.startsWith("@")) refuse(head);
        else {
          const each = splitAt(head, ",");
          if (each.length * about.length > MOST) return stop(`css: more than ${MOST} rules`);
          visit(
            inside,
            about.flatMap((parent) => each.map((one) => joined(parent, one))),
            within,
          );
        }
      }
    };
    const said = bare(text);
    if (said === undefined) stop("css: a comment is not closed");
    else visit(said, ["&"], []);
    return whole
      ? { rules, apart, problems: [...problems] }
      : { ...NOTHING, problems: [...problems] };
  });
}

/** A rule in the queries it is within. */
const wrapped = (within: readonly string[], rule: string): string =>
  within.reduceRight((inside, head) => `${head} { ${inside} }`, rule);

/** The states a rule asks for (`now`), and what it draws before or after what it is about (`made`). */
interface State {
  now: string;
  made: string;
}

/** One state, as `:hover`, `:nth-child(2n+1)` or `:not(:hover, :focus)`; what is drawn, as `::before`. */
const STATE = /^(::?)([a-z-]+)/i;
/** Written with one colon too, from the first days of CSS. */
const DRAWN = /^(before|after|first-line|first-letter)$/i;

/** The states a selector starts with, and what is left of it; what they hold can only be states. */
function statesOf(text: string): State & { rest: string } {
  let now = "";
  let made = "";
  let rest = text;
  for (let state = STATE.exec(rest); state; state = STATE.exec(rest)) {
    const [head, colons, name] = state;
    let after = rest.slice(head.length);
    let held = "";
    if (after.startsWith("(")) {
      let end = 0;
      walk(after, (sign, at, within) => {
        if (!end && sign === ")" && !within) end = at;
      });
      held = after.slice(0, end + 1);
      after = after.slice(end + 1);
      const inside = held.slice(1, -1);
      const fine = /^(not|is|where)$/i.test(name!)
        ? splitAt(inside, ",").every((one) => {
            const of = statesOf(one.replace(/^&/, ""));
            return !of.rest && !of.made;
          })
        : /^nth-/i.test(name!)
          ? /^[\sn\d+-]+$|^\s*(odd|even)\s*$/i.test(inside)
          : /^(dir|lang|state)$/i.test(name!) && /^[\s\w",-]+$/.test(inside);
      if (!fine) break;
    } else if (/^(host|root|scope)$/i.test(name!)) break;
    if (colons === "::" || DRAWN.test(name!)) made += `::${name}${held}`;
    // A state of what is drawn, as `::before:hover`, is no state of the part.
    else if (made) made += head + held;
    else now += head + held;
    rest = after;
  }
  return { now, made, rest };
}

/**
 * Whom a rule is about: the part, or a piece of it. Undefined for what cannot be used: an element, an
 * id, a place among others.
 */
function aboutOf(selector: string): { part: State; piece?: State & { name: string } } | undefined {
  const { rest, ...part } = statesOf(selector.replace(/^&/, ""));
  if (!rest) return { part };
  const [, name, more] = /^\s+\.([a-z_][\w-]*)([\s\S]*)$/i.exec(rest) ?? [];
  if (!name || part.made) return undefined;
  const { rest: left, ...piece } = statesOf(more!);
  return left ? undefined : { part, piece: { ...piece, name } };
}

const aPiece = ({ selector }: Rule): boolean => aboutOf(selector)?.piece !== undefined;

/** What is wrong with a rule for this type of part, if anything. */
function wrongWith({ selector, says }: Rule, type: string): string | undefined {
  const names = Object.keys(PIECES[type] ?? {});
  const about = aboutOf(selector);
  const can = names.length
    ? `a ${type} has ${names.map((name) => `.${name}`).join(", ")}`
    : `a ${type} has no pieces to name, only & for itself`;
  if (!about)
    return `css: "${selector.replace(/^& /, "")}" cannot be used: a rule is about & or one piece, and their states; ${can}`;
  const { piece } = about;
  if (!piece) return undefined;
  if (!names.includes(piece.name)) return `css: there is no piece .${piece.name}: ${can}`;
  // What an icon is drawn in follows its state, and is said on the icon itself.
  return piece.name === "icon" && !piece.made && says.some((one) => /^color\s*:/i.test(one))
    ? "css: the colour of an icon is an option, not CSS"
    : undefined;
}

/** What is wrong with it: said on the card, as for any other option. */
export function cssProblems(css: string, type: string): string[] {
  const { rules, problems } = readCss(css);
  const wrong = rules.map((rule) => wrongWith(rule, type)).filter((one) => one !== undefined);
  return [...new Set([...problems, ...wrong])];
}

/** An input (`${size}`) in it, whose value only a use of the tangram knows. */
const INPUT = "--input--";

/** What is wrong with it as written in a tangram, where an input stands for what is not known yet. */
export function wrongIn(css: string, type: string): { problems: string[]; unknown: string[] } {
  const text = css.replace(/\$\{[^}]*\}/g, INPUT);
  const sure = (one: string): boolean => !one.includes(INPUT);
  return { problems: cssProblems(text, type).filter(sure), unknown: unknownIn(text).filter(sure) };
}

/** What this browser makes nothing of, a misspelt property or value: said where it is written. */
function unknownIn(css: string): string[] {
  if (typeof CSS === "undefined") return [];
  const known = (one: string): boolean => {
    const at = one.indexOf(":");
    const value = one.slice(at + 1).replace(/!\s*important\s*$/, "");
    return at > 0 && CSS.supports(one.slice(0, at).trim(), value.trim());
  };
  return [...new Set(readCss(css).rules.flatMap(({ says }) => says))].filter((one) => !known(one));
}

const written = ({ within, says }: Rule, selector: string): string =>
  wrapped(within, `${selector} { ${says.join("; ")} }`);

/** What of it is about the pieces, for the element that draws them inside the card's own. */
export function piecesOf(css: string): string | undefined {
  const { rules, apart } = readCss(css);
  const about = rules.filter(aPiece);
  if (!about.length) return undefined;
  return [...apart, ...about.map((rule) => written(rule, rule.selector))].join("\n");
}

/** Beats every rule of the part's own, whatever it names; `more` is a state of the part itself. */
const host = (more = ""): string => `:host(:not(#tgs)${more})`;

const sheets = new Map<string, string>();

/**
 * The style sheet for a part's shadow root. `face` is what `&` stands for there: `:host`, or what draws
 * the card.
 */
export function sheetText(css: string, type: string, face: string): string {
  return remember(sheets, `${type} ${face} ${css}`, () => {
    const { rules, apart } = readCss(css);
    const pieces = PIECES[type] ?? {};
    const own = face === ":host";
    const placed = rules
      .filter((rule) => !wrongWith(rule, type))
      .map((rule) => {
        const { part, piece } = aboutOf(rule.selector)!;
        const itself = own ? host(part.now) : `${host()} ${face}${part.now}`;
        const inside = piece ? ` ${pieces[piece.name]!}${piece.now}${piece.made}` : "";
        return { rule, at: itself + part.made + inside, draws: !!part.made };
      });
    const still = placed.filter(({ rule }) =>
      rule.says.some((one) => /^(-webkit-)?(animation|transition)/i.test(one)),
    );
    return [
      // What is drawn before or after the part is placed in the part, not in what is around it.
      ...(placed.some(({ draws }) => draws)
        ? [`:where(${own ? face : `:host ${face}`}) { position: relative }`]
        : []),
      ...apart,
      ...placed.map(({ rule, at }) => written(rule, at)),
      // Nothing moves for those who ask for less motion, whoever wrote it. Each on its own: one that
      // a browser does not know would take the others with it.
      ...[...new Set(still.map(({ at }) => at))].map(
        (at) =>
          `@media (prefers-reduced-motion: reduce) { ${at} { animation: none !important; transition: none !important } }`,
      ),
    ].join("\n");
  });
}

/** Whether it draws something after the part, where a card draws its border. */
export const drawsAfter = (css: string | undefined): boolean =>
  !!css &&
  readCss(css).rules.some(({ selector }) => aboutOf(selector)?.part.made.startsWith("::after"));
