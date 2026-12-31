// Before a tangram or theme of the library is made to look or work another way: keeps it as the last
// release has it, for those who use it, and writes down what changes.
//   node dev/keep.mjs std_light "The brightness is beside the name"
//   node dev/keep.mjs soft "The shadows are lighter"
// A fix needs none of this: it reaches everyone at once, made in the earlier versions too
// (src/kept.test.ts says how).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, parseDocument } from "yaml";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHIPPED = "custom_components/tangram_studio/shipped";
const CHANGED = `${SHIPPED}/before/changed.yaml`;
const [id, line] = process.argv.slice(2);

const git = (...args) => execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8" });
const stop = (why) => {
  console.error(why);
  process.exit(1);
};
if (!id || !line) stop('node dev/keep.mjs std_light "What changed, in a sentence"');

const tag = git("tag", "--list", "[0-9]*", "--sort=-v:refname").split("\n")[0];
if (!tag) stop("There is no release to keep it from: git fetch --tags");
const there = git("ls-tree", "-r", "--name-only", tag, SHIPPED).split("\n");
// One that was renamed since has its old name there.
const old = parse(readFileSync(join(ROOT, SHIPPED, "history.yaml"), "utf8"))?.tangrams ?? {};
const names = [
  id,
  ...Object.keys(old).flatMap((was) => (`std_${old[was]}` === id ? `std_${was}` : [])),
];
let kind, was;
for (const one of ["tangrams", "themes"])
  for (const name of names)
    if (!kind && there.includes(`${SHIPPED}/${one}/${name}.yaml`)) [kind, was] = [one, name];
if (!kind) stop(`${tag} has no ${id}: nobody uses it yet, so there is nothing to keep`);

const linesIn = (text, name = id) => parse(text)?.[kind]?.[name] ?? [];
const doc = parseDocument(readFileSync(join(ROOT, CHANGED), "utf8"));
const now = linesIn(String(doc));
const released = there.includes(CHANGED) ? linesIn(git("show", `${tag}:${CHANGED}`), was) : [];
if (now.length > released.length)
  stop(`It is kept as in ${tag} already. Change its last line in ${CHANGED} to say this too.`);

if (now.length < released.length)
  stop(`It was ${was} in ${tag}: move its lines in ${CHANGED} and its files to ${id} first.`);

const file = `${SHIPPED}/before/${kind}/${id}.${now.length + 1}.yaml`;
mkdirSync(dirname(join(ROOT, file)), { recursive: true });
const text = git("show", `${tag}:${SHIPPED}/${kind}/${was}.yaml`);
writeFileSync(
  join(ROOT, file),
  text.replace(new RegExp(`^(tangram|theme): ${was}$`, "m"), `$1: ${id}`),
);
doc.setIn([kind, id], [...now, line]);
writeFileSync(join(ROOT, CHANGED), String(doc));
console.log(`Kept as in ${tag}: ${file}`);
if (now.length)
  console.log(`A fix goes into its ${now.length + 1} earlier versions too, where they need it.`);
console.log("After the change: npx vitest run src/kept.test.ts -u");
