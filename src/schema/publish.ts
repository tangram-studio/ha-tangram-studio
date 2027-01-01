import { z } from "zod";
import {
  canvasPartSchema,
  COMPONENT_SCHEMA,
  actionSchema,
  commandsOptionsSchema,
  entityFilterSchema,
  liveSourceSchema,
  placeSchema,
  menuOptionsSchema,
  sliderOptionsSchema,
  stepperOptionsSchema,
  styleSchema,
  textLineSchema,
  whenSchema,
  type ComponentType,
} from "./components";
import { conditionSchema } from "./conditions";
import { isStatic, isNode, type Node } from "./check";
import { helpFor } from "./help";
import { definitionSchema, instanceSchema, paramSchema } from "./tangram";

// The JSON Schemas published with the documentation (dev/schema.mjs), for code editors to complete
// and check YAML with: one for a tangram's file, one for a card on a dashboard. Made from the schema
// that validates, with what each option does (help.ts). They are a little more lenient: what depends
// on another option or on the entity's kind is left to the validation in Home Assistant.

const SITE = "https://tangram-studio.github.io/ha-tangram-studio";

/** The cards of the library, and the component each is. */
export const CARDS: Record<string, ComponentType> = {
  "custom:tangram-button": "button",
  "custom:tangram-list": "list",
  "custom:tangram-badges": "badges",
  "custom:tangram-badge": "badge",
  "custom:tangram-group": "group",
  "custom:tangram-tabs": "tabs",
  "custom:tangram-picture": "picture",
  "custom:tangram-stack": "stack",
  "custom:tangram-canvas": "canvas",
  "custom:tangram-heading": "heading",
  "custom:tangram-popup": "popup",
  "custom:tangram-nav-bar": "nav_bar",
};

const ref = (name: string): Node => ({ $ref: `#/definitions/${name}` });
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Every schema with a name of its own, which the others refer to. */
export function named(): Record<string, Node> {
  const names = z.registry<{ id: string }>();
  for (const [type, schema] of Object.entries(COMPONENT_SCHEMA)) names.add(schema, { id: type });
  names.add(actionSchema, { id: "action" });
  names.add(textLineSchema, { id: "text_line" });
  names.add(conditionSchema, { id: "condition" });
  names.add(whenSchema, { id: "when" });
  names.add(entityFilterSchema, { id: "filter" });
  names.add(liveSourceSchema, { id: "live_source" });
  names.add(styleSchema, { id: "style" });
  names.add(sliderOptionsSchema, { id: "slider_options" });
  names.add(menuOptionsSchema, { id: "menu_options" });
  names.add(stepperOptionsSchema, { id: "stepper_options" });
  names.add(commandsOptionsSchema, { id: "command_options" });
  names.add(canvasPartSchema, { id: "canvas_part" });
  names.add(placeSchema, { id: "place_options" });
  names.add(paramSchema, { id: "parameter" });
  names.add(definitionSchema, { id: "definition" });
  names.add(instanceSchema, { id: "instance" });
  const all = z.object(
    Object.fromEntries([
      ...Object.entries(COMPONENT_SCHEMA),
      ["live_source", liveSourceSchema],
      ["definition", definitionSchema],
      ["instance", instanceSchema],
    ] as [string, z.ZodType][]),
  );
  const made = z.toJSONSchema(all, { io: "input", target: "draft-7", metadata: names });
  return (made as unknown as { definitions: Record<string, Node> }).definitions;
}

/** The component an object schema is of, by its `type`. */
function componentOf(schema: Node): ComponentType | undefined {
  const type = isNode(schema.properties) ? schema.properties.type : undefined;
  const name = isNode(type) ? type.const : undefined;
  return typeof name === "string" && Object.hasOwn(COMPONENT_SCHEMA, name)
    ? (name as ComponentType)
    : undefined;
}

/** A schema with what the option does; beside a `$ref`, draft 7 reads nothing. */
const described = (schema: Node, text: string | undefined): Node =>
  text === undefined
    ? schema
    : "$ref" in schema
      ? { allOf: [schema], description: text }
      : { ...schema, description: text };

/** What an option does, with its default, as an editor's hover shows it. */
function words(type: string, option: string, block?: string): string | undefined {
  const help = helpFor(type, option, block);
  if (!help) return undefined;
  return `${help.text}${help.default ? ` Left out: ${help.default}.` : ""}`.replaceAll("`", "");
}

