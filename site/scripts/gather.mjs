// Builds the site's generated pages from the repository, so `docs/components.md`,
// `docs/theming.md`, the dev tangrams and their screenshots stay the one source:
// - components.md becomes Components: one page per `##` section, its links pointed at the pages;
// - theming.md becomes Theming;
// - every tangram in `dev/config/tangram/` becomes an Examples page, with its variants' pictures
//   from `dev/screens/` and its YAML. Each picture is held by a live example
//   (`<tangram-live>`, from src/live/live.ts, built into `public/live/` by `npm run build:live`
//   in the repository), which draws the variant instead when it can do without Home Assistant;
//   the tangrams it draws from are written to `public/live/tangrams.json`.
// What it writes is git-ignored: `src/content/docs/{components,theming.md,examples}`,
// `public/screens/` and `public/live/tangrams.json`.
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, stringify } from "yaml";

const SITE = dirname(dirname(fileURLToPath(import.meta.url)));
const ROOT = dirname(SITE);
const DOCS = join(SITE, "src/content/docs");
export const BASE = "/ha-tangram-studio";
const REPO = "https://github.com/tangram-studio/ha-tangram-studio/blob/main";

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
  "What every component takes": { page: "components/common", title: "Common options", order: 1 },
  Tangrams: { page: "components/tangrams", title: "Tangrams", order: 2 },
  "Behaviour common to all": { page: "components/behaviour", title: "Behaviour", order: 90 },
};

async function components() {
  const text = await readFile(join(ROOT, "docs/components.md"), "utf8");
  const [intro, ...parts] = sections(text.replace(/^# .*\n/, ""), 2);
  const pages = parts.map((part, index) => {
    const known = PAGES[part.title];
    return {
      ...part,
      heading: part.title,
      page: known?.page ?? `components/${slug(part.title)}`,
      title: known?.title ?? part.title,
      order: known?.order ?? 10 + index,
    };
  });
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
      // Headings one level up: a page's sections are its `##`.
      .replace(/^###/gm, "##")
      .replace(/^####/gm, "###");
  await rm(join(DOCS, "components"), { recursive: true, force: true });
  for (const page of pages) {
    const file = join(DOCS, page.page === "components" ? "components/index.md" : `${page.page}.md`);
    await mkdir(dirname(file), { recursive: true });
    const lead = page.page === "components" ? `${links(intro.body)}\n\n` : "";
    await writeFile(
      file,
      front({ title: page.title, sidebar: { order: page.order } }) +
        lead +
        links(page.body) +
        `\n\n---\n\nFrom [\`docs/components.md\`](${REPO}/docs/components.md).\n`,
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
    front({ title: "Theming" }) +
      body.trim() +
      `\n\n---\n\nFrom [\`docs/theming.md\`](${REPO}/docs/theming.md).\n`,
  );
}

// --- the dev tangrams -----------------------------------------------------------------------------

async function tangramFiles() {
  const dir = join(ROOT, "dev/config/tangram");
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (entry.isFile() && entry.name.endsWith(".yaml"))
      found.push(join(entry.parentPath, entry.name));
  }
  return found.sort();
}

const cell = (value) =>
  String(value ?? "")
    .replaceAll("|", "\\|")
    .replaceAll("\n", " ");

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
    const tangram = parse(text);
    const id = tangram?.tangram;
    if (typeof id !== "string") continue;
    registry[id] = { file: file.slice(ROOT.length + 1), origin: "file", definition: tangram };
    const params = Object.entries(tangram.params ?? {});
    const variants = Object.entries(tangram.variants ?? {});
    const dir = join(ROOT, "dev/screens", id);
    const pictures = [];
    for (const [name, variant] of variants) {
      const png = `${name.replace(/[^\p{L}\p{N}_-]+/gu, "_")}.png`;
      try {
        await mkdir(join(shots, id), { recursive: true });
        await copyFile(join(dir, png), join(shots, id, png));
        pictures.push({ name, png, about: variant?.description, variant: name });
      } catch {
        // A variant without a picture is listed without one.
        pictures.push({ name, about: variant?.description });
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
    let page = front({ title: id, description: tangram.description ?? `The ${id} tangram.` });
    page += `${tangram.description ?? ""}\n\nLevel: ${tangram.level ?? "card"}.\n\n`;
    if (pictures.length) {
      page += `<script type="module" src="${BASE}/live/live.js"></script>\n\n`;
      page += "## Variants\n\n";
      page +=
        "Each variant is drawn live where it can be without Home Assistant: press it to try it. " +
        "Its entities are made up, so nothing reaches a house. A variant that needs Home Assistant " +
        "itself shows its picture from the screenshot check.\n\n";
      for (const { name, png, about, variant } of pictures) {
        page += `### ${name}\n\n${about ? `${about}\n\n` : ""}`;
        if (!png) {
          page += "No picture yet.\n\n";
          continue;
        }
        const picture = `<img src="${BASE}/screens/${id}/${png}" alt="${attr(`${id}, ${name}`)}" />`;
        page +=
          `<tangram-live tangram="${attr(id)}"${variant === undefined ? "" : ` variant="${attr(variant)}"`}` +
          ` tangrams="${BASE}/live/tangrams.json">${picture}</tangram-live>\n\n`;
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
      picture: pictures.find((p) => p.png),
    });
  }
  let index = front({ title: "Examples", sidebar: { order: 0, label: "All examples" } });
  index +=
    "The tangrams the development instance uses, each variant drawn live with the library's own " +
    "code: press one to try it. Its entities are made up, so nothing reaches a house. A variant " +
    "that needs Home Assistant itself (a template, one of Home Assistant's cards or card " +
    "features) shows its picture from the screenshot check instead. They are worked examples, not " +
    "part of the library: which ready-made tangrams will ship is still to be decided. What the " +
    `live examples use from others is listed in [Credits](${BASE}/credits/).\n\n`;
  index += "| Tangram | Level | What it is |\n|---|---|---|\n";
  for (const { id, level, description } of listed) {
    index += `| [${id}](${BASE}/examples/${id}/) | ${level} | ${cell(description)} |\n`;
  }
  await writeFile(join(out, "index.md"), index);
  await mkdir(join(SITE, "public/live"), { recursive: true });
  await writeFile(join(SITE, "public/live/tangrams.json"), JSON.stringify(registry));
  return listed.length;
}

const counts = { components: await components(), examples: await examples() };
await theming();
console.log(`gathered ${counts.components} component pages, theming, ${counts.examples} examples`);
