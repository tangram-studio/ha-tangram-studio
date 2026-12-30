// Checks every link inside the built site (site/dist): that the page or file is there, and that a
// `#anchor` is an id on it. Links to the site written in the README, the library and the repository's
// docs are checked too. Run by `npm run build`, after Astro; a broken link fails the build.
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = dirname(dirname(fileURLToPath(import.meta.url)));
const ROOT = dirname(SITE);
// Another folder is given to check the versions put together (versions.mjs).
const DIST = process.argv[2] ? resolve(process.argv[2]) : join(SITE, "dist");
const BASE = "/ha-tangram-studio";
const ORIGIN = "https://tangram-studio.github.io";

const files = async (dir, test) =>
  (await readdir(dir, { withFileTypes: true, recursive: true }))
    .filter((entry) => entry.isFile() && test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));

const decode = (text) =>
  text
    .replaceAll("&amp;", "&")
    .replaceAll("&#38;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");

/** The ids on each page, by the file it is in. */
const ids = new Map();
const pages = await files(DIST, (name) => name.endsWith(".html"));
const html = new Map();
for (const page of pages) {
  const text = await readFile(page, "utf8");
  html.set(page, text);
  ids.set(page, new Set([...text.matchAll(/\sid="([^"]*)"/g)].map(([, id]) => decode(id))));
}

const broken = [];
let count = 0;
/** One link, from `at`, resolved against the address of the page it is on. */
function check(at, href, address) {
  const url = new URL(href, ORIGIN + address);
  if (url.origin !== ORIGIN || !`${url.pathname}/`.startsWith(`${BASE}/`)) return;
  count++;
  const path = decodeURIComponent(url.pathname.slice(BASE.length));
  const target = [join(DIST, path), join(DIST, path, "index.html")].find(
    (file) => ids.has(file) || (!path.endsWith("/") && /\.\w+$/.test(path) && existsSync(file)),
  );
  if (!target) return void broken.push(`${at}: ${href}: there is no such page`);
  const hash = decodeURIComponent(url.hash.slice(1));
  if (hash && ids.has(target) && !ids.get(target).has(hash))
    broken.push(`${at}: ${href}: the page has no #${hash}`);
}

for (const [page, text] of html) {
  const at = relative(DIST, page);
  const address = `${BASE}/${at.replace(/index\.html$/, "")}`;
  for (const [tag, href] of text.matchAll(/<(?:a|img|link|script)\s[^>]*?(?:href|src)="([^"]*)"/g))
    // The "not found" page names an address of its own that is not served.
    if (!tag.includes('rel="canonical"')) check(at, decode(href), address);
}

// From outside the site: whole addresses, and the pages the Studio opens (docsLink in src/studio/ui.ts).
const outside = [
  join(ROOT, "README.md"),
  join(ROOT, "CONTRIBUTING.md"),
  ...(await files(join(ROOT, "docs"), (name) => name.endsWith(".md"))),
  ...(await files(join(ROOT, "src"), (name) => /(?<!\.test)\.ts$/.test(name))),
];
for (const file of outside) {
  const text = await readFile(file, "utf8");
  const at = relative(ROOT, file);
  for (const [address] of text.matchAll(
    /https:\/\/tangram-studio\.github\.io\/ha-tangram-studio[^\s)"'`<>\\$]*/g,
  ))
    // An address ends before a `.` or `,` of the sentence it is in.
    check(at, address.replace(/[.,]$/, ""), `${BASE}/`);
  for (const [, page] of text.matchAll(/docsLink\(\s*"([^"]+)"/g))
    check(at, `${BASE}/${page}`, `${BASE}/`);
}

if (broken.length) {
  console.error(`${broken.length} broken links:\n  ${[...new Set(broken)].join("\n  ")}`);
  process.exit(1);
}
console.log(`links: ${count} checked on ${pages.length} pages, none broken`);