/** The blocks of options, by their schemas' names. */
export const BLOCK_NAMES = {
  slider_options: "slider",
  menu_options: "menu",
  stepper_options: "stepper",
  command_options: "commands",
  place_options: "place",
} as const;

/** Whether a schema is one component, or a choice of them. */
const isPart = (schema: Node, all: Record<string, Node>): boolean => {
  if (componentOf(schema)) return true;
  if (typeof schema.$ref === "string") return isPart(all[schema.$ref.split("/").at(-1)!]!, all);
  const some = schema.oneOf ?? schema.anyOf ?? schema.allOf;
  return Array.isArray(some) && some.some((one) => isNode(one) && isPart(one, all));
};

interface Mode {
  /** In a tangram's file, any value may be a parameter, a slot, or made by `$each`, `$find` or `$if`. */
  tangram: boolean;
  /** Every schema with a name, as it was. */
  all: Record<string, Node>;
}

/** One value's schema with what may stand in its place. */
function value(schema: Node, mode: Mode, templated: boolean): Node {
  const inner = walk(schema, mode);
  const { description, ...rest } = inner;
  const others = [
    ...(isPart(schema, mode.all) ? [ref("tangram_part")] : []),
    ...(templated ? [ref("computed")] : []),
    ...(mode.tangram ? [ref("filled")] : []),
    // A text with a parameter in it, where the schema would hold it to a pattern or a choice.
    ...(mode.tangram && isPicky(schema) ? [{ type: "string", pattern: "\\$\\{" }] : []),
  ];
  if (!others.length) return inner;
  const own = Array.isArray(rest.anyOf) && Object.keys(rest).length === 1 ? rest.anyOf : [rest];
  return {
    anyOf: [...(own as Node[]), ...others],
    ...(description !== undefined && { description }),
  };
}
const isPicky = (schema: Node): boolean =>
  "pattern" in schema ||
  "enum" in schema ||
  "$ref" in schema ||
  (Array.isArray(schema.anyOf) && schema.anyOf.some((one) => isNode(one) && isPicky(one)));

const SCHEMAS = ["anyOf", "oneOf", "allOf"] as const;

/** A schema with its options described and loosened, all the way down. */
function walk(schema: Node, mode: Mode, block?: string): Node {
  const out: Node = { ...schema };
  const type = componentOf(schema);
  if (isNode(schema.properties)) {
    out.properties = Object.fromEntries(
      Object.entries(schema.properties).map(([name, option]) => {
        if (!isNode(option)) return [name, option];
        // A part inside its own kind of list need not say its type.
        if (name === "type") return [name, option];
        const templated = (type !== undefined && !isStatic(name)) || block !== undefined;
        const made = value(option, mode, templated);
        return [name, type || block ? described(made, words(type ?? "", name, block)) : made];
      }),
    );
  }
  if (isNode(schema.items)) {
    const item = value(schema.items, mode, false);
    // In a tangram, what is `filled` in says it already.
    const repeats = isPart(schema.items, mode.all) && !mode.tangram;
    out.items = repeats ? { anyOf: [item, ref("live")] } : item;
  }
  if (isNode(schema.additionalProperties) && Object.keys(schema.additionalProperties).length)
    out.additionalProperties = value(schema.additionalProperties, mode, false);
  for (const key of SCHEMAS) {
    const list = schema[key];
    if (Array.isArray(list)) out[key] = list.map((one) => (isNode(one) ? walk(one, mode) : one));
  }
  return out;
}

const some = (properties: Record<string, Node>, required: string[]): Node => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});

/** What stands in place of a value in every configuration: a template, or a value for each state. */
const COMPUTED: Node = {
  anyOf: [
    some({ template: { type: "string", description: "A Home Assistant template." } }, ["template"]),
    some(
      {
        map: { type: "object", description: "A value for each state." },
        default: { description: "For any other state." },
        entity: { type: "string", description: "Whose state picks it. Left out: the part's own." },
        attribute: { type: "string", description: "The attribute that picks it, not the state." },
      },
      ["map"],
    ),
  ],
};

const SPLIT: Node = {
  anyOf: [{ type: "integer", minimum: 1, maximum: 24 }, {}],
  description: "The part is for so many of them at a time, given as a list, such as a row of 4.",
};

const REST_FIRST: Node = {
  anyOf: [{ type: "boolean" }, {}],
  description: "With split: where they do not come out even, the smaller group is first, not last.",
};

