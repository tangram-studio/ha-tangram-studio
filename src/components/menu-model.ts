import { domainOf, type Hass } from "../ha/types";
import type { MenuOptions, Action } from "../schema/components";
import { MENUS, menusOf } from "../schema/menus";
import type { ServiceCall } from "./slider-model";

export interface MenuItem {
  value: string;
  label: string;
  icon?: string | undefined;
  selected: boolean;
  /** What choosing it does: a service call for a list, an action for an entry of one's own. */
  call?: ServiceCall;
  action?: Action;
}

const ICONS: Record<string, string> = {
  off: "mdi:power",
  heat: "mdi:fire",
  cool: "mdi:snowflake",
  heat_cool: "mdi:sun-snowflake-variant",
  auto: "mdi:thermostat-auto",
  dry: "mdi:water-percent",
  fan_only: "mdi:fan",
};

/** What the menu offers now; nothing while the entity cannot be used. */
export function menuItems(hass: Hass, entity: string | undefined, menu: MenuOptions): MenuItem[] {
  if (menu.items) {
    return menu.items.map(({ name, icon, action }) => ({
      value: name,
      label: name,
      icon,
      selected: false,
      action,
    }));
  }
  const stateObj = entity ? hass.states[entity] : undefined;
  if (!stateObj || !entity || stateObj.state === "unavailable") return [];
  const domain = domainOf(entity);
  // Left to itself, the first list that the entity really has.
  const key = menu.list ?? menusOf(domain).find((list) => Array.isArray(stateObj.attributes[list]));
  const source = key === undefined ? undefined : MENUS[key];
  if (!key || !source) return [];
  const offered = stateObj.attributes[key];
  if (!Array.isArray(offered)) return [];
  const all = offered.map(String);
  const current = source.current ? stateObj.attributes[source.current] : stateObj.state;
  const label = (value: string) =>
    menu.labels?.[value] ??
    (source.current
      ? hass.formatEntityAttributeValue(stateObj, source.current, value)
      : hass.formatEntityState(stateObj, value));
  return (menu.options ?? all)
    .filter((value) => all.includes(value))
    .map((value) => ({
      value,
      label: label(value),
      icon: menu.icons?.[value] ?? (key === "hvac_modes" ? ICONS[value] : undefined),
      selected: value === String(current),
      call: {
        domain,
        service: source.service,
        data: { entity_id: entity, [source.field]: value },
      },
    }));
}

export const hasMenu = (menu: MenuOptions | undefined): menu is MenuOptions =>
  menu !== undefined && menu.enabled !== false;
