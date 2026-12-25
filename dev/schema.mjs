// Writes the JSON Schemas that code editors complete and check YAML with into the site's public
// folder: `schema/tangram.json` for a tangram's file, `schema/card.json` for a card on a dashboard.
// And the documentation's tables of options, for site/scripts/gather.mjs: `site/options.json`.
// Part of `npm run build:live`, which the site's build runs. Usage: node dev/schema.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const { module } = await runnerImport(join(root, "src/schema/publish.ts"));
const { module: tables } = await runnerImport(join(root, "src/schema/tables.ts"));
const { module: names } = await runnerImport(join(root, "src/editor/option-names.ts"));
const { module: words } = await runnerImport(join(root, "src/studio/words.ts"));
await writeFile(
  join(root, "site/options.json"),
  JSON.stringify(tables.optionTables(names.inStudio, words.alsoCalled)),
);
const folder = join(root, "site/public/schema");
await mkdir(folder, { recursive: true });
for (const [name, schema] of [
  ["tangram.json", module.tangramFile()],
  ["card.json", module.dashboardCard()],
]) {
  const text = JSON.stringify(schema);
  await writeFile(join(folder, name), text);
  console.log(`site/public/schema/${name} ${Math.round(text.length / 1024)} KB`);
}
