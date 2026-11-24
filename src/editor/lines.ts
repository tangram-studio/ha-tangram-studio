// Text lines as rows of a form: `state` and `{ attribute: x }` become `{ show, value }`.

type Config = Record<string, unknown>;
const isConfig = (value: unknown): value is Config =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const VALUE_KINDS = ["attribute", "text", "template"] as const;
export const PLAIN_KINDS = ["name", "state", "last_changed", "last_updated"] as const;

export function toRows(line: unknown): Config[] {
  if (line === undefined || line === null || line === false) return [];
  return [line].flat().map((item) => {
    if (!isConfig(item)) return { show: item };
    const kind = VALUE_KINDS.find((k) => k in item);
    return kind ? { show: kind, value: item[kind] } : item;
  });
}

export function fromRows(rows: unknown): unknown {
  if (!Array.isArray(rows)) return undefined;
  const items = rows.filter(isConfig).flatMap((row): unknown[] => {
    const kind = row.show;
    if (typeof kind !== "string") return [];
    return (VALUE_KINDS as readonly string[]).includes(kind)
      ? [{ [kind]: String(row.value ?? "") }]
      : [kind];
  });
  return items.length === 0 ? undefined : items.length === 1 ? items[0] : items;
}

const isSubButton = (item: unknown): item is Config =>
  isConfig(item) && (item.type === undefined || item.type === "sub_button");

/** Anything that isn't a plain sub-button, such as a tangram, passes through untouched. */
export const subButtonsToForm = (items: unknown): unknown[] =>
  (Array.isArray(items) ? items : []).map((item) => {
    if (!isSubButton(item)) return item;
    const { show_icon, ...row } = item;
    // Unset means shown, so the form asks the opposite, whose unset state is off.
    if (show_icon === false) row.hide_icon = true;
    if ("content" in item) row.content = toRows(item.content);
    return row;
  });

export const subButtonsFromForm = (items: unknown): unknown[] | undefined => {
  if (!Array.isArray(items) || items.length === 0) return undefined;
  return items.map((item) => {
    if (!isSubButton(item)) return item;
    const { hide_icon, ...result } = clean(item);
    if (hide_icon === true) result.show_icon = false;
    if (Array.isArray(result.content)) result.content = fromRows(result.content);
    if (result.content === undefined) delete result.content;
    if (isConfig(result.slider)) result.slider = clean(result.slider);
    return result;
  });
};

/** Forms leave cleared fields behind as empty values; an absent key is what they mean. */
export function clean(config: Config): Config {
  return Object.fromEntries(
    Object.entries(config).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );
}

export function buttonToForm(config: Config): Config {
  const { title, subtitle, slider, sub_buttons, bottom_sub_buttons, ...rest } = config;
  return {
    ...rest,
    show_icon: config.show_icon ?? true,
    title: toRows(title),
    subtitle: toRows(subtitle),
    show_subtitle: subtitle === undefined ? Boolean(config.entity) : subtitle !== false,
    slider: {
      haptic: true,
      ...(isConfig(slider) ? slider : {}),
      enabled: isConfig(slider) && slider.enabled !== false,
    },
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

  const { enabled, ...slider } = clean(isConfig(form.slider) ? form.slider : {});
  if (slider.haptic === true) delete slider.haptic;
  if (enabled) result.slider = slider;
  else result.slider = Object.keys(slider).length ? { enabled: false, ...slider } : undefined;

  const style = clean(isConfig(form.style) ? form.style : {});
  result.style = Object.keys(style).length ? style : undefined;
  return clean(result);
}
