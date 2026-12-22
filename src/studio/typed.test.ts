import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// A field stored on `change` holds text the page does not have yet. `live` would put the stored
// value over it whenever the page is drawn again, which is at every change of a state.
const files = ["studio", "editor", "components"].flatMap((folder) =>
  readdirSync(join(__dirname, "..", folder))
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
    .map((name) => `${folder}/${name}`),
);

it.each(files)("%s keeps what is being typed when the page is drawn again", (file) => {
  const source = readFileSync(join(__dirname, "..", file), "utf8");
  const fields = source.match(
    /<(ha-input|ha-textarea|input|textarea)\b[^]*?(<\/ha-input>|\/>|<\/)/g,
  );
  const wiped = (fields ?? []).filter(
    (field) => /=\$\{live\(/.test(field) && /@change=/.test(field),
  );
  expect(wiped).toEqual([]);
});
