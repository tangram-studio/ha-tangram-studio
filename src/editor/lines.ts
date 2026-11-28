// Text lines as rows of a form: `state` and `{ attribute: x }` become `{ show, value }`.

type Config = Record<string, unknown>;
const isConfig = (value: unknown): value is Config =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const VALUE_KINDS = ["attribute", "text", "template"] as const;
export const PLAIN_KINDS = ["name", "state", "last_changed", "last_updated"] as const;
/** A value picked by state: `{ map: { on: Heating }, default: Idle }`. */
export const MAP_KIND = "map";
/** Options a row can set beside its kind; each goes back into the item only when set. */
const OPTIONS = ["entity", "attribute", "format", "prefix", "suffix", "default"] as const;

const isPlain = (kind: string): kind is (typeof PLAIN_KINDS)[number] =>
  (PLAIN_KINDS as readonly string[]).includes(kind);
const isValue = (kind: string): kind is (typeof VALUE_KINDS)[number] =>
  (VALUE_KINDS as readonly string[]).includes(kind);
const isMapItem = (item: Config) =>
  isConfig(item.map) && Object.keys(item).every((k) => k === "map" || OPTIONS.includes(k as never));

/**
 * One row per item: `{ show, value }` plus the options it has. `{ state: sensor.x }` reads another
 * entity, so its row has `entity`; `{ state: true }` is the card's own, like plain `state`. An item
 * the form can't show passes through as it is.
 */
export function toRows(line: unknown): Config[] {
  if (line === undefined || line === null || line === false) return [];
  return [line].flat().map((item) => {
    if (!isConfig(item)) return { show: item };
    if (isMapItem(item)) {
      const { map, ...rest } = item;
      return { show: MAP_KIND, map, ...rest };
    }
    const kind = [...VALUE_KINDS, ...PLAIN_KINDS].find((k) => k in item);
    if (!kind) return item;
    const { [kind]: value, ...rest } = item;
    if (isValue(kind)) return { show: kind, value, ...rest };
    return { show: kind, ...(value === true ? {} : { entity: value }), ...rest };
  });
}

function fromRow(row: Config): unknown[] {
  const kind = row.show;
  if (kind === undefined) return [row];
  if (typeof kind !== "string") return [];
  const options = Object.fromEntries(
    OPTIONS.filter((k) => row[k] !== undefined && row[k] !== null && row[k] !== "").map((k) => [
      k,
      row[k],
    ]),
  );
  if (kind === MAP_KIND) {
    delete options.format;
    return isConfig(row.map) ? [{ map: row.map, ...options }] : [];
  }
  if (kind === "text" || kind === "template") return [{ [kind]: String(row.value ?? "") }];
  if (kind === "attribute") {
    delete options.attribute;
    delete options.default;
    return [{ attribute: String(row.value ?? ""), ...options }];
  }
  if (!isPlain(kind)) return [];
  delete options.attribute;
  delete options.default;
  if (kind === "name") delete options.format;
  if (Object.keys(options).length === 0) return [kind];
  const { entity, ...rest } = options;
  return [{ [kind]: entity ?? true, ...rest }];
}

export function fromRows(rows: unknown): unknown {
  if (!Array.isArray(rows)) return undefined;
  const items = rows.filter(isConfig).flatMap(fromRow);
  return items.length === 0 ? undefined : items.length === 1 ? items[0] : items;
}

/** Forms leave cleared fields behind as empty values; an absent key is what they mean. */
export function clean(config: Config): Config {
  return Object.fromEntries(
    Object.entries(config).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );
}
