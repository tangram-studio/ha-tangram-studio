import { isNode, type Node } from "./check";
import { BLOCK_HELP, COMMON_HELP, COMPONENT_HELP, helpFor, type Help } from "./help";
import { BLOCK_NAMES, named } from "./publish";

// The documentation's tables of options, in Markdown: what each option does and is when left out
// (help.ts), and what it takes (the schema). dev/schema.mjs writes them for the site, which puts
// each in place of its mark in docs/: `<!-- options: button -->`.

/** What an option is called in the Studio and the card editors, and the tab it is in there. */
export interface Named {
  name: string;
  /** Undefined for an option of a block, which is where the block is. */
  tab?: string;
}
/** Where they have an option, from src/editor/option-names.ts; undefined for one they do not have. */
export type InStudio = (type: string, option: string, block?: BlockName) => Named | undefined;
/** What people call an option beside its name, for the site's search. */
export type AlsoCalled = (name: string) => string[];

type BlockName = (typeof BLOCK_NAMES)[keyof typeof BLOCK_NAMES];

/** The tabs in the order of the tables, the parts on the card first. */
const ORDER = ["On the card", "Options", "Style"];
const YAML_ONLY = "In YAML only";

const REFS: Record<string, string> = {
  action: "an [action](common.md#actions)",
  condition: "a [condition](common.md#conditions)",
  text_line: "a [text line](common.md#text-lines)",
  slider_options: "a [block](common.md#slider-options)",
  menu_options: "a [block](common.md#menu-options)",
  stepper_options: "a [block](common.md#stepper-options)",
  command_options: "a [block](common.md#command-options)",
  place_options: "a mapping",
  when: "a list",
  style: "a mapping",
  filter: "a [filter](filters.md#what-a-filter-asks)",
};
const ENTITY = "^[a-z0-9_]+\\.[a-z0-9_]+$";
const ICON = "^[a-z0-9-]+:[a-z0-9-]+$";
const HUGE = 1e9;

const either = (words: string[]): string =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} or ${words.at(-1)}`;
const code = (value: unknown): string => `\`${String(value)}\``;

/** A number's words, with its limits. */
function number(schema: Node, option: string): string {
  const of = (value: unknown): number | undefined =>
    typeof value === "number" && Math.abs(value) < HUGE ? value : undefined;
  const [low, high] = [of(schema.minimum), of(schema.maximum)];
  if (low !== undefined && high !== undefined)
    return `${low} to ${high}${option === "saturation" ? " %" : ""}`;
  return low ? `a number from ${low}` : "a number";
}

/** What an option takes, in a few words. */
export function takes(schema: Node, option: string): string {
  const one = Array.isArray(schema.allOf) ? (schema.allOf[0] as Node) : schema;
  if (typeof one.$ref === "string") return REFS[one.$ref.split("/").at(-1)!] ?? "a part";
  const some = one.anyOf ?? one.oneOf;
  if (Array.isArray(some))
    return either([
      ...new Set(
        (some as Node[]).flatMap((each) =>
          each.type === "boolean" && !("const" in each)
            ? ["`true`", "`false`"]
            : [takes(each, option)],
        ),
      ),
    ]);
  if ("const" in one) return code(one.const);
  if (Array.isArray(one.enum)) return either(one.enum.map(code));
  switch (one.type) {
    case "boolean":
      return "`true` or `false`";
    case "integer":
    case "number":
      return number(one, option);
    case "string":
      if (one.pattern === ENTITY) return "an entity";
      if (one.pattern === ICON) return "an icon";
      return /colou?r$|background$/.test(option) ? "a [colour](common.md#colours)" : "text";
    case "array": {
      const items = isNode(one.items) ? one.items : {};
      const ref = typeof items.$ref === "string" ? items.$ref.split("/").at(-1) : undefined;
      return ref === "condition" ? "[conditions](common.md#conditions)" : "a list";
    }
    default:
      return "a mapping";
  }
}

const cell = (text: string): string => text.replaceAll("|", "\\|").replaceAll("\n", " ");

/** What an option does, in Markdown, with what more there is to say. */
const about = ({ text, more }: Help): string =>
  cell(more ? `${text.replace(/ Required\.$/, "")} ${more}.` : text.replace(/ Required\.$/, ""));

interface Told {
  help: Help;
  named?: Named | undefined;
}

function table(schema: Node, told: [option: string, Told][], also: AlsoCalled): string {
  const properties = schema.properties as Record<string, Node>;
  const required = new Set((schema.required as string[] | undefined) ?? []);
  const rows = told.map(([option, { help, named }]) => {
    const left = required.has(option) ? "**required**" : (help.default ?? "");
    const words = also(`${named?.name ?? ""} ${option}`);
    // Read by the site's search alone (Pagefind).
    const hidden = words.length
      ? `<span data-also="${words.join(" ")}" data-pagefind-index-attrs="data-also"></span>`
      : "";
    const name = `${named ? `${named.name}<br>` : ""}\`${option}\`${hidden}`;
    return `| ${name} | ${about(help)} | ${cell(takes(properties[option]!, option))} | ${cell(left)} |`;
  });
  return ["| Option | What it does | Takes | Left out |", "|---|---|---|---|", ...rows].join("\n");
}

/** A table for each tab the options are in, under its name; one table where that is one tab. */
function byTab(schema: Node, told: [string, Told][], also: AlsoCalled): string {
  const tabs = [...new Set(told.map(([, { named }]) => named?.tab ?? YAML_ONLY))].sort(
    (a, b) => ORDER.indexOf(a) - ORDER.indexOf(b),
  );
  if (tabs.length < 2)
    return (
      table(schema, told, also) +
      (tabs[0] === YAML_ONLY ? "" : `\n\nIn the Studio they are under **${tabs[0]}**.`)
    );
  return tabs
    .map((tab) => {
      const here = told.filter(([, { named }]) => (named?.tab ?? YAML_ONLY) === tab);
      return `### ${tab}\n\n${table(schema, here, also)}`;
    })
    .join("\n\n");
}

/** Every table, by what its mark calls it: a component's type, a block's name, or `common`. */
export function optionTables(
  inStudio: InStudio = () => undefined,
  also: AlsoCalled = () => [],
): Record<string, string> {
  const all = named();
  const out: Record<string, string> = {};
  const say = (type: string, option: string, block?: BlockName): [string, Told] => [
    option,
    { help: helpFor(type, option, block)!, named: inStudio(type, option, block) },
  ];
  for (const [type, help] of Object.entries(COMPONENT_HELP)) {
    const schema = all[type]!;
    const properties = Object.keys(schema.properties as Node);
    // An icon's `animation` is of its own, so it is in its table.
    const shared = Object.keys(COMMON_HELP).filter(
      (option) => properties.includes(option) && !(option in help),
    );
    const own = Object.keys(help).map((option) => say(type, option));
    out[type] = [
      ...(own.length ? [byTab(schema, own, also)] : []),
      `${own.length ? "And the" : "The"} [common options](common.md): ${shared.map(code).join(", ")}.`,
    ].join("\n\n");
  }
  for (const [name, block] of Object.entries(BLOCK_NAMES))
    out[`${block} block`] = table(
      all[name]!,
      Object.keys(BLOCK_HELP[block]).map((option) => say("", option, block)),
      also,
    );
  // A button has every common option.
  out.common = byTab(
    all.button!,
    Object.keys(COMMON_HELP).map((option) => [
      option,
      { help: COMMON_HELP[option]!, named: inStudio("button", option) },
    ]),
    also,
  );
  return out;
}
