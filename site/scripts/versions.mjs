// Puts the documentation of several versions together: the latest at the site's address, each one
// before it in a folder of its own (`0.7/`), and a menu on every page to go between them. Each is a
// site as `npm run build` made it, for the address without a folder; docs.yaml keeps the one of each
// release as `docs.zip` on it.
//
//   node scripts/versions.mjs keep 0.6.0 0.7.0 0.7.1 ...      which of these releases have a place
//   node scripts/versions.mjs OUT 0.6.0=DIR 0.7.1=DIR ...     put together, OUT made anew
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "/ha-tangram-studio";
/** The first one kept, until 1.0. */
const FIRST = [0, 6];

const numbers = (version) => version.split(".").map(Number);
const compare = (a, b) => {
  const [x, y] = [numbers(a), numbers(b)];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

/**
 * What a version's documentation is kept as: one for each that may break something, so `0.7` for
 * 0.7.2, and from 1.0 on `1` for 1.4.0. As `docsFolder` in src/version.ts.
 */
export const folderOf = (version) => {
  const [major, minor] = numbers(version);
  return major ? String(major) : `0.${minor}`;
};

/** The last release of each folder, newest first. With 1.0 out, nothing from before it. */
export function kept(releases) {
  const all = releases.filter((one) => /^\d+\.\d+\.\d+$/.test(one)).sort(compare);
  const stable = all.some((one) => numbers(one)[0] > 0);
  const last = new Map();
  for (const one of all) {
    const [major, minor] = numbers(one);
    if (stable ? major > 0 : minor >= FIRST[1]) last.set(folderOf(one), one);
  }
  return [...last.values()].reverse();
}

/** The site's own address in a text, moved into a folder: not that of the repository on GitHub. */
export const moved = (text, folder) =>
  text.replaceAll(/(?<!\/tangram-studio)\/ha-tangram-studio(?![\w-])/g, `${BASE}/${folder}`);

const HEAD = `<link rel="stylesheet" href="${BASE}/versions.css"><script defer src="${BASE}/versions.js"></script>`;

/** The menu beside the site's name. `links` are the versions, newest first. */
const menu = (now, links) =>
  `<details class="versions"><summary aria-label="Version ${now} of the documentation">${now}</summary>` +
  `<ul>${links
    .map(
      ({ folder, href, latest }) =>
        `<li><a href="${href}"${folder === now ? ' aria-current="true"' : ""}>${folder}${latest ? " <span>latest</span>" : ""}</a></li>`,
    )
    .join("")}</ul></details>`;

/** A page with its menu and, for a version that is not the latest, what says so. */
export function withVersions(html, { folder, links }) {
  const latest = links[0];
  const old = folder !== latest.folder;
  let out = html.replace("</head>", () => `${HEAD}</head>`);
  out = out.replace(
    /(<a [^>]*class="site-title[^>]*>[\s\S]*?<\/a>)/,
    (all) => all + menu(folder, links),
  );
  if (!old) return out;
  return out
    .replace("</head>", '<meta name="robots" content="noindex"></head>')
    .replace(/<link rel="sitemap"[^>]*>/, "")
    .replace(
      /<a [^>]*href="https:\/\/github\.com\/[^"]*\/edit\/main\/[^"]*"[^>]*>[\s\S]*?<\/a>/,
      "",
    )
    .replace(
      /<main[^>]*>/,
      (all) =>
        `${all}<p class="old-version">This is for version ${folder}. <a href="${latest.href}">See it for ${latest.folder}, the latest</a></p>`,
    );
}

/** At the address that a version will have once there is a newer one: to the page as it is now. */
const onward = (to) =>
  `<!doctype html><meta charset="utf-8"><title>Tangram Studio</title><meta name="robots" content="noindex">` +
  `<link rel="canonical" href="https://tangram-studio.github.io${to}"><meta http-equiv="refresh" content="1; url=${to}">` +
  `<script>location.replace(${JSON.stringify(to)} + location.hash)</script><a href="${to}">Go on</a>`;

/** On the "not found" page: a version that is not kept any more, or a page it did not have. */
const LOST = `<script>{const to=location.pathname.replace(/^(\\${BASE})\\/\\d+(\\.\\d+)?(?=\\/|$)/,"$1");if(to!==location.pathname)location.replace(to+location.hash)}</script>`;

const filesIn = async (dir) =>
  (await readdir(dir, { withFileTypes: true, recursive: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)));

async function together(out, sites) {
  const order = kept([...sites.keys()]);
  if (!order.length) throw new Error("no version to put together");
  const all = await Promise.all(
    order.map(async (version) => {
      const from = sites.get(version);
      const files = await filesIn(from);
      if (!files.includes("index.html")) throw new Error(`${version}: ${from} is not a built site`);
      return { version, folder: folderOf(version), from, files, has: new Set(files) };
    }),
  );
  const [latest] = all;
  await rm(out, { recursive: true, force: true });
  for (const one of all) {
    const old = one !== latest;
    const into = old ? join(out, one.folder) : out;
    const at = (site, page) =>
      `${BASE}/${site === latest ? "" : `${site.folder}/`}${site.has.has(page) ? page.replace(/index\.html$/, "") : ""}`;
    await cp(one.from, into, { recursive: true });
    for (const file of one.files) {
      const path = join(into, file);
      if (old && (/^sitemap.*\.xml$/.test(file) || file === "404.html")) {
        await rm(path);
        continue;
      }
      if (!/\.(html|js|css|json|xml|txt)$/.test(file)) continue;
      let text = await readFile(path, "utf8");
      if (old) text = moved(text, one.folder);
      if (file.endsWith(".html")) {
        // "Not found" is no page of the others.
        const links = all.map((site) => ({
          folder: site.folder,
          latest: site === latest,
          href: file === "404.html" ? at(site, "index.html") : at(site, file),
        }));
        text = withVersions(text, { folder: one.folder, links });
        if (file === "404.html") text = text.replace("</head>", () => `${LOST}</head>`);
      }
      await writeFile(path, text);
    }
  }
  for (const page of latest.files.filter((file) => /(^|\/)index\.html$/.test(file))) {
    const path = join(out, latest.folder, page);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, onward(`${BASE}/${page.replace(/index\.html$/, "")}`));
  }
  const here = dirname(fileURLToPath(import.meta.url));
  for (const file of ["versions.css", "versions.js"])
    await cp(join(here, "versions", file), join(out, file));
  console.log(`versions: ${all.map(({ version, folder }) => `${folder} (${version})`).join(", ")}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [what, ...rest] = process.argv.slice(2);
  if (what === "keep") console.log(kept(rest).join("\n"));
  else {
    const sites = new Map(rest.map((one) => one.split("=")));
    for (const [version, dir] of sites)
      if (!dir || !existsSync(dir)) throw new Error(`${version}: no folder ${dir}`);
    await together(resolve(what), sites);
  }
}
