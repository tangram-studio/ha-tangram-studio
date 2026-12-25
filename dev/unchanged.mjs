// What a check in dev/ last passed with, so that it is not run again on exactly the same: the code
// it draws with (as built, so a comment counts for nothing), its own script, the files it reads,
// the packages and Home Assistant's version. Kept in dev/.unchanged/, git-ignored, so CI always
// runs everything; `--all` does the same here.
//
// What is around a preview (the Studio's own page) is left out on purpose, or every change to it
// would draw every card again. The checks that go tangram by tangram always run `ALWAYS_RUN`, which
// tells when the page around does change what is drawn; then nothing is skipped.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { BASE, login } from "./login.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const KEPT = join(ROOT, "dev/.unchanged");
const SHIPPED = "custom_components/tangram_studio/shipped";
const BUILT = "custom_components/tangram_studio/frontend/tangram-studio.js";
/** One tangram with variants and one that goes by its width. */
export const ALWAYS_RUN = ["std_light", "by_width"];
/** The preview, and with it every part. */
export const PREVIEW = "src/studio/preview.ts";
/** The cards on a dashboard, without their editors, which load only when one is opened. */
export const DASHBOARD = { draws: ["src/cards/cards.ts"], without: ["src/editor/editors"] };

const all = process.argv.includes("--all") || Boolean(process.env.CI);
const digest = (parts) => {
  const hash = createHash("sha256");
  for (const part of parts) hash.update(part).update("\0");
  return hash.digest("hex");
};

/** Every file of some folders and files, each with what it holds. */
const held = (paths) =>
  paths.flatMap((path) => {
    const at = join(ROOT, path);
    const stat = statSync(at, { throwIfNoEntry: false });
    if (!stat) return [`${path}: none`, ""];
    const files = stat.isFile()
      ? [at]
      : readdirSync(at, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile() && !/\.(new|diff)\.png$/.test(entry.name))
          .map((entry) => join(entry.parentPath, entry.name))
          .sort();
    return files.flatMap((file) => [relative(ROOT, file), readFileSync(file)]);
  });

/** All the code a module reaches, as one text; `without` are modules left out with what they reach. */
async function code(entry, without) {
  const out = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      minify: true,
      lib: { entry: join(ROOT, entry), formats: ["es"], fileName: "code" },
      rollupOptions: {
        external: (id, from) =>
          /^(node:|playwright-core|yaml|vite$)|unchanged\.mjs$/.test(id) ||
          (from && without.includes(relative(ROOT, resolve(dirname(from), id)))),
      },
    },
  });
  return [out].flat().flatMap(({ output }) => output.map((part) => part.code ?? part.source));
}

/** Home Assistant's version, once it has read the tangrams' files again. */
async function homeAssistant() {
  const { access_token } = await login();
  const ask = async (path, method) => {
    const answer = await fetch(BASE + path, {
      method,
      headers: { Authorization: `Bearer ${access_token}` },
    });
    if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
    return answer.json();
  };
  await ask("/api/services/tangram_studio/reload", "POST");
  return (await ask("/api/config", "GET")).version;
}

/** Whether the build is of the sources as they are: a pass of an older one says nothing of them. */
const fresh = () => {
  const built = statSync(join(ROOT, BUILT), { throwIfNoEntry: false })?.mtimeMs ?? 0;
  return readdirSync(join(ROOT, "src"), { recursive: true })
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
    .every((name) => statSync(join(ROOT, "src", name)).mtimeMs <= built);
};

/**
 * What the check `name` last passed with. `draws` is the modules it draws with, `without` some they
 * reach that it never uses, `data` the files and folders it reads, `script` what it does, if that
 * is not the whole of the script run.
 */
export async function lastPassed(name, { draws, without = [], data = [], script }) {
  if (!fresh()) throw new Error("The build is older than the sources, or missing: npm run build");
  const reached = await Promise.all(draws.map((entry) => code(entry, without)));
  const common = digest([
    await homeAssistant(),
    ...(script ?? (await code(relative(ROOT, process.argv[1]), []))),
    ...reached.flat(),
    ...held(["package-lock.json", "dev/config/configuration.yaml", ...data]),
  ]);
  const file = join(KEPT, `${name}.json`);
  let kept = {};
  try {
    kept = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    // The first time, there is nothing.
  }
  const found = {};
  /** As it was when first asked: a file changed while the check runs is not what passed. */
  const now = (part, own) => (found[part] ??= digest([common, ...held(own)]));
  return {
    /** Whether `part` passed with all that, and with the files and folders of its own, as now. */
    same: (part, own = []) => now(part, own) === kept[part] && !all,
    /** Notes that `part`, asked about before, passed. */
    passed(part) {
      kept[part] = found[part];
      mkdirSync(KEPT, { recursive: true });
      writeFileSync(file, `${JSON.stringify(kept, null, 2)}\n`);
    },
  };
}

/** Ends the check here where it passed with exactly what there is now; else gives what notes it. */
export async function once(name, what) {
  const last = await lastPassed(name, { data: [SHIPPED], ...what });
  if (last.same("all")) {
    console.log(`ok   ${name}: nothing it draws with has changed since it passed (--all runs it)`);
    process.exit(0);
  }
  return () => last.passed("all");
}

/** Each tangram's file, and those of all it names, however far down; `light` is `std_light`'s. */
export function filesOf() {
  const texts = {};
  for (const [name, text] of pairs(held([`${SHIPPED}/tangrams`, "dev/config/tangram"])))
    if (name.endsWith(".yaml"))
      texts[name.slice(name.lastIndexOf("/") + 1, -5)] = [name, text.toString()];
  const names = Object.keys(texts);
  const uses = Object.fromEntries(
    names.map((name) => {
      const text = texts[name][1];
      const words = new Set(text.match(/[\w-]+/g));
      for (const [, plain] of text.matchAll(/(?:tangram|extends):\s*["']?([\w-]+)/g))
        words.add(`std_${plain}`);
      return [name, names.filter((other) => words.has(other))];
    }),
  );
  return (name) => {
    const seen = new Set();
    const visit = (one) => {
      if (seen.has(one)) return;
      seen.add(one);
      uses[one].forEach(visit);
    };
    visit(texts[name] ? name : `std_${name}`);
    return [...seen].sort().map((one) => texts[one][0]);
  };
}
const pairs = (list) =>
  Array.from({ length: list.length / 2 }, (_, at) => [list[at * 2], list[at * 2 + 1]]);
