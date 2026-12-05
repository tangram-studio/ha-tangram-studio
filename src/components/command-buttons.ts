// A button's `commands` as ordinary sub-buttons, so they press, look and are mocked like the rest.
import type { HassEntity } from "../ha/types";
import { shownCommands } from "../schema/commands";
import type { ButtonConfig, SubButtonConfig } from "../schema/components";

const NONE = { action: "none" };

export function commandButtons(
  config: Pick<ButtonConfig, "entity" | "commands" | "disabled">,
  entity: HassEntity | undefined,
): SubButtonConfig[] {
  const { commands } = config;
  if (!commands || commands.enabled === false || !config.entity || !entity) return [];
  return shownCommands(entity, commands.buttons).map(
    ({ name, command, domain, idle, pressed }) => ({
      type: "sub_button",
      entity: config.entity,
      name: command.label,
      icon: commands.icons?.[name] ?? command.iconFor?.(entity) ?? command.icon,
      show_icon: true,
      ...(idle && { disabled: true }),
      ...(pressed && { tint: true, color: "primary" }),
      tap_action: {
        action: "perform-action",
        perform_action: `${domain}.${command.service}`,
        target: { entity_id: config.entity },
        ...(command.data && { data: command.data(entity) }),
      },
      hold_action: NONE,
      double_tap_action: NONE,
    }),
  );
}
