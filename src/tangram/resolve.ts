import {
  COMPONENT_LEVEL,
  LEVELS,
  actionSchema,
  issues,
  menuOptionsSchema,
  sliderOptionsSchema,
  stepperOptionsSchema,
  commandsOptionsSchema,
  styleSchema,
  textLineSchema,
  type ComponentConfig,
  type ComponentType,
  type Level,
} from "../schema/components";
import { conditionsSchema } from "../schema/conditions";
import { checkComponent, isTemplate, normalize } from "../schema/check";
import { definitionSchema, instanceSchema, type Definition, type Param } from "../schema/tangram";

export interface RegistryEntry {
  /** Where it is defined, for people: a file, or the Studio. */
  file: string;
  origin?: "file" | "studio";
  /** Changes with every change of it. */
  revision?: string;
  /** Whether the Studio can write the file it is in. */
  writable?: boolean;
  definition: unknown;
}
/** Old names of renamed tangrams. Not a key like the others: lists of tangrams don't show them. */
export const ALIASES = Symbol("aliases");
export type Tangrams = Record<string, RegistryEntry> & { [ALIASES]?: Record<string, string> };

/** The id a name stands for, which may be an old one; undefined if there is no such tangram. */
export function idOf(name: string, tangrams: Tangrams): string | undefined {
  if (Object.hasOwn(tangrams, name)) return name;
  const aliases = tangrams[ALIASES] ?? {};
  const target = Object.hasOwn(aliases, name) ? aliases[name]! : undefined;
  return target !== undefined && Object.hasOwn(tangrams, target) ? target : undefined;
}

export type Resolved = { ok: true; config: ComponentConfig } | { ok: false; errors: string[] };

type Node = Record<string, unknown>;

class ResolveError extends Error {
  constructor(readonly errors: string[]) {
    super(errors.join("\n"));
  }
}

interface Scope {
  where: string;
  params: Node;
  slots: Record<string, unknown[]>;
  definition?: Definition;
  stack: string[];
}

const BLOCKS = {
  style: styleSchema,
  slider: sliderOptionsSchema,
  menu: menuOptionsSchema,
  stepper: stepperOptionsSchema,
  commands: commandsOptionsSchema,
};
// Computed values are allowed wherever a plain one is.
const COMPUTABLE = ["string", "icon", "color", "boolean", "number", "enum", "entity"];
/** What a slot for cards takes. */
const CARDS: readonly unknown[] = ["button", "slider", "list", "badges", "ha_card"];

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const own = (object: object, key: string): boolean => Object.hasOwn(object, key);

/** The name in `{ $param: name }` or `{ $slot: name }`, or undefined for any other mapping. */
function reference(node: Node, kind: "$param" | "$slot", where: string): string | undefined {
  if (!own(node, kind)) return undefined;
  const name = node[kind];
  if (Object.keys(node).length !== 1 || typeof name !== "string") {
    throw new ResolveError([`${where}: ${kind} must stand alone, as { ${kind}: name }`]);
  }
  return name;
}

const withoutTemplates = (value: unknown): unknown =>
  isNode(value)
    ? Object.fromEntries(Object.entries(value).filter(([, child]) => !isTemplate(child)))
    : value;

function checkParam(param: Param, value: unknown): string | undefined {
  if (isTemplate(value) && COMPUTABLE.includes(param.type)) return undefined;
  const text = typeof value === "string";
  switch (param.type) {
    case "string":
    case "template":
    case "color":
      return text ? undefined : "must be text";
    case "icon":
      return text && /^[a-z0-9-]+:[a-z0-9-]+$/i.test(value) ? undefined : "must be an icon";
    case "boolean":
      return typeof value === "boolean" ? undefined : "must be true or false";
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) return "must be a number";
      if (param.min !== undefined && value < param.min) return `must be at least ${param.min}`;
      if (param.max !== undefined && value > param.max) return `must be at most ${param.max}`;
      return undefined;
    case "enum":
      return text && param.options.includes(value)
        ? undefined
        : `must be one of ${param.options.join(", ")}`;
    case "line":
      return textLineSchema.safeParse(value).success ? undefined : "must be a line of text";
    case "conditions": {
      const parsed = conditionsSchema.safeParse(value);
      return parsed.success ? undefined : `is not valid: ${issues(parsed.error).join("; ")}`;
    }
    case "style":
    case "slider":
    case "menu":
    case "stepper":
    case "commands": {
      const parsed = BLOCKS[param.type].safeParse(withoutTemplates(value));
      if (!parsed.success) return `is not valid: ${issues(parsed.error).join("; ")}`;
      const allowed: readonly string[] | undefined = param.options;
      const extra = Object.keys(value as Node).filter((key) => allowed && !allowed.includes(key));
      return extra.length ? `does not offer ${extra.join(", ")}` : undefined;
    }
    case "action":
      return actionSchema.safeParse(value).success ? undefined : "must be an action";
    case "entity": {
      if (!text || !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(value)) return "must be an entity id";
      const domains = param.domain === undefined ? [] : [param.domain].flat();
      return domains.length === 0 || domains.includes(value.split(".")[0]!)
        ? undefined
        : `must be a ${domains.join(" or ")} entity`;
    }
  }
}

