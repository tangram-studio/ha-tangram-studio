// Parameters inside a text: `${room}` in any text of a tangram's render, `${strip.name}` for a field
// of a repeated item. A whole value, such as an entity or a list, is `{ $param: room }` as before.

/** `${name}` or `${name.field}`. Not `${{`, a dollar sign before a template's value. */
const MARKED = /\$\{([a-z][a-z0-9_]*(?:\.[a-z0-9_]+)*)\}/g;

/** The text with what `value` gives for each name in it; one it gives nothing for stays as it is. */
export const fillText = (text: string, value: (path: string) => string | undefined): string =>
  text.includes("${") ? text.replace(MARKED, (whole, path: string) => value(path) ?? whole) : text;

/** Whether a text names this parameter. */
export const namesInText = (text: string, name: string): boolean =>
  [...text.matchAll(MARKED)].some(([, path]) => path === name);
