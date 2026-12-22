// Builds the site's generated pages from the repository, so `docs/components.md`,
// `docs/theming.md`, the dev tangrams and their screenshots stay the one source:
// - components.md becomes Components: one page per `##` section, its links pointed at the pages,
//   and tangrams.md, filters.md and tabs.md its Tangrams, Filters and Tabs pages;
// - theming.md becomes Theming;
// - every tangram in `dev/config/tangram/` becomes an Examples page, with its variants' pictures
//   from `dev/screens/` and its YAML. Each picture is held by a live example
//   (`<tangram-live>`, from src/live/live.ts, built into `public/live/` by `npm run build:live`
//   in the repository), which draws the variant instead when it can do without Home Assistant;
//   the tangrams it draws from are written to `public/live/tangrams.json`.
// What it writes is git-ignored: `src/content/docs/{components,theming.md,examples}`,
// `public/screens/` and `public/live/tangrams.json`.
import { access, copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, stringify } from "yaml";
import { fileOf, needsHomeAssistant } from "../../dev/frozen.mjs";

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

const front = (fields) => `---\n${stringify(fields).trim()}\n---\n\n`;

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
  Filters: { page: "components/filters", title: "Filters", order: 3, source: "filters.md" },
  Tabs: { page: "components/tabs", title: "Tabs", source: "tabs.md", after: "Group" },
  "Behaviour common to all": { page: "components/behaviour", title: "Behaviour", order: 90 },
};