function bindParams(definition: Definition, given: Node, where: string): Node {
  const declared = definition.params ?? {};
  const errors: string[] = [];
  for (const name of Object.keys(given)) {
    if (!own(declared, name)) {
      const known = Object.keys(declared).join(", ") || "none";
      errors.push(`${where}: unknown parameter "${name}" (declared: ${known})`);
    }
  }
  const bound: Node = {};
  for (const [name, param] of Object.entries(declared)) {
    const value = own(given, name) && given[name] != null ? given[name] : param.default;
    if (value === undefined) {
      if (param.required) errors.push(`${where}: parameter "${name}" is required`);
      continue;
    }
    const isBlock = own(BLOCKS, param.type);
    const problem = isBlock && value === param.default ? undefined : checkParam(param, value);
    if (problem) errors.push(`${where}: parameter "${name}" ${problem}`);
    bound[name] =
      isBlock && isNode(value) ? { ...(param.default as Node | undefined), ...value } : value;
  }
  if (errors.length) throw new ResolveError(errors);
  return bound;
}

function bindSlots(
  definition: Definition,
  given: Record<string, unknown[]>,
  where: string,
): Record<string, unknown[]> {
  const declared = definition.slots ?? {};
  const errors: string[] = [];
  for (const name of Object.keys(given)) {
    if (!own(declared, name)) {
      const known = Object.keys(declared).join(", ") || "none";
      errors.push(`${where}: unknown slot "${name}" (declared: ${known})`);
    }
  }
  const bound: Record<string, unknown[]> = {};
  for (const [name, slot] of Object.entries(declared)) {
    // An item that does not name its type is taken to be what the slot accepts.
    const items = (own(given, name) ? given[name]! : []).map((item) =>
      isNode(item) && !own(item, "type") && slot.accepts !== "card"
        ? { type: slot.accepts, ...item }
        : item,
    );
    if (slot.required && items.length === 0) errors.push(`${where}: slot "${name}" is required`);
    if (slot.max !== undefined && items.length > slot.max) {
      errors.push(`${where}: slot "${name}" takes at most ${slot.max}, got ${items.length}`);
    }
    items.forEach((item, index) => {
      const fits =
        isNode(item) &&
        (slot.accepts === "card" ? CARDS.includes(item.type) : item.type === slot.accepts);
      if (!fits) {
        errors.push(`${where}: slot "${name}" item ${index + 1} must be a ${slot.accepts}`);
      }
    });
    bound[name] = items;
  }
  if (errors.length) throw new ResolveError(errors);
  return bound;
}

/**
 * Fill in a template in a single pass. Values that come from parameters and slots were expanded in
 * the caller's scope already and are inserted as they are, so text that happens to look like a
 * reference is never evaluated in the wrong scope.
 */
function expand(value: unknown, scope: Scope, tangrams: Tangrams, at: string): unknown {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => {
      const slot = isNode(item) ? reference(item, "$slot", `${scope.where}: ${at}`) : undefined;
      if (slot !== undefined) return slotItems(slot, scope, at);
      const expanded = expand(item, scope, tangrams, `${at}.${index}`);
      return expanded === undefined ? [] : [expanded];
    });
  }
  if (!isNode(value)) return value;

  const param = reference(value, "$param", `${scope.where}: ${at}`);
  if (param !== undefined) {
    if (!own(scope.definition?.params ?? {}, param)) {
      throw new ResolveError([`${scope.where}: ${at}: $param "${param}" is not declared`]);
    }
    return scope.params[param];
  }
  const slot = reference(value, "$slot", `${scope.where}: ${at}`);
  if (slot !== undefined) {
    const items = slotItems(slot, scope, at);
    if (items.length > 1) {
      throw new ResolveError([`${scope.where}: ${at}: slot "${slot}" holds one item here`]);
    }
    return items[0];
  }

  const result: Node = {};
  for (const [key, child] of Object.entries(value)) {
    const expanded = expand(child, scope, tangrams, at ? `${at}.${key}` : key);
    if (expanded !== undefined) result[key] = expanded;
  }
  return result.type === "tangram" ? resolveNested(result, scope, tangrams, at) : result;
}

