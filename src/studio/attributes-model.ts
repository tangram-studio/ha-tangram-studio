import type { Field } from "../editor/forms";
import { isNode } from "../schema/check";

// Made-up attributes as rows of a form: each in the field its value needs.

/** Text as what it says: a number, true or false, else itself. */
export function valueOf(text: unknown, like?: unknown): unknown {
  if (typeof text !== "string") return text;
  // What is text on the entity stays so, such as a firmware version `12`.
  if (typeof like === "string") return text;
  const trimmed = text.trim();
  if (trimmed === "true" || trimmed === "false") return trimmed === "true";
  return trimmed !== "" && String(Number(trimmed)) === trimmed ? Number(trimmed) : text;
}

/** The field for an attribute that has this value now. */
export function attributeField(value: unknown): Field {
  const field = (selector: Record<string, unknown>): Field => ({
    name: "value",
    title: "Value",
    selector,
  });
  if (typeof value === "boolean")
    return field({
      select: {
        mode: "dropdown",
        options: [
          { value: "true", label: "True" },
          { value: "false", label: "False" },
        ],
      },
    });
  if (Array.isArray(value) && value.every((one) => !isNode(one) && !Array.isArray(one)))
    return field({ text: { multiple: true } });
  // Such as a forecast, which has no simpler form than its own.
  if (isNode(value) || Array.isArray(value)) return field({ object: {} });
  return field({ text: {} });
}

/** The value as that field shows it. */
export const shownIn = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.some((one) => isNode(one) || Array.isArray(one))
      ? value
      : value.map(String)
    : isNode(value) || value == null
      ? value
      : String(value as string | number | boolean);

/** What the field says, back as a value like the one it was. */
export const takenFrom = (shown: unknown, like: unknown): unknown =>
  Array.isArray(shown)
    ? shown.map((one, index) => valueOf(one, Array.isArray(like) ? like[index] : undefined))
    : valueOf(shown ?? "", like);