async function components() {
  // common.md, tangrams.md, filters.md and tabs.md are one more `##` section each, their links to
  // components.md and common.md made local.
  const local = (text) => text.replace(/\]\((?:components|common)\.md(#[^)]+)\)/g, "]($1)");
  const more = async (file) =>
    local((await readFile(join(ROOT, "docs", file), "utf8")).replace(/^# /, "## "));
  const text = [
    local(await readFile(join(ROOT, "docs/components.md"), "utf8")),
    await more("common.md"),
    await more("tangrams.md"),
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
        /\]\((common|tangrams|filters|tabs)\.md(#[^)]*)?\)/g,
        (_, name, hash = "") => `](${BASE}/components/${name}/${hash})`,
      )
      // Headings one level up: a page's sections are its `##`.
      .replace(/^###/gm, "##")
      .replace(/^####/gm, "###");
  // An example marked `<!-- live: { entity: made-up state, ... } -->` is drawn above its YAML.
  const examples = (body) =>
    body.replace(/<!-- live: ([\s\S]*?) -->\n+```yaml\n([\s\S]*?)\n```/g, (_, made, yaml) => {
      const config = parse(yaml);
      config.type = String(config.type).replace(/^custom:tangram-/, "");
      const live =
        `<div><tangram-live component="${attr(JSON.stringify(config))}"` +
        ` states="${attr(JSON.stringify(parse(made)))}" tangrams="${BASE}/live/tangrams.json">` +
        "</tangram-live></div>";
      return `${live}\n\n\`\`\`yaml\n${yaml}\n\`\`\``;
    });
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

async function theming() {
  const text = await readFile(join(ROOT, "docs/theming.md"), "utf8");
  const body = text
    .replace(/^# Theming\n/, "")
    .replace(/\]\(components\.md#([^)]+)\)/g, (_, id) => `](${BASE}/components/${id}/)`)
    .replace(/\]\(components\.md\)/g, `](${BASE}/components/)`);
  await writeFile(
    join(DOCS, "theming.md"),
    front({ title: "Theming", editUrl: `${EDIT}/docs/theming.md` }) + body.trim() + "\n",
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
    registry[id] = { file: file.slice(ROOT.length + 1), origin: "file", definition: tangram };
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
    const where = file.slice(ROOT.length + 1);
    let page = front({
      title: id,
      description: tangram.description ?? `The ${id} tangram.`,
      editUrl: `${EDIT}/${file.slice(ROOT.length + 1)}`,
    });
    const level = tangram.level ?? "card";
    const use = file.startsWith(SHIPPED)
      ? `It ships with Tangram Studio: use it by its name, \`tangram: ${id}\`, with nothing to copy. It is read-only and updated with the integration; to change it, duplicate it in the Studio.`
      : "To use it, copy its YAML below into a file in `config/tangram/`, or paste it into the Studio's **Import**, and adapt its parameters to your entities.";
    page += `${tangram.description ?? ""}\n\nA ${level}-level tangram ([levels](${BASE}/getting-started/#words-used-here)). Press an example below to try it; the line under it says how.\n\n${use}\n\n`;
    if (pictures.length) {
      page += `<script type="module" src="${BASE}/live/live.js"></script>\n\n`;
      page += "## Variants\n\n";

      for (const { name, png, about, variant, also = [], held, frozen } of pictures) {
        page += `### ${name}\n\n${about ? `${about}\n\n` : ""}`;
        if (also.length)
          page += `Press it to see ${list(also.map((one) => `“${one}”`))} as well.\n\n`;
        if (!png) {
          page += "No picture yet.\n\n";
          continue;
        }
        const picture = `<img src="${BASE}/screens/${id}/${png}" alt="${attr(`${id}, ${name}`)}" />`;
        page +=
          `<tangram-live tangram="${attr(id)}"${variant === undefined ? "" : ` variant="${attr(variant)}"`}` +
          `${held ? ` held="${attr(held)}"` : ""}${frozen ? ` frozen="${attr(frozen)}"` : ""} tangrams="${BASE}/live/tangrams.json">${picture}</tangram-live>\n\n`;
        // In a <div>, so that Markdown takes it as a block of HTML and not as a paragraph.
        page = page.replace(/(<tangram-live[^\n]*<\/tangram-live>)\n\n$/, "<div>$1</div>\n\n");
      }
    }
    if (params.length) {
      page +=
        "## Parameters\n\n| Name | Type | Required | Default | About |\n|---|---|---|---|---|\n";
      for (const [name, param] of params) {
        page += `| \`${name}\` | ${cell(param?.type)} | ${param?.required ? "yes" : ""} | ${
          param?.default === undefined ? "" : `\`${cell(JSON.stringify(param.default))}\``
        } | ${cell(param?.description)} |\n`;
      }
      page += "\n";
    }
    page += `## YAML\n\n[\`${where}\`](${REPO}/${where})\n\n\`\`\`yaml\n${text.trim()}\n\`\`\`\n`;
    await writeFile(join(out, `${id}.md`), page);
    listed.push({
      id,
      description: tangram.description,
      level: tangram.level ?? "card",
      standard: file.startsWith(SHIPPED),
      picture: pictures.find((p) => p.png),
    });
  }
  let index = front({
    title: "Examples",
    sidebar: { order: 0, label: "All examples" },
    editUrl: false,
  });
  index +=
    "Tangrams drawn with the library's own code. Press one to " +
    "try it: its entities are made up, so nothing reaches a house, and the line under it says what " +
    "each press does. The few that need Home Assistant itself (a template, or one of its cards) are " +
    "shown as it drew them, without presses.\n\n" +
    "- **Standard cards** (`std_…`): one for each common kind of device, each in its usual states. " +
    "They ship with Tangram Studio, so a dashboard uses them by name (`tangram: std_light`) with " +
    "nothing to copy.\n" +
    "- **Worked examples**: the components tried on cases a real dashboard needs, such as a switch " +
    "that a child lock guards, a socket with several outlets, or a room. They are not installed: " +
    "copy one into `config/tangram/`, or paste it into the Studio's **Import**.\n\n" +
    `What the examples use from others is listed in [Credits](${BASE}/credits/).\n\n`;
  for (const [heading, standard] of [
    ["Standard cards", true],
    ["Worked examples", false],
  ]) {
    index += `## ${heading}\n\n| Tangram | Level | What it is |\n|---|---|---|\n`;
    for (const { id, level, description } of listed.filter((one) => one.standard === standard))
      index += `| [${id}](${BASE}/examples/${id}/) | ${level} | ${cell(description)} |\n`;
    index += "\n";
  }
  await writeFile(join(out, "index.md"), index);
  await mkdir(join(SITE, "public/live"), { recursive: true });
  await writeFile(join(SITE, "public/live/tangrams.json"), JSON.stringify(registry));
  return listed.length;
}

const counts = { components: await components(), examples: await examples() };
await theming();
console.log(`gathered ${counts.components} component pages, theming, ${counts.examples} examples`);
