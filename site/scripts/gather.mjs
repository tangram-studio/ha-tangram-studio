// Builds the site's generated pages from the repository, so `docs/components.md`,
// `docs/theming.md`, the dev tangrams and their screenshots stay the one source:
// - components.md becomes Components: one page per `##` section, its links pointed at the pages,
//   and tangrams.md, swapping.md, filters.md and tabs.md its Tangrams, Swapping parts, Filters and Tabs pages;
// - in all of these, `<!-- options: button -->` becomes the table of a button's options, made by
//   dev/schema.mjs (`npm run build:live`), and what is between `<!-- repository -->` marks is left out;
// - theming.md becomes Theming;
// - every tangram in `dev/config/tangram/` becomes an Examples page, with its variants' pictures
//   from `dev/screens/` and its YAML. Each picture is held by a live example
//   (`<tangram-live>`, from src/live/live.ts, built into `public/live/` by `npm run build:live`
//   in the repository), which draws the variant instead when it can do without Home Assistant;
//   the tangrams it draws from are written to `public/live/tangrams.json`, and the shipped themes
//   a reader can pick for the examples to `public/live/themes.json`.
// What it writes is git-ignored: `src/content/docs/{components,theming.md,examples}`,
// `public/screens/`, `public/live/tangrams.json` and `public/live/themes.json`.
import { access, copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, stringify } from "yaml";
import { exampleConfig, fileOf, needsHomeAssistant } from "../../dev/frozen.mjs";
import { THEME_ORDER } from "../../src/tangram/theme-order.ts";
import { GROUPS, THEMED, UNLISTED, VARIATIONS } from "../examples.mjs";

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
      .replace(/\]\(theming\.md(#[^)]*)?\)/g, (_, hash = "") => `](${BASE}/theming/${hash})`)
      .replace(
        /\]\((common|tangrams|swapping|filters|tabs)\.md(#[^)]*)?\)/g,
        (_, name, hash = "") => `](${BASE}/components/${name}/${hash})`,
      )
      // Headings one level up: a page's sections are its `##`.
      .replace(/^###/gm, "##")
      .replace(/^####/gm, "###");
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
        script(examples(links(page.body))) +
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

const PICTURE = "linear-gradient(160deg, #1d3b72, #e0708a 55%, #ffc76b)";
/** The same cards in each shipped theme, live. */
async function themed() {
  const themes = await shippedThemes();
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
    ({ name, add_on, values, modes }) =>
      `<section>\n<h3>${name}${add_on ? ", on top of Tile" : ""}</h3>\n<tangram-live component="${component}"` +
      ` states="${attr(JSON.stringify(states))}" look="${attr(JSON.stringify({ values, modes }))}"` +
      // A see-through look has something to show through.
      `${values?.["backdrop-filter"] ? ` style="background: ${PICTURE}"` : ""}` +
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
  const text = await readFile(join(ROOT, "docs/theming.md"), "utf8");
  const mark = "<!-- live: every theme -->";
  if (!text.includes(mark)) throw new Error(`docs/theming.md has no ${mark}`);
  const live = await themed();
  const body = text
    .replace(/^# Theming\n/, "")
    .replace(mark, () => live)
    .replace(/\]\(components\.md#([^)]+)\)/g, (_, id) => `](${BASE}/components/${id}/)`)
    .replace(/\]\(components\.md\)/g, `](${BASE}/components/)`)
    .replace(
      /\]\((common|tangrams|swapping|filters|tabs)\.md(#[^)]*)?\)/g,
      (_, name, hash = "") => `](${BASE}/components/${name}/${hash})`,
    );
  await writeFile(
    join(DOCS, "theming.md"),
    front({ title: "Theming", editUrl: `${EDIT}/docs/theming.md` }) +
      `<script type="module" src="${BASE}/live/live.js"></script>\n\n${body.trim()}\n`,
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

/** Each example page's title. */
const TITLES = Object.assign({}, ...Object.values(GROUPS));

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

/** How a dashboard uses a tangram, with the parameters it must be given, from its first variant. */
function useOf(tangram, id, level) {
  const given = Object.values(tangram.variants ?? {})[0]?.params ?? {};
  const params = Object.fromEntries(
    Object.entries(tangram.params ?? {})
      .filter(([name, param]) => (param.required || param.type === "list") && name in given)
      .map(([name]) => [name, real(given[name])]),
  );
  const own = { tangram: id, ...(Object.keys(params).length ? { params } : {}) };
  const yaml = (config) => `\`\`\`yaml\n${stringify(config, { lineWidth: 0 }).trim()}\n\`\`\``;
  if (level === "section")
    return `In the dashboard's editor: **Create section**, **Automatic section**, then **Tangram: ${id}**. Or in YAML, as a section:\n\n${yaml([{ strategy: { type: "custom:tangram", ...own } }])}`;
  if (level === "part") {
    const [type, key] =
      tangram.render.type === "row" ? ["list", "rows"] : ["button", "sub_buttons"];
    const card = {
      type: `custom:tangram-${type}`,
      ...(type === "button" ? { entity: "light.lamp" } : {}),
    };
    return `It is a part of a card, here of a [${type}](${BASE}/components/${type}/):\n\n${yaml({ ...card, [key]: [{ type: "tangram", ...own }] })}`;
  }
  return `In the dashboard's editor, add a card and pick **Tangram: ${id}**. Or in YAML:\n\n${yaml({ type: "custom:tangram-card", ...own })}`;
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

async function examples() {
  const out = join(DOCS, "examples");
  const shots = join(SITE, "public/screens");
  await rm(out, { recursive: true, force: true });
  await rm(shots, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const listed = [];
  const shippedNames = new Set();
  for (const file of await tangramFiles())
    if (file.startsWith(SHIPPED)) shippedNames.add(plain(basename(file, ".yaml")));
  /** For the live examples: every tangram, as the integration would send it. */
  const registry = {};
  for (const file of await tangramFiles()) {
    const text = await readFile(file, "utf8");
    const tangram = parse(text, { merge: true });
    const id = tangram?.tangram;
    if (typeof id !== "string") continue;
    // Without a description, the comment the file opens with says what it is.
    tangram.description ??=
      /^((?:# .*\n)+)/.exec(text)?.[1].replace(/^# /gm, "").replace(/\n/g, " ").trim() || undefined;
    const standard = file.startsWith(SHIPPED);
    registry[id] = {
      file: file.slice(ROOT.length + 1),
      origin: standard ? "shipped" : "file",
      definition: tangram,
    };
    // A page is about the name to use: `light`, which stands for `std_light` until it is changed.
    const name = plain(id);
    const params = Object.entries(tangram.params ?? {});
    const variants = Object.entries(tangram.variants ?? {});
    const dir = join(ROOT, "dev/screens", id);
    const pictures = [];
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
    for (const { name, variant, also } of kept) {
      const png = `${name.replace(/[^\p{L}\p{N}_-]+/gu, "_")}.png`;
      try {
        await mkdir(join(shots, id), { recursive: true });
        await copyFile(join(dir, png), join(shots, id, png));
        pictures.push({
          name,
          png,
          about: variant?.description,
          variant: name,
          also,
          held: heldIn(variant),
          frozen: await frozenOf(id, name),
        });
      } catch {
        // A variant without a picture is listed without one.
        pictures.push({ name, about: variant?.description, also });
      }
    }
    // A tangram without variants may still have a picture of its own.
    if (!variants.length) {
      for (const png of await readdir(dir).catch(() => [])) {
        if (!png.endsWith(".png") || /\.(new|diff)\.png$/.test(png)) continue;
        await mkdir(join(shots, id), { recursive: true });
        await copyFile(join(dir, png), join(shots, id, png));
        pictures.push({ name: basename(png, ".png").replaceAll("_", " "), png });
      }
    }
    if (UNLISTED.has(name)) continue;
    const title = TITLES[name];
    if (!title) throw new Error(`${name} has no title in site/examples.mjs`);
    const where = file.slice(ROOT.length + 1);
    const level = tangram.level ?? "card";
    let page = front({
      title,
      description: tangram.description ?? `The ${name} tangram.`,
      editUrl: `${EDIT}/${where}`,
    });
    page += `${tangram.description ?? ""}\n\n`;
    page += standard
      ? `**\`${name}\`** ships with Tangram Studio, so there is nothing to copy. [Change it in the Studio](${BASE}/studio/#changing-a-standard-tangram), and every one you have follows.\n\n`
      : `**\`${id}\`** is a worked example, not installed with Tangram Studio: copy [its YAML](#the-tangram) into a file in \`config/tangram/\`, or paste it into the Studio's **Import**.\n\n`;
    const others = nested(tangram.render).filter((used) => !shippedNames.has(plain(used)));
    if (others.length)
      page += `It uses ${list(others.map((used) => `[\`${used}\`](${BASE}/examples/${used}/)`))}, so copy that too.\n\n`;
    page += `## Use it\n\n${useOf(tangram, name, level)}\n\n`;
    if (pictures.length) {
      page += `<script type="module" src="${BASE}/live/live.js"></script>\n\n`;
      page +=
        "## How it looks\n\nThe entities are made up. Press a card to try it; the line under it says how.\n\n";

      for (const { name: shown, png, about, variant, also = [], held, frozen } of pictures) {
        page += `### ${shown}\n\n${about ? `${about}\n\n` : ""}`;
        if (also.length)
          page += `Press it to see ${list(also.map((one) => `“${one}”`))} as well.\n\n`;
        if (!png) {
          page += "No picture yet.\n\n";
          continue;
        }
        const picture = `<img src="${BASE}/screens/${id}/${png}" alt="${attr(`${name}, ${shown}`)}" />`;
        page +=
          `<tangram-live tangram="${attr(name)}"${variant === undefined ? "" : ` variant="${attr(variant)}"`}` +
          `${held ? ` held="${attr(held)}"` : ""}${frozen ? ` frozen="${attr(frozen)}"` : ""} tangrams="${BASE}/live/tangrams.json">${picture}</tangram-live>\n\n`;
        // In a <div>, so that Markdown takes it as a block of HTML and not as a paragraph.
        page = page.replace(/(<tangram-live[^\n]*<\/tangram-live>)\n\n$/, "<div>$1</div>\n\n");
      }
    }
    if (params.length) {
      page += "## Parameters\n\n| Name | Takes | About | Default |\n|---|---|---|---|\n";
      for (const [key, param] of params) {
        page += `| \`${key}\` | ${cell(param?.type)}${param?.required ? ", required" : ""} | ${cell(
          param?.description,
        )} | ${
          param?.default === undefined
            ? ""
            : `\`${cell(stringify(param.default, { collectionStyle: "flow", lineWidth: 0 }).trim())}\``
        } |\n`;
      }
      page += "\n";
    }
    const slots = Object.entries(tangram.slots ?? {});
    if (slots.length) {
      page += "## Slots\n\n| Name | Takes | About |\n|---|---|---|\n";
      for (const [name, slot] of slots)
        page += `| \`${name}\` | ${list([slot?.accepts].flat().map((type) => `\`${type}\``))}${
          slot?.max ? `, at most ${slot.max}` : ""
        } | ${cell(slot?.description)} |\n`;
      page += "\n";
    }
    if (VARIATIONS[name]) {
      page += "## Variations\n\n";
      for (const { title: called, about, states, yaml } of VARIATIONS[name])
        page += `### ${called}\n\n${about}\n\n${liveExample(parse(yaml), states)}\n\n\`\`\`yaml\n${yaml}\n\`\`\`\n\n`;
    }
    // The definition, then its variants apart: they are often longer than the tangram itself.
    const at = text.search(/^variants:/m);
    const own = text
      .slice(0, at < 0 ? undefined : at)
      .replace(/^(?:# .*\n)+/, "")
      .trim();
    page += `## The tangram\n\n\`\`\`yaml\n${own}\n\`\`\`\n\n`;
    if (at >= 0)
      page += `<details>\n<summary>Its variants, with their made-up states</summary>\n\n\`\`\`yaml\n${text.slice(at).trim()}\n\`\`\`\n\n</details>\n\n`;
    page += `The whole file: [\`${where}\`](${REPO}/${where})\n`;
    await writeFile(join(out, `${name}.md`), page);
    listed.push({
      id: name,
      title,
      standard,
      variant: pictures[0]?.variant,
      held: pictures[0]?.held,
    });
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
    "Most ship with Tangram Studio: use them by name, with nothing to copy, and " +
    `[change them](${BASE}/studio/#changing-a-standard-tangram) as you like. The ones ` +
    "marked **to copy** are worked examples: copy one into `config/tangram/`, or paste it into the " +
    `Studio's **Import**. What the examples use from others is in [Credits](${BASE}/credits/).\n\n`;
  for (const [heading, titles] of Object.entries(GROUPS)) {
    index += `## ${heading}\n\n<div class="examples">\n`;
    for (const id of Object.keys(titles)) {
      const one = listed.find((each) => each.id === id);
      if (!one) throw new Error(`${id} is in site/examples.mjs but is no tangram`);
      index +=
        `<section>\n<h3><a href="${BASE}/examples/${id}/">${one.title}</a></h3>\n` +
        `<p><code>${id}</code>${one.standard ? "" : " · to copy"}</p>\n` +
        `<tangram-live tangram="${id}"${one.variant === undefined ? "" : ` variant="${attr(one.variant)}"`}` +
        `${one.held ? ` held="${attr(one.held)}"` : ""} bare tangrams="${BASE}/live/tangrams.json"></tangram-live>\n</section>\n`;
    }
    index += "</div>\n\n";
  }
  await writeFile(join(out, "index.md"), index);
  await mkdir(join(SITE, "public/live"), { recursive: true });
  await writeFile(join(SITE, "public/live/tangrams.json"), JSON.stringify(registry));
  return listed.length;
}

const counts = { components: await components(), examples: await examples() };
await theming();
console.log(`gathered ${counts.components} component pages, theming, ${counts.examples} examples`);
