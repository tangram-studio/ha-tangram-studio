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

const isSubButton = (item: unknown): item is Config =>
  isConfig(item) && (item.type === undefined || item.type === "sub_button");

/** Anything that isn't a plain sub-button, such as a tangram, passes through untouched. */
export const subButtonsToForm = (items: unknown): unknown[] =>
  (Array.isArray(items) ? items : []).map((item) => {
    if (!isSubButton(item)) return item;
    const { show_icon, show_background, ...row } = item;
    if (show_background === false) row.hide_background = true;
    // Unset means shown, so the form asks the opposite, whose unset state is off.
    if (show_icon === false) row.hide_icon = true;
    if ("content" in item) row.content = toRows(item.content);
    return row;
  });

export const subButtonsFromForm = (items: unknown): unknown[] | undefined => {
  if (!Array.isArray(items) || items.length === 0) return undefined;
  return items.map((item) => {
    if (!isSubButton(item)) return item;
    const { hide_icon, hide_background, ...result } = clean(item);
    if (hide_background === true) result.show_background = false;
    for (const key of ["visibility", "when"]) if (isEmpty(result[key])) delete result[key];
    if (isConfig(result.menu)) result.menu = clean(result.menu);
    if (hide_icon === true) result.show_icon = false;
    if (Array.isArray(result.content)) result.content = fromRows(result.content);
    if (result.content === undefined) delete result.content;
    if (isConfig(result.slider)) result.slider = clean(result.slider);
    return result;
  });
};

const isEmpty = (value: unknown): boolean =>
  typeof value === "object" && value !== null && Object.keys(value).length === 0;

/** Forms leave cleared fields behind as empty values; an absent key is what they mean. */
export function clean(config: Config): Config {
  return Object.fromEntries(
    Object.entries(config).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );
}

const blockToForm = (block: unknown): Config => ({
  ...(isConfig(block) ? block : {}),
  enabled: isConfig(block) ? (block.enabled ?? true) : false,
});

/** A block that is off but has options keeps them; one that is off and empty goes. */
function blockFromForm(form: unknown, on: string[]): Config | undefined {
  const { enabled, ...block } = clean(isConfig(form) ? form : {});
  for (const key of on) if (block[key] === true) delete block[key];
  for (const key of Object.keys(block)) if (isEmpty(block[key])) delete block[key];
  if (enabled) return isConfig(enabled) ? { enabled, ...block } : block;
  return Object.keys(block).length ? { enabled: false, ...block } : undefined;
}

export function buttonToForm(config: Config): Config {
  const {
    title,
    subtitle,
    slider,
    menu,
    stepper,
    commands,
    sub_buttons,
    bottom_sub_buttons,
    ...rest
  } = config;
  return {
    ...rest,
    show_icon: config.show_icon ?? true,
    title: toRows(title),
    subtitle: toRows(subtitle),
    show_subtitle: subtitle === undefined ? Boolean(config.entity) : subtitle !== false,
    slider: {
      haptic: true,
      ...(isConfig(slider) ? slider : {}),
      enabled: isConfig(slider) ? (slider.enabled ?? true) : false,
    },
    menu: { show_arrow: true, ...blockToForm(menu) },
    stepper: { haptic: true, show_value: true, ...blockToForm(stepper) },
    commands: blockToForm(commands),
    sub_buttons: subButtonsToForm(sub_buttons),
    bottom_sub_buttons: subButtonsToForm(bottom_sub_buttons),
  };
}

export function buttonFromForm(form: Config): Config {
  const { show_subtitle, ...rest } = form;
  const result = clean(rest);
  if (result.show_icon === true) delete result.show_icon;
  result.title = fromRows(form.title);
  const subtitle = fromRows(form.subtitle);
  result.subtitle =
    show_subtitle === false ? (form.entity || subtitle ? false : undefined) : subtitle;
  result.sub_buttons = subButtonsFromForm(form.sub_buttons);
  result.bottom_sub_buttons = subButtonsFromForm(form.bottom_sub_buttons);

  result.slider = blockFromForm(form.slider, ["haptic"]);
  result.menu = blockFromForm(form.menu, ["show_arrow"]);
  result.stepper = blockFromForm(form.stepper, ["haptic", "show_value"]);
  result.commands = blockFromForm(form.commands, []);
  if (isEmpty(result.when)) delete result.when;

  const style = clean(isConfig(form.style) ? form.style : {});
  result.style = Object.keys(style).length ? style : undefined;
  return clean(result);
}