function slotItems(name: string, scope: Scope, at: string): unknown[] {
  if (!own(scope.definition?.slots ?? {}, name)) {
    throw new ResolveError([`${scope.where}: ${at}: $slot "${name}" is not declared`]);
  }
  return scope.slots[name] ?? [];
}

/** `node` is a nested reference whose params and slots are already expanded in `scope`. */
function resolveNested(node: Node, scope: Scope, tangrams: Tangrams, at: string): unknown {
  const parsed = instanceSchema.safeParse(node);
  const where = at ? `${scope.where}: ${at}` : scope.where;
  if (!parsed.success) throw new ResolveError(issues(parsed.error).map((e) => `${where}: ${e}`));
  const { tangram, params = {}, slots = {}, visibility, grid_options } = parsed.data;
  const result = applyTangram(tangram, params, slots, scope, tangrams, where) as Node;
  return {
    ...result,
    ...(visibility && { visibility: [...((result.visibility as unknown[]) ?? []), ...visibility] }),
    ...(grid_options && { grid_options }),
  };
}

function applyTangram(
  name: string,
  params: Node,
  slots: Record<string, unknown[]>,
  caller: Scope,
  tangrams: Tangrams,
  where: string,
): ComponentConfig {
  const id = idOf(name, tangrams);
  if (id === undefined) throw new ResolveError([`${where}: there is no tangram "${name}"`]);
  if (caller.stack.includes(id)) {
    throw new ResolveError([`${where}: cycle: ${[...caller.stack, id].join(" → ")}`]);
  }
  const entry = tangrams[id]!;

  const parsed = definitionSchema.safeParse(entry.definition);
  if (!parsed.success) {
    throw new ResolveError(issues(parsed.error).map((error) => `${entry.file}: ${error}`));
  }
  const definition = parsed.data;
  if (caller.definition && rank(definition.level) > rank(caller.definition.level)) {
    throw new ResolveError([
      `${where}: a ${caller.definition.level} tangram cannot contain the ${definition.level} tangram "${id}"`,
    ]);
  }

  const scope: Scope = {
    where: entry.file,
    params: bindParams(definition, params, where),
    slots: bindSlots(definition, slots, where),
    definition,
    stack: [...caller.stack, id],
  };
  const config = validate(expand(definition.render, scope, tangrams, "render"), entry.file);
  if (rank(COMPONENT_LEVEL[config.type]) > rank(definition.level)) {
    throw new ResolveError([
      `${entry.file}: a ${definition.level} tangram cannot render a ${config.type}, which is a ${COMPONENT_LEVEL[config.type]}`,
    ]);
  }
  return config;
}

const rank = (level: Level): number => LEVELS.indexOf(level);

function validate(value: unknown, where: string): ComponentConfig {
  const type = isNode(value) ? value.type : undefined;
  if (typeof type !== "string" || !own(COMPONENT_LEVEL, type)) {
    const known = (Object.keys(COMPONENT_LEVEL) as ComponentType[]).join(", ");
    throw new ResolveError([`${where}: unknown component "${String(type)}" (known: ${known})`]);
  }
  const config = normalize(value as Node);
  const problems = checkComponent(config);
  if (problems.length) throw new ResolveError(problems.map((error) => `${where}: ${error}`));
  return config as ComponentConfig;
}

function attempt(run: () => ComponentConfig): Resolved {
  try {
    return { ok: true, config: run() };
  } catch (error) {
    if (error instanceof ResolveError) return { ok: false, errors: error.errors };
    throw error;
  }
}

const rootScope = (): Scope => ({ where: "card", params: {}, slots: {}, stack: [] });

/** Resolve a dashboard instance: `{ tangram, params, slots }`. */
export function resolveInstance(instance: unknown, tangrams: Tangrams): Resolved {
  return attempt(() => {
    const node = isNode(instance) ? { ...instance, type: "tangram" } : instance;
    return validate(expand(node, rootScope(), tangrams, ""), "card");
  });
}

/** Resolve a component used directly, which may still contain tangrams inside it. */
export function resolveComponent(config: unknown, tangrams: Tangrams): Resolved {
  return attempt(() => validate(expand(config, rootScope(), tangrams, ""), "card"));
}
