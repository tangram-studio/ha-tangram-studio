import { domainOf, type Hass } from "../ha/types";
import type { MenuOptions, Action } from "../schema/components";
import { firstMenu, MENUS, offeredIn } from "../schema/menus";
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
  const key = menu.list ?? firstMenu(domain, stateObj.attributes);
  const source = key === undefined ? undefined : MENUS[key];
  if (!key || !source) return [];
  const all = offeredIn(key, stateObj.attributes);
  if (!all) return [];
  const { service } = source;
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
      icon: menu.icons?.[value] ?? source.icons?.[value],
      selected: value === String(current),
      call: {
        domain,
        service: typeof service === "string" ? service : service[value]!,
        data: {
          entity_id: entity,
          ...(typeof service === "string" && { [source.field]: value }),
        },
      },
    }));
}

export const hasMenu = (menu: MenuOptions | undefined): menu is MenuOptions =>
  menu !== undefined && menu.enabled !== false;