/** What stands in place of a list's item: a part for each entity that fits a filter now, each area or each floor. */
const LIVE: Node = some(
  {
    $each: ref("live_source"),
    split: SPLIT,
    rest_first: REST_FIRST,
    as: {
      type: "string",
      description: "What is found is called this in the part, not `entity`, `area` or `floor`.",
    },
    empty: {
      anyOf: [{ type: "string" }, {}],
      description: "What stands there while there are none: a text, or a part.",
    },
    more: {
      anyOf: [{ type: "string" }, {}],
      description:
        "With max: a text after them while there are others, with their number as {count}.",
    },
    heading: {
      anyOf: [ref("part"), {}],
      description: "A part over what is found, only while something is.",
    },
    render: { anyOf: [ref("part"), {}] },
  },
  ["$each", "render"],
);

/** On a dashboard, what a repeat found, in what is made of each. */
const FOUND: Node = some(
  {
    $item: {
      enum: ["entity", "area", "floor"],
      description: "In what a repeat makes: the entity, the area or the floor it found.",
    },
  },
  ["$item"],
);

/** What stands in place of a value, or of an item of a list, in a tangram. */
function filled(): Node {
  // Anything goes in a render, a part most of all: the first is there to be completed.
  const render = { anyOf: [ref("part"), {}] };
  const as = { type: "string", description: "What the item is called in the part." };
  const where = {
    type: "object",
    minProperties: 1,
    description: "Fields of the items, each with the value it must have.",
  };
  return {
    anyOf: [
      some({ $param: { type: "string", description: "An input's value." } }, ["$param"]),
      some({ $slot: { type: "string", description: "What a slot was given." } }, ["$slot"]),
      some(
        {
          $item: { type: "string", description: "A loop's item, or a field of it: name.field." },
          default: { description: "For an item that leaves the field out." },
        },
        ["$item"],
      ),
      ref("live"),
      some({ $index: { type: "string", description: "The item's place in its loop, from 1." } }, [
        "$index",
      ]),
      some(
        {
          $each: {
            description: "A list input's name: the part is made for each of its items.",
          },
          where,
          split: SPLIT,
          rest_first: REST_FIRST,
          as,
          heading: {
            anyOf: [ref("part"), {}],
            description: "A part before the first item, only where there is one.",
          },
          render,
        },
        ["$each", "render"],
      ),
      some(
        {
          $find: {
            description: "A list input's name: the part is made for its first item that fits.",
          },
          where,
          as,
          render,
          default: { description: "Where no item fits. Left out: an error; null: nothing." },
        },
        ["$find", "where", "render"],
      ),
      some(
        {
          $if: {
            anyOf: [
              { type: "string" },
              some({ $item: { type: "string", description: "A field: name.field." } }, ["$item"]),
            ],
            description: "An input, or a field of an item: the part is there while it is given.",
          },
          is: {
            description: "What it has to be instead: one value, or a list of them.",
          },
          render,
        },
        ["$if", "render"],
      ),
    ],
  };
}

const PARTS = Object.keys(COMPONENT_SCHEMA).sort();

/** Every definition, for a tangram's file or for a dashboard. */
function definitions({ tangram }: { tangram: boolean }): Record<string, Node> {
  const all = named();
  const mode: Mode = { tangram, all };
  const { instance, parameter, ...rest } = all;
  // The file itself, made by tangramFile.
  delete rest.definition;
  const made: Record<string, Node> = Object.fromEntries(
    Object.entries(rest).map(([name, schema]) => [
      name,
      walk(schema, mode, (BLOCK_NAMES as Record<string, string | undefined>)[name]),
    ]),
  );
  const use = walk(instance!, mode) as { properties: Record<string, Node> };
  const about: Record<string, string> = {
    tangram: "The tangram's name, such as light.",
    params: "A value for each of its inputs.",
    slots: "What goes in its slots, a list for each.",
  };
  const properties = Object.fromEntries(
    Object.entries(use.properties).map(([name, one]) => [
      name,
      described(one, about[name] ?? words("button", name)),
    ]),
  );
  return {
    ...made,
    ...(tangram && { parameter: parameter!, filled: filled() }),
    live: LIVE,
    computed: tangram ? COMPUTED : { anyOf: [...(COMPUTED.anyOf as Node[]), FOUND] },
    part: { anyOf: [...PARTS.map(ref), ref("tangram_part")] },
    tangram_part: { ...use, properties: { ...properties, type: { const: "tangram" } } },
  };
}

