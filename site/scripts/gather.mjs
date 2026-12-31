// Builds the site's generated pages from the repository, so `docs/components.md`,
// `docs/theming.md`, the dev tangrams and their screenshots stay the one source:
// - components.md becomes Components: one page per `##` section, its links pointed at the pages,
//   and tangrams.md, swapping.md, filters.md and tabs.md its Tangrams, Swapping parts, Filters and Tabs pages;
// - in all of these, `<!-- options: button -->` becomes the table of a button's options, made by
//   dev/schema.mjs (`npm run build:live`), and what is between `<!-- repository -->` marks is left out;
// - theming.md becomes How themes work and theme-variables.md Theme variables, and the shipped themes the
//   live cards of the Themes page (`src/gathered/`), and bubble-card.md the comparison with Bubble Card, with the theme in
//   `site/themes/` to add where it says `<!-- theme: bubble -->`;
// - the standard tangrams and those in `dev/config/tangram/` become the Examples pages
//   (site/examples.mjs says which, and which share one), with their variants' pictures from
//   `dev/screens/` and their YAML; `<!-- example: tile_light -->` in a docs file is one of them
//   there, with `card` after the name without its YAML. Each picture is held by a live example
//   (`<tangram-live>`, from src/live/live.ts, built into `public/live/` by `npm run build:live`
//   in the repository), which draws the variant instead when it can do without Home Assistant;
//   the tangrams it draws from are written to `public/live/tangrams.json`, and the shipped themes
//   a reader can pick for the examples to `public/live/themes.json`.
// What it writes is git-ignored: `src/content/docs/{components,theming.md,theme-variables.md,compare/bubble-card.md,examples}`,
// `src/gathered/`, `public/screens/`, `public/live/tangrams.json` and `public/live/themes.json`.
import { access, copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import { parse, stringify } from "yaml";
import { exampleConfig, fileOf, needsHomeAssistant } from "../../dev/frozen.mjs";
import { THEME_ORDER } from "../../src/tangram/theme-order.ts";
import { GROUPS, OTHERS, THEMED, UNLISTED, VARIATIONS } from "../examples.mjs";

const SITE = dirname(dirname(fileURLToPath(import.meta.url)));
const ROOT = dirname(SITE);
const DOCS = join(SITE, "src/content/docs");
export const BASE = "/ha-tangram-studio";
const REPO = "https://github.com/tangram-studio/ha-tangram-studio/blob/main";
/** A generated page's "Edit page" opens what it is made from; Starlight's own would be a 404. */
const EDIT = REPO.replace("/blob/", "/edit/");

/** As GitHub and Starlight make heading ids. */
const slug = (text) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s/g, "-");

/** Text for an HTML attribute in double quotes. */
const attr = (text) =>
  String(text).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

/** A card drawn live from its options and the made-up states of its entities. */
const liveExample = (config, states) =>
  `<div><tangram-live component="${attr(JSON.stringify(exampleConfig(config)))}"` +
  ` states="${attr(JSON.stringify(states))}" tangrams="${BASE}/live/tangrams.json"></tangram-live></div>`;

const front = (fields) => `---\n${stringify(fields).trim()}\n---\n\n`;

/** A file of docs/ as the site has it: with its tables of options, without what is for the repository. */
async function docsFile(file) {
  const tables = JSON.parse(await readFile(join(SITE, "options.json"), "utf8"));
  return (await readFile(join(ROOT, "docs", file), "utf8"))
    .replace(/<!-- repository -->[\s\S]*?<!-- \/repository -->\n+/g, "")
    .replace(/<!-- options: (.+?) -->/g, (mark, name) => {
      if (!tables[name]) throw new Error(`docs/${file}: no table for ${mark}`);
      return tables[name];
    });
}

/** A Markdown file in sections, by headings of one level, with the text before the first. */
function sections(text, level) {
  const mark = `${"#".repeat(level)} `;
  const found = [{ title: "", lines: [] }];
  let fence = false;
  for (const line of text.split("\n")) {
    if (line.startsWith("```")) fence = !fence;
    if (!fence && line.startsWith(mark)) found.push({ title: line.slice(mark.length), lines: [] });
    else found.at(-1).lines.push(line);
  }
  return found.map(({ title, lines }) => ({ title, body: lines.join("\n").trim() }));
}

// --- components.md --------------------------------------------------------------------------------

