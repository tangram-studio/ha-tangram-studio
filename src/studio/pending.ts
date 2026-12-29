import { navigate } from "./backend";

/** What the list asks of a tangram's editor, which has the dialogs for it; `keep`, to make it whole. */
export type Asked = "copy" | "rename" | "delete" | "keep";

let waiting: { tangram: string; what: Asked } | undefined;

/** Opens a tangram's editor with one of its dialogs open. */
export function openAsking(tangram: string, what: Asked): void {
  waiting = { tangram, what };
  navigate(`/tangram-studio/${tangram}`);
}

/** What was asked of this tangram's editor, once. */
export function takeAsked(tangram: string): Asked | undefined {
  const what = waiting?.tangram === tangram ? waiting.what : undefined;
  waiting = undefined;
  return what;
}