/** Only the definitions something refers to, from what is outside them. */
function used(schema: Node, all: Record<string, Node>): Record<string, Node> {
  const seen = new Set<string>();
  const visit = (one: unknown): void => {
    if (Array.isArray(one)) return one.forEach(visit);
    if (!isNode(one)) return;
    if (typeof one.$ref === "string") {
      const name = one.$ref.split("/").at(-1)!;
      if (!seen.has(name)) {
        seen.add(name);
        visit(all[name]);
      }
    }
    Object.values(one).forEach(visit);
  };
  visit(schema);
  return Object.fromEntries(Object.entries(all).filter(([name]) => seen.has(name)));
}

// Without a title: an editor would say it on every hover.
const document = (file: string, body: Node, all: Record<string, Node>): Node => ({
  $schema: "http://json-schema.org/draft-07/schema#",
  $id: `${SITE}/schema/${file}`,
  ...body,
  definitions: used(body, all),
});

/** The schema of a tangram's file. */
export function tangramFile(): Node {
  const all = definitions({ tangram: true });
  const definition = copy(named().definition!) as { properties: Record<string, Node> };
  const say = (name: string, text: string) =>
    (definition.properties[name] = described(definition.properties[name]!, text));
  // Checked below, by whether it extends another.
  definition.properties.render = {};
  say("tangram", "Its name: lower case letters, digits and _.");
  say("extends", "The tangram it builds on; what is written here goes over it.");
  say(
    "level",
    "What it draws says this, so leave it out: a part of a card, a card, or a whole section.",
  );
  say("description", "What it is for, shown in the card picker and the Studio.");
  say("params", "What can be set where it is used, each with a type.");
  say("slots", "Places for parts given where it is used, each with what it accepts.");
  say("render", "The component it draws, with inputs and slots in it.");
  say("thumbnail", "The name of the variant that stands for it where tangrams are listed.");
  say(
    "picker",
    "Whether Home Assistant's card picker has an entry for it; left out, the integration's options say.",
  );
  say(
    "category",
    "What the Studio lists it under, in place of what it finds by itself: one of its own, or a name of yours.",
  );
  say("min_version", 'The oldest Tangram Studio that can use it, in quotes: "1.3".');
  say("variants", "Ways to show it in the Studio, each with a name.");
  // Gone once it is laid over the other, so the check of a whole tangram does not know it.
  definition.properties.variant_order = {
    type: "array",
    items: { type: "string" },
    description: "With `extends`: the names of the variants in the order to show them in.",
  };
  // `null` takes away what the tangram it extends has.
  const nullable = ["params", "slots", "variants"];
  for (const name of nullable) {
    const own = definition.properties[name]!;
    const each = own.additionalProperties as Node;
    definition.properties[name] = {
      ...own,
      additionalProperties: { anyOf: [each, { type: "null" }] },
    };
  }
  return document(
    "tangram.json",
    {
      ...definition,
      required: ["tangram"],
      // One that extends another leaves out what it does not change, a render's type among it.
      if: { required: ["extends"] },
      then: { properties: { render: { anyOf: [ref("part"), {}] } } },
      else: {
        required: ["render"],
        properties: {
          render: { anyOf: [ref("part"), ref("filled")] },
          ...Object.fromEntries(
            nullable.map((name) => [name, { additionalProperties: { not: { type: "null" } } }]),
          ),
        },
      },
    },
    all,
  );
}

/** The schema of a card, as a dashboard's YAML has it. */
export function dashboardCard(): Node {
  const all = definitions({ tangram: false });
  // What Home Assistant and card_mod put on any card.
  const placing = { layout_options: {}, view_layout: {}, card_mod: {} };
  const card = (type: string, name: string): Node => {
    const schema = all[name] as { properties: Record<string, Node>; required?: string[] };
    return {
      ...schema,
      properties: {
        ...schema.properties,
        grid_options: schema.properties.grid_options ?? { type: "object" },
        ...placing,
        type: { const: type },
      },
      required: [...new Set(["type", ...(schema.required ?? [])])],
    };
  };
  return document(
    "card.json",
    {
      type: "object",
      required: ["type"],
      // All of them in one place, which an editor offers whatever else is written.
      properties: { type: { enum: ["custom:tangram-card", ...Object.keys(CARDS)] } },
      anyOf: [
        card("custom:tangram-card", "tangram_part"),
        ...Object.entries(CARDS).map(([type, name]) => card(type, name)),
      ],
    },
    all,
  );
}