/** Pages of the Components group, from the `##` sections; some are joined or renamed. */
const PAGES = {
  "Using them": { page: "components", title: "Using the components", order: 0 },
  "What every component takes": {
    page: "components/common",
    title: "Common options",
    order: 1,
    source: "common.md",
  },
  Tangrams: { page: "components/tangrams", title: "Tangrams", order: 2, source: "tangrams.md" },
  "Swapping parts": {
    page: "components/swapping",
    title: "Swapping parts",
    order: 3,
    source: "swapping.md",
  },
  Filters: { page: "components/filters", title: "Filters", order: 4, source: "filters.md" },
  Tabs: { page: "components/tabs", title: "Tabs", source: "tabs.md", after: "Group" },
  "Behaviour common to all": { page: "components/behaviour", title: "Behaviour", order: 90 },
};

async function components() {
  // common.md, tangrams.md, swapping.md, filters.md and tabs.md are one more `##` section each, their links to
  // components.md and common.md made local.
  const local = (text) => text.replace(/\]\((?:components|common)\.md(#[^)]+)\)/g, "]($1)");
  const more = async (file) => local((await docsFile(file)).replace(/^# /, "## "));
  const text = [
    local(await docsFile("components.md")),
    await more("common.md"),
    await more("tangrams.md"),
    await more("swapping.md"),
    await more("filters.md"),
    await more("tabs.md"),
  ].join("\n");
  const [intro, ...parts] = sections(text.replace(/^# .*\n/, ""), 2);
  const pages = parts.map((part, index) => {
    const known = PAGES[part.title];
    return {
      ...part,
      heading: part.title,
      page: known?.page ?? `components/${slug(part.title)}`,
      title: known?.title ?? part.title,
      order: known?.order ?? 10 + index,
      source: known?.source ?? "components.md",
      after: known?.after,
    };
  });
  // A page of its own file stands after the page it belongs with.
  for (const page of pages) {
    const before = page.after && pages.find((other) => other.heading === page.after);
    if (before) page.order = before.order + 0.5;
  }
  // Where each heading went, for the links between them.
  const anchors = new Map();
  for (const page of pages) {
    anchors.set(slug(page.heading), `${page.page}/`);
    for (const line of page.body.split("\n")) {
      const heading = /^#{3,} (.*)/.exec(line);
      if (heading) anchors.set(slug(heading[1]), `${page.page}/#${slug(heading[1])}`);
    }
  }
  const links = (body) =>
    body
      .replace(/\]\(#([^)]+)\)/g, (all, id) =>
        anchors.has(id) ? `](${BASE}/${anchors.get(id)})` : all,
      )
      .replace(
        /\]\((theming|theme-variables)\.md(#[^)]*)?\)/g,
        (_, name, hash = "") => `](${BASE}/${name}/${hash})`,
      )
      .replace(
        /\]\((common|tangrams|swapping|filters|tabs)\.md(#[^)]*)?\)/g,
        (_, name, hash = "") => `](${BASE}/components/${name}/${hash})`,
      )
      // Headings one level up: a page's sections are its `##`.
      .replace(/^###/gm, "##")
      .replace(/^####/gm, "###");
  // One of the tangrams, drawn here: `<!-- example: name -->`, or `name card` without its YAML.
  // One that Home Assistant is needed for shows its picture.
  const tangrams = await allTangrams();
  const pictures = new Map();
  for (const [mark, name] of pages.flatMap(({ body }) => [
    ...body.matchAll(/<!-- example: (\w+)( card)? -->/g),
  ])) {
    const one = tangrams.find((each) => each.name === name);
    if (!one) throw new Error(`no tangram for ${mark}`);
    const [first] = await picturesOf(one);
    const needed = needsHomeAssistant(one.tangram);
    if (needed && !first?.png)
      throw new Error(`${mark} cannot be drawn on the page, and has no picture in dev/screens`);
    pictures.set(name, needed ? first : { variant: first?.variant });
  }
  const shown = (body) =>
    body.replace(/<!-- example: (\w+)( card)? -->/g, (_, name, card) => {
      const one = tangrams.find((each) => each.name === name);
      const first = pictures.get(name);
      return [
        liveVariant(one, first?.variant, first),
        ...(one.standard ? [] : [addButton(one, tangrams)]),
        ...(card ? [] : [folded("Its YAML", fenced(ownYaml(one)))]),
      ].join("\n\n");
    });
  // An example marked `<!-- live: { entity: made-up state, ... } -->` is drawn above its YAML.
  const examples = (body) =>
    body.replace(
      /<!-- live: ([\s\S]*?) -->\n+```yaml\n([\s\S]*?)\n```/g,
      (_, made, yaml) => `${liveExample(parse(yaml), parse(made))}\n\n\`\`\`yaml\n${yaml}\n\`\`\``,
    );
  const script = (body) =>
    body.includes("<tangram-live")
      ? `<script type="module" src="${BASE}/live/live.js"></script>\n\n${body}`
      : body;
  await rm(join(DOCS, "components"), { recursive: true, force: true });
  for (const page of pages) {
    const file = join(DOCS, page.page === "components" ? "components/index.md" : `${page.page}.md`);
    await mkdir(dirname(file), { recursive: true });
    const lead = page.page === "components" ? `${links(intro.body)}\n\n` : "";
    await writeFile(
      file,
      front({
        title: page.title,
        sidebar: { order: page.order },
        editUrl: `${EDIT}/docs/${page.source}`,
      }) +
        lead +
        script(examples(shown(links(page.body)))) +
        "\n",
    );
  }
  return pages.length;
}

// --- theming.md -----------------------------------------------------------------------------------

/** The shipped themes: Tile first, the default, then the looks, then the add-ons. */
async function shippedThemes() {
  const folder = join(ROOT, "custom_components/tangram_studio/shipped/themes");
  const themes = await Promise.all(
    (await readdir(folder)).map(async (file) => parse(await readFile(join(folder, file), "utf8"))),
  );
  // Every look is in THEME_ORDER; the add-ons are after them.
  const place = ({ theme, add_on }) => (add_on ? THEME_ORDER.length : THEME_ORDER.indexOf(theme));
  return themes.sort((a, b) => place(a) - place(b));
}

// Pale on a light page, as a background picture for one is.
const PICTURE =
  "linear-gradient(160deg, light-dark(#a8c6ee, #1d3b72), light-dark(#f3bcc4, #e0708a) 55%, light-dark(#ffe3ac, #ffc76b))";
/** The same cards in each shipped look, or with each add-on, live. */
async function themed(themes) {
  const states = {};
  const cards = [];
  for (const [tangram, variant] of THEMED) {
    const file = join(
      ROOT,
      `custom_components/tangram_studio/shipped/tangrams/std_${tangram}.yaml`,
    );
    const { params, states: made } = parse(await readFile(file, "utf8")).variants[variant];
    Object.assign(states, made);
    cards.push({ type: "tangram", tangram, params, grid_options: { columns: 12 } });
  }
  const component = attr(JSON.stringify({ type: "section", cards }));
  const drawn = themes.map(
    ({ name, values, modes }) =>
      `<section>\n<h4>${name}</h4>\n<tangram-live component="${component}"` +
      ` states="${attr(JSON.stringify(states))}" look="${attr(JSON.stringify({ values, modes }))}"` +
      // A see-through look has something to show through.
      `${values?.["backdrop-filter"] ? ` style="--behind: ${PICTURE}"` : ""}` +
      ` bare tangrams="${BASE}/live/tangrams.json"></tangram-live>\n</section>\n`,
  );
  return `<div class="examples">\n${drawn.join("")}</div>`;
}

async function theming() {
  await mkdir(join(SITE, "public/live"), { recursive: true });
  await writeFile(
    join(SITE, "public/live/themes.json"),
    JSON.stringify(
      Object.fromEntries(
        (await shippedThemes()).map((definition) => [
          definition.theme,
          { file: "", origin: "shipped", definition },
        ]),
      ),
    ),
  );
  // The Themes page draws each of them (src/components/Gallery.astro).
  const drawn = join(SITE, "src/gathered");
  await mkdir(drawn, { recursive: true });
  for (const [file, addOns] of [
    ["looks", false],
    ["add-ons", true],
  ])
    await writeFile(
      join(drawn, `${file}.html`),
      await themed((await shippedThemes()).filter(({ add_on }) => (add_on === true) === addOns)),
    );
  for (const name of ["theming", "theme-variables"]) {
    const text = await readFile(join(ROOT, `docs/${name}.md`), "utf8");
    const [, title] = /^# (.+)\n/.exec(text);
    const body = (name === "theming" ? await withOffered(text, "high_contrast") : text)
      .replace(/^# .+\n/, "")
      .replace(/\]\(components\.md#([^)]+)\)/g, (_, id) => `](${BASE}/components/${id}/)`)
      .replace(/\]\(components\.md\)/g, `](${BASE}/components/)`)
      .replace(/\]\(bubble-card\.md#/g, `](${BASE}/compare/bubble-card/#`)
      .replaceAll(`https://tangram-studio.github.io${BASE}/`, `${BASE}/`)
      .replace(
        /\]\((theming|theme-variables)\.md(#[^)]*)?\)/g,
        (_, page, hash = "") => `](${BASE}/${page}/${hash})`,
      )
      .replace(
        /\]\((common|tangrams|swapping|filters|tabs)\.md(#[^)]*)?\)/g,
        (_, page, hash = "") => `](${BASE}/components/${page}/${hash})`,
      )
      // A page is narrower than three such columns: what a variable changes goes under its name.
      .replace(
        /^\| Variable \| Changes \| Default \|\n\|---\|---\|---\|$/gm,
        "| Variable | Default |\n|---|---|",
      )
      .replace(/^\| (`--tangram-[\w-]+`) \| (.+) \| (.+?) \|$/gm, "| $1<br>$2 | $3 |");
    await writeFile(
      join(DOCS, `${name}.md`),
      `${front({ title, editUrl: `${EDIT}/docs/${name}.md` })}<div class="${name}">\n\n${body.trim()}\n\n</div>\n`,
    );
  }
}

// --- bubble-card.md -------------------------------------------------------------------------------

/** A page with one of the site's own themes (site/themes/) where its mark is: drawn, and to add. */
async function withOffered(text, theme) {
  const yaml = (await readFile(join(SITE, `themes/${theme}.yaml`), "utf8")).trim();
  const mark = `<!-- theme: ${theme} -->`;
  if (!text.includes(mark)) throw new Error(`no ${mark}`);
  const offered = [
    `<script type="module" src="${BASE}/live/live.js"></script>`,
    await themed([parse(yaml)]),
    addsYaml(yaml),
    folded("Its YAML", fenced(yaml)),
  ].join("\n\n");
  return text.replace(mark, () => offered);
}

/** The comparison with Bubble Card, with its look as a theme to add. */
async function bubbleCard() {
  const text = await readFile(join(ROOT, "docs/bubble-card.md"), "utf8");
  await writeFile(
    join(DOCS, "compare/bubble-card.md"),
    (await withOffered(text, "bubble")).replace(
      "---\n",
      () => `---\neditUrl: ${EDIT}/docs/bubble-card.md\n`,
    ),
  );
}

// --- the dev tangrams -----------------------------------------------------------------------------

/** The standard tangrams, which ship with the integration, and the dev ones. */
const SHIPPED = join(ROOT, "custom_components/tangram_studio/shipped/tangrams");

async function tangramFiles() {
  const found = [];
  for (const dir of [SHIPPED, join(ROOT, "dev/config/tangram")]) {
    for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
      if (entry.isFile() && entry.name.endsWith(".yaml"))
        found.push(join(entry.parentPath, entry.name));
    }
  }
  return found.sort();
}

const list = (names) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** The name to use for a tangram: `light` of the shipped `std_light`. */
const plain = (id) => id.replace(/^std_/, "");

/** Each page of the examples: its title, when to use it, and the others on it. */
const PAGES_OF = Object.assign({}, ...Object.values(GROUPS));
/** The page that holds a tangram, and where on it. */
const placeOf = (name) => {
  if (PAGES_OF[name]) return `${BASE}/examples/${name}/`;
  for (const [page, { with: others }] of Object.entries(PAGES_OF))
    if (others?.[name]) return `${BASE}/examples/${page}/#${slug(others[name])}`;
  return undefined;
};

/** The names of the tangrams a tangram uses, each once. */
function nested(node, out = new Set()) {
  if (Array.isArray(node)) for (const each of node) nested(each, out);
  else if (node !== null && typeof node === "object") {
    if (node.type === "tangram" && typeof node.tangram === "string") out.add(node.tangram);
    for (const value of Object.values(node)) nested(value, out);
  }
  return [...out];
}

/** An entity id of a variant as a reader would have it: `light.demo_lamp` is `light.lamp`. */
const real = (value) =>
  typeof value === "string"
    ? value.replace(/^([a-z_]+\.)demo_/, "$1")
    : Array.isArray(value)
      ? value.map(real)
      : value !== null && typeof value === "object"
        ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, real(each)]))
        : value;

/** The types that are a part of a card (src/schema/components.ts, COMPONENT_LEVEL). */
const PARTS = new Set(
  "icon text shape slider sub_button stepper row badge divider graph forecast spacer".split(" "),
);

/** How big a tangram is, by what it draws, also through the tangrams it uses or extends. */
function levelOf(tangram, registry, depth = 0) {
  const of = (id) => registry[id]?.definition ?? registry[`std_${id}`]?.definition;
  const { type, tangram: used } = tangram?.render ?? {};
  if (depth > 10 || !tangram) return "card";
  if (!tangram.render) return levelOf(of(tangram.extends), registry, depth + 1);
  if (type === "tangram") return levelOf(of(used), registry, depth + 1);
  return type === "section" ? "section" : PARTS.has(type) ? "part" : "card";
}

const fenced = (yaml) => `\`\`\`yaml\n${yaml.trim()}\n\`\`\``;
const folded = (summary, body) =>
  `<details>\n<summary>${summary}</summary>\n\n${body}\n\n</details>`;

/** How a dashboard uses a tangram: by clicking, and in YAML with what it must be given. */
/** Where it is in the card picker: one of the library's is in the entry that holds them all. */
const listed = (standard, name) =>
  standard ? `**Tangram**, then \`${name}\`` : `**Tangram: ${name}**`;

function useOf({ tangram, name, standard }, level) {
  const given = Object.values(tangram.variants ?? {})[0]?.params ?? {};
  const params = Object.fromEntries(
    Object.entries(tangram.params ?? {})
      .filter(([key, param]) => (param.required || param.type === "list") && key in given)
      .map(([key]) => [key, real(given[key])]),
  );
  const own = { tangram: name, ...(Object.keys(params).length ? { params } : {}) };
  const yaml = (config) => fenced(stringify(config, { lineWidth: 0 }));
  if (level === "section")
    return {
      how: `in the dashboard's editor, press **Create section**, then **Automatic section**, and pick ${listed(standard, name)}`,
      yaml: yaml([{ strategy: { type: "custom:tangram", ...own } }]),
    };
  if (level === "part") {
    const [type, key] =
      tangram.render.type === "row" ? ["list", "rows"] : ["button", "sub_buttons"];
    const card = {
      type: `custom:tangram-${type}`,
      ...(type === "button" ? { entity: "light.lamp" } : {}),
    };
    return {
      how: `add it to a card in the Studio, such as a [${type}](${BASE}/components/${type}/)`,
      yaml: yaml({ ...card, [key]: [{ type: "tangram", ...own }] }),
    };
  }
  return {
    how: `in the dashboard's editor, press **Add card** and pick ${listed(standard, name)}`,
    yaml: yaml({ type: "custom:tangram-card", ...own }),
  };
}

const cell = (value) =>
  String(value ?? "")
    .replaceAll("|", "\\|")
    .replaceAll("\n", " ");

// --- variants that show what pressing another one shows -------------------------------------

/** The domains whose state a press sets, and the two states a switch-like one moves between. */
const PRESSED = {
  light: ["on", "off"],
  switch: ["on", "off"],
  input_boolean: ["on", "off"],
  fan: ["on", "off"],
  humidifier: ["on", "off"],
  siren: ["on", "off"],
  climate: ["on", "off"],
  water_heater: ["on", "off"],
  select: ["on", "off"],
  input_select: ["on", "off"],
  number: ["on", "off"],
  input_number: ["on", "off"],
  cover: ["open", "closed"],
  valve: ["open", "closed"],
  lock: ["locked", "unlocked"],
};
/** What a press sets, or what follows from it; a reading such as a current temperature does not. */
const FOLLOWS = new Set([
  "brightness",
  "color_temp_kelvin",
  "color_temp",
  "hs_color",
  "rgb_color",
  "xy_color",
  "color_mode",
  "percentage",
  "effect",
  "current_position",
  "current_tilt_position",
  "temperature",
  "target_temp_low",
  "target_temp_high",
  "humidity",
  "volume_level",
]);

/**
 * An entity the variant shows in a state that no press could set again (a jammed lock, a cover
 * opening): the example holds it and takes no presses, or pressing would lose it for good.
 */
function heldIn(variant) {
  for (const [entity, mock] of Object.entries(variant?.states ?? {})) {
    const state = typeof mock === "string" ? undefined : mock?.state;
    const pair = PRESSED[entity.split(".")[0]];
    if (typeof state !== "string" || !pair || state === "unavailable") continue;
    const attributes = mock.attributes ?? {};
    const settable = ["options", "hvac_modes", "operation_list"].flatMap((name) =>
      Array.isArray(attributes[name]) ? attributes[name] : [],
    );
    if (!pair.includes(state) && !settable.includes(state) && Number.isNaN(Number(state || "x")))
      return entity;
  }
  return undefined;
}

/** A state the card cannot be pressed into: unavailable, unknown, missing, a made-up long text. */
const special = (variant) =>
  heldIn(variant) !== undefined ||
  Object.values(variant?.states ?? {}).some(
    (mock) => typeof mock === "string" || ["unavailable", "unknown"].includes(mock?.state),
  );

/**
 * What a variant shows apart from what pressing changes; two variants alike in it show the same
 * card, one pressed into the other.
 */
function apartFromPresses(variant, pressed) {
  const own = new Set(pressed.map((param) => variant?.params?.[param]).flat());
  const states = Object.entries(variant?.states ?? {}).map(([entity, mock]) => [
    entity,
    // The state too, unless a press on the card sets it: one of its own entities, of a domain a
    // press sets.
    own.has(entity) && PRESSED[entity.split(".")[0]] ? undefined : mock?.state,
    Object.entries(mock?.attributes ?? {})
      .filter(([name]) => !FOLLOWS.has(name) && !name.endsWith("_mode"))
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  ]);
  states.sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([variant?.params ?? {}, variant?.slots ?? {}, states]);
}

/**
 * The parameters a part of the tangram takes as its entity, and so may press: not those only its
 * `when` or `visibility` rules read, such as an entity that locks it.
 */
function pressedParams(node, out = new Set()) {
  if (Array.isArray(node)) for (const each of node) pressedParams(each, out);
  else if (node !== null && typeof node === "object") {
    if (typeof node.entity?.$param === "string") out.add(node.entity.$param);
    for (const [key, value] of Object.entries(node))
      if (!["when", "visibility", "if", "conditions"].includes(key)) pressedParams(value, out);
    // A nested tangram may press any entity it is given.
    if (typeof node.tangram === "string" || typeof node.type === "string")
      for (const value of Object.values(node.params ?? {}))
        if (typeof value?.$param === "string") out.add(value.$param);
  }
  return out;
}

/**
 * The variant as Home Assistant drew it (src/live/frozen/, by dev/live-snapshot.mjs), published
 * beside the live examples; its address, or undefined when there is none.
 */
async function frozenOf(id, variant) {
  const file = join(id, fileOf(variant));
  try {
    await access(join(ROOT, "src/live/frozen", file));
    await mkdir(join(SITE, "public/live/frozen", id), { recursive: true });
    await copyFile(join(ROOT, "src/live/frozen", file), join(SITE, "public/live/frozen", file));
    return `${BASE}/live/frozen/${id}/${encodeURIComponent(fileOf(variant))}`;
  } catch {
    return undefined;
  }
}

let read;
/** Every tangram there is, the shipped and the dev ones, by file. */
const allTangrams = () =>
  (read ??= (async () => {
    const out = [];
    for (const file of await tangramFiles()) {
      const text = await readFile(file, "utf8");
      const tangram = parse(text, { merge: true });
      if (typeof tangram?.tangram !== "string") continue;
      // Without a description, the comment the file opens with says what it is.
      tangram.description ??=
        /^((?:# .*\n)+)/.exec(text)?.[1].replace(/^# /gm, "").replace(/\n/g, " ").trim() ||
        undefined;
      out.push({
        id: tangram.tangram,
        // A page is about the name to use: `light`, which stands for `std_light` until it is changed.
        name: plain(tangram.tangram),
        standard: file.startsWith(SHIPPED),
        where: file.slice(ROOT.length + 1),
        text,
        tangram,
      });
    }
    return out;
  })());

/** A definition as it is written, without the comment before it and the variants after it. */
const ownYaml = ({ text }) => {
  const at = text.search(/^variants:/m);
  return text.slice(0, at < 0 ? undefined : at).replace(/^(?:# .*\n)+/, "");
};

/** One that does not ship, and those it uses that do not either, as Import reads them. */
function addButton(one, all) {
  const bundle = [one];
  for (const each of bundle)
    for (const used of nested(each.tangram)) {
      const other = all.find(({ id, name }) => id === used || name === used);
      if (other && !other.standard && !bundle.includes(other)) bundle.push(other);
    }
  return addsYaml(bundle.map(({ text }) => text.trim()).join("\n---\n"));
}

/** The button that opens Import with this YAML. */
function addsYaml(yaml) {
  return `<div><tangram-add yaml="${deflateRawSync(`${yaml}\n`, { level: 9 }).toString("base64url")}"></tangram-add></div>`;
}

/** A variant of a tangram, live, with its picture for where it cannot be. */
const liveVariant = ({ id, name }, variant, { png, held, frozen } = {}) =>
  // In a <div>, so that Markdown takes it as a block of HTML and not as a paragraph.
  `<div><tangram-live tangram="${attr(name)}"${variant === undefined ? "" : ` variant="${attr(variant)}"`}` +
  `${held ? ` held="${attr(held)}"` : ""}${frozen ? ` frozen="${attr(frozen)}"` : ""} tangrams="${BASE}/live/tangrams.json">` +
  `${png ? `<img src="${BASE}/screens/${id}/${png}" alt="${attr(`${name}, ${variant ?? ""}`)}" />` : ""}</tangram-live></div>`;

/** The variants to show of a tangram, each with its picture. */
async function picturesOf({ id, tangram }) {
  const variants = Object.entries(tangram.variants ?? {});
  const dir = join(ROOT, "dev/screens", id);
  const shots = join(SITE, "public/screens", id);
  // A variant that only shows what pressing an earlier one shows is left out: that one is
  // pressed into it, and two alike once pressed would only confuse.
  const live = !needsHomeAssistant(tangram);
  const pressed = [...pressedParams(tangram.render)];
  const kept = [];
  for (const [name, variant] of variants) {
    const like =
      live &&
      !special(variant) &&
      kept.find(
        (one) =>
          !special(one.variant) &&
          apartFromPresses(one.variant, pressed) === apartFromPresses(variant, pressed),
      );
    if (like) like.also.push(name);
    else kept.push({ name, variant, also: [] });
  }
  await mkdir(shots, { recursive: true });
  const pictures = [];
  for (const { name, variant, also } of kept) {
    const png = `${name.replace(/[^\p{L}\p{N}_-]+/gu, "_")}.png`;
    const there = await copyFile(join(dir, png), join(shots, png)).then(
      () => true,
      () => false,
    );
    pictures.push({
      name,
      about: variant?.description,
      variant: name,
      also,
      held: heldIn(variant),
      ...(there && { png, frozen: await frozenOf(id, name) }),
    });
  }
  return pictures;
}

const alsoSaid = (also) =>
  also.length ? `Press it to see ${list(also.map((one) => `“${one}”`))} as well.\n\n` : "";

/** What a tangram takes, as tables. */
function takesOf({ tangram }, level) {
  let out = "";
  const params = Object.entries(tangram.params ?? {});
  if (params.length) {
    out += `${level} Inputs\n\n| Name | Takes | About | Default |\n|---|---|---|---|\n`;
    for (const [key, param] of params) {
      out += `| \`${key}\` | ${cell(param?.type)}${param?.required ? ", required" : ""} | ${cell(
        param?.description,
      )} | ${
        param?.default === undefined
          ? ""
          : `\`${cell(stringify(param.default, { collectionStyle: "flow", lineWidth: 0 }).trim())}\``
      } |\n`;
    }
    out += "\n";
  }
  const slots = Object.entries(tangram.slots ?? {});
  if (slots.length) {
    out += `${level} Slots\n\nPlaces for parts of your own.\n\n| Name | Takes | About |\n|---|---|---|\n`;
    for (const [name, slot] of slots)
      out += `| \`${name}\` | ${list([slot?.accepts].flat().map((type) => `\`${type}\``))}${
        slot?.max ? `, at most ${slot.max}` : ""
      } | ${cell(slot?.description)} |\n`;
    out += "\n";
  }
  return out;
}

/** How it is made: its YAML, folded, for who reads or writes it by hand. */
function yamlOf(one) {
  const at = one.text.search(/^variants:/m);
  return [
    folded("Its YAML", fenced(ownYaml(one))),
    ...(at < 0
      ? []
      : [folded("Its variants, with their made-up states", fenced(one.text.slice(at)))]),
    `The whole file: [\`${one.where}\`](${REPO}/${one.where})`,
  ].join("\n\n");
}

async function examples() {
  const out = join(DOCS, "examples");
  await rm(out, { recursive: true, force: true });
  await rm(join(SITE, "public/screens"), { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const all = await allTangrams();
  /** For the live examples: every tangram, as the integration would send it. */
  const registry = Object.fromEntries(
    all.map(({ id, where, standard, tangram }) => [
      id,
      { file: where, origin: standard ? "shipped" : "file", definition: tangram },
    ]),
  );
  for (const { name } of all)
    if (!UNLISTED.has(name) && !placeOf(name))
      throw new Error(`${name} has no page in site/examples.mjs`);
  const byName = (name) => {
    const one = all.find((each) => each.name === name);
    if (!one) throw new Error(`${name} is in site/examples.mjs but is no tangram`);
    return one;
  };
  /** A tangram from its card to how it is put on a dashboard. */
  const start = (one, [first], use) => {
    const { how, yaml } = useOf(one, levelOf(one.tangram, registry));
    return [
      one.tangram.description ?? "",
      ...(first ? [liveVariant(one, first.variant, first), alsoSaid(first.also).trim()] : []),
      ...(use ? [`**Use it when** ${use}`] : []),
      one.standard
        ? `**To use it**, ${how}. It comes with Tangram Studio, as \`${one.name}\`, so there is nothing to copy; [change it in the Studio](${BASE}/studio/#changing-one-from-the-library), and every one you have follows.`
        : `**To use it**, add it to your Studio. Then ${how}.\n\n${addButton(one, all)}`,
      folded("On a dashboard, in YAML", yaml),
    ]
      .filter(Boolean)
      .join("\n\n");
  };
  const states = (one, pictures, level) =>
    pictures
      .slice(1)
      .map(
        (each) =>
          `${level} ${each.name}\n\n${each.about ? `${each.about}\n\n` : ""}${alsoSaid(each.also)}` +
          `${liveVariant(one, each.variant, each)}\n\n`,
      )
      .join("");
  const listed = new Map();
  for (const [name, { title, use, with: others = {} }] of Object.entries(PAGES_OF)) {
    const one = byName(name);
    const pictures = await picturesOf(one);
    listed.set(name, { ...one, first: pictures[0] });
    let page = front({
      title,
      description: one.tangram.description ?? title,
      editUrl: `${EDIT}/${one.where}`,
    });
    page += `<script type="module" src="${BASE}/live/live.js"></script>\n\n`;
    page += `${start(one, pictures, use)}\n\n`;
    // The others on its page, each as short as it can be.
    for (const [other, called] of Object.entries(others)) {
      const each = byName(other);
      const drawn = await picturesOf(each);
      page += `## ${called}\n\n${start(each, drawn)}\n\n`;
      const rest = states(each, drawn, "####");
      if (rest) page += `${folded("In other states", rest.trim())}\n\n`;
      page += `${folded("Its inputs", takesOf(each, "####").trim())}\n\n${yamlOf(each)}\n\n`;
    }
    const rest = states(one, pictures, "###");
    const own = Object.keys(others).length ? `: ${name}` : "";
    if (rest) page += `## In other states${own}\n\n${rest}`;
    page += takesOf(one, "##");
    if (VARIATIONS[name]) {
      page += "## Variations\n\n";
      for (const { title: called, about, states: made, yaml } of VARIATIONS[name])
        page += `### ${called}\n\n${about}\n\n${liveExample(parse(yaml), made)}\n\n${folded("Its YAML", fenced(yaml))}\n\n`;
    }
    page += `## How it is made${own}\n\n${yamlOf(one)}\n`;
    await writeFile(join(out, `${name}.md`), page);
  }
  let index = front({
    title: "Examples",
    sidebar: { order: 0, label: "All examples" },
    editUrl: false,
  });
  index +=
    `<script type="module" src="${BASE}/live/live.js"></script>\n\n` +
    "Ready-made cards and sections. Every one is live: press it to try it. The entities are made " +
    "up, so nothing reaches a house.\n\n" +
    "Most come with Tangram Studio: pick them by name in the dashboard's editor, and " +
    `[change them](${BASE}/studio/#changing-one-from-the-library) as you like. The ones marked ` +
    "**to add** have an **Add to my Studio** button on their page. What the examples use from " +
    `others is in [Credits](${BASE}/credits/).\n\n`;
  for (const [heading, pages] of Object.entries(GROUPS)) {
    index += `## ${heading}\n\n<div class="examples">\n`;
    for (const [name, { title, use }] of Object.entries(pages)) {
      const { first, standard } = listed.get(name);
      index +=
        `<section>\n<h3><a href="${BASE}/examples/${name}/">${title}</a></h3>\n` +
        `<p>${standard ? "" : "<strong>To add.</strong> "}For when ${use}</p>\n` +
        `<tangram-live tangram="${name}"${first ? ` variant="${attr(first.variant)}"` : ""}` +
        `${first?.held ? ` held="${attr(first.held)}"` : ""} bare tangrams="${BASE}/live/tangrams.json"></tangram-live>\n</section>\n`;
    }
    index += "</div>\n\n";
  }
  index += "## With cards from other projects\n\n";
  index +=
    "Any card can be in a tangram, and get inputs and a form that way. These are pictures: the " +
    'cards are not part of this site.\n\n<div class="examples">\n';
  for (const { title, picture, alt, link } of OTHERS)
    index += `<section>\n<h3><a href="${BASE}/${link}">${title}</a></h3>\n<img src="${BASE}/${picture}" alt="${attr(alt)}" loading="lazy" />\n</section>\n`;
  index += "</div>\n";
  await writeFile(join(out, "index.md"), index);
  await mkdir(join(SITE, "public/live"), { recursive: true });
  await writeFile(join(SITE, "public/live/tangrams.json"), JSON.stringify(registry));
  return listed.size;
}

const counts = { components: await components(), examples: await examples() };
await theming();
await bubbleCard();
console.log(`gathered ${counts.components} component pages, theming, ${counts.examples} examples`);
