import { isNode, type Node } from "../schema/check";
import { COMPONENT_LEVEL, LEVELS, type ComponentType, type Level } from "../schema/components";
import { definitionSchema, rootPart, type Definition } from "../schema/tangram";
import { idOf, type Tangrams } from "./resolve";

// How big a tangram is: a part of a card, a card, or a whole section. What it draws says so.

/** The level of what a render draws; undefined where a parameter or a missing tangram leaves it open. */
function drawn(render: unknown, params: unknown, tangrams: Tangrams, depth = 0): Level | undefined {
  if (!isNode(render) || depth > 10) return undefined;
  const { type, tangram } = rootPart(render);
  if (type !== "tangram") return COMPONENT_LEVEL[type as ComponentType];
  // A parameter that picks the tangram: the ones on offer all fit the same place.
  const param = isNode(tangram) && isNode(params) ? params[String(tangram.$param)] : undefined;
  const name = isNode(param)
    ? (param.default ?? (Array.isArray(param.options) ? param.options[0] : undefined))
    : tangram;
  const id = typeof name === "string" ? idOf(name, tangrams) : undefined;
  const used = id === undefined ? undefined : tangrams[id]!.definition;
  return isNode(used) ? drawn(used.render, used.params, tangrams, depth + 1) : undefined;
}

const isLevel = (value: unknown): value is Level => LEVELS.includes(value as Level);

/** A tangram's level: that of what it draws, or where that is left open, the one it says. */
export function levelOf(definition: unknown, tangrams: Tangrams): Level {
  const { render, params, level }: Node = isNode(definition) ? definition : {};
  return drawn(render, params, tangrams) ?? (isLevel(level) ? level : "card");
}

/** Whether a tangram says it is of another level than what it draws. */
export function wrongLevel(definition: unknown, tangrams: Tangrams): boolean {
  if (!isNode(definition) || definition.level === undefined) return false;
  const made = drawn(definition.render, definition.params, tangrams);
  return made !== undefined && made !== definition.level;
}

/** The tangrams of one level whose definitions are valid, in the registry's order. */
export function ofLevel(
  tangrams: Tangrams,
  level: Level,
): { id: string; definition: Definition }[] {
  return Object.entries(tangrams).flatMap(([id, entry]) => {
    const parsed = definitionSchema.safeParse(entry.definition);
    return parsed.success && levelOf(entry.definition, tangrams) === level
      ? [{ id, definition: parsed.data }]
      : [];
  });
}
