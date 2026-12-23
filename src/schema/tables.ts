import { isNode, type Node } from "./check";
import { BLOCK_HELP, COMMON_HELP, COMPONENT_HELP, helpFor, type Help } from "./help";
import { BLOCK_NAMES, named } from "./publish";

// The documentation's tables of options, in Markdown: what each option does and is when left out
// (help.ts), and what it takes (the schema). dev/schema.mjs writes them for the site, which puts
// each in place of its mark in docs/: `<!-- options: button -->`.

const REFS: Record<string, string> = {
  action: "an [action](common.md#actions)",
  condition: "a [condition](common.md#conditions)",
  text_line: "a [text line](common.md#text-lines)",
  slider_options: "a [block](common.md#slider-options)",
  menu_options: "a [block](common.md#menu-options)",
  stepper_options: "a [block](common.md#stepper-options)",
  command_options: "a [block](common.md#command-options)",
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

function table(schema: Node, options: string[], help: (option: string) => Help): string {
  const properties = schema.properties as Record<string, Node>;
  const required = new Set((schema.required as string[] | undefined) ?? []);
  const rows = options.map((option) => {
    const words = help(option);
    const left = required.has(option) ? "**required**" : (words.default ?? "");
    return `| \`${option}\` | ${about(words)} | ${cell(takes(properties[option]!, option))} | ${cell(left)} |`;
  });
  return ["| Option | What it does | Takes | Left out |", "|---|---|---|---|", ...rows].join("\n");
}

/** Every table, by what its mark calls it: a component's type, a block's name, or `common`. */
export function optionTables(): Record<string, string> {
  const all = named();
  const out: Record<string, string> = {};
  for (const [type, help] of Object.entries(COMPONENT_HELP)) {
    const schema = all[type]!;
    const properties = Object.keys(schema.properties as Node);
    const shared = Object.keys(COMMON_HELP).filter((option) => properties.includes(option));
    const own = Object.keys(help);
    out[type] = [
      ...(own.length ? [table(schema, own, (option) => helpFor(type, option)!)] : []),
      `${own.length ? "And the" : "The"} [common options](common.md): ${shared.map(code).join(", ")}.`,
    ].join("\n\n");
  }
  for (const [name, block] of Object.entries(BLOCK_NAMES))
    out[`${block} block`] = table(all[name]!, Object.keys(BLOCK_HELP[block]), (option) =>
      helpFor("", option, block)!,
    );
  // A button has every common option.
  out.common = table(all.button!, Object.keys(COMMON_HELP), (option) => COMMON_HELP[option]!);
  return out;
}
