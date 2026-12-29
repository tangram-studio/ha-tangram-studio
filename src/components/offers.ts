import { availability, type Hass } from "../ha/types";
import type { SubButtonConfig } from "../schema/components";
import { hasMenu, menuItems } from "./menu-model";
import { sliderModel } from "./slider-model";

/**
 * True when a sub-button exists only for a menu or a slider that its entity, though available,
 * cannot offer: a preset menu on a fan without presets, a colour slider on a white light. It is
 * left out then, as unsupported commands are and as Home Assistant's own cards do. Offline, it
 * stays, greyed, like everything else on the card.
 */
export function offersNothing(hass: Hass, config: Omit<SubButtonConfig, "type">): boolean {
  if (!config.entity || availability(hass, config.entity) !== "ok") return false;
  const menu = hasMenu(config.menu) ? config.menu : undefined;
  const slider =
    config.slider && config.slider.enabled !== false && !config.slider.entity
      ? config.slider
      : undefined;
  if (!menu && !slider) return false;
  const stateObj = hass.states[config.entity]!;
  const noMenu = menu !== undefined && menuItems(hass, config.entity, menu).length === 0;
  const noSlider = slider !== undefined && sliderModel(stateObj, slider) === undefined;
  // With both, it goes only when neither works.
  return (menu === undefined || noMenu) && (slider === undefined || noSlider);
}
