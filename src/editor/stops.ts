// A slider's stops as rows of a form: `25` and `{ value: 25, name: Low }` become `{ value, name }`.

type Row = Record<string, unknown>;
const isRow = (value: unknown): value is Row =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const stopRows = (stops: unknown): unknown =>
  Array.isArray(stops)
    ? stops.map((stop) => {
        const { value, ...rest } = isRow(stop) ? stop : { value: stop };
        return { value: value === undefined ? "" : String(value), ...rest };
      })
    : stops;

/** As short as they can be written: numbers as numbers, and a stop without a name as its value. */
export function fromStopRows(rows: unknown): unknown {
  if (!Array.isArray(rows)) return undefined;
  const stops = rows.flatMap((row): unknown[] => {
    const { value, name } = isRow(row) ? row : { value: row, name: undefined };
    const text = String(value ?? "").trim();
    if (!text) return [];
    const short = Number.isFinite(Number(text)) ? Number(text) : text;
    return [name ? { value: short, name } : short];
  });
  return stops.length ? stops : undefined;
}
