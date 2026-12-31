// A button's `commands` as ordinary sub-buttons, so they press, look and are mocked like the rest.
import { said } from "../ha/said";
import type { Hass, HassEntity } from "../ha/types";
import { shownCommands } from "../schema/commands";
import type { ButtonConfig, SubButtonConfig } from "../schema/components";

const NONE = { action: "none" };

/** The action of a command that opens a panel on its card (`ha/actions.ts` hands it over). */
export const PANEL_ACTION = "tangram-panel";

/**
 * How the button styles a command: `main`, round and filled (a media player's play and pause), or
 * `plain`, without a background and with a 20px icon (a media player's other buttons), as Bubble
 * Card's media player draws them.
 */
export const COMMAND_LOOKS = new WeakMap<SubButtonConfig, "main" | "plain">();

const made = new WeakSet<object>();
/** Whether a sub-button is one of the card's commands: its name says what it does. */
export const isCommand = (item: object): boolean => made.has(item);

const nameFor = ({ name }: { name?: string | undefined }, entity: HassEntity): string =>
  name || String(entity.attributes.friendly_name ?? entity.entity_id);

export function commandButtons(
  config: Pick<
    ButtonConfig,
    "entity" | "commands" | "disabled" | "ask_code" | "confirm_unlock" | "name"
  >,
  entity: HassEntity | undefined,
  hass?: Pick<Hass, "localize" | "locale">,
): SubButtonConfig[] {
  const { commands } = config;
  if (!commands || commands.enabled === false || !config.entity || !entity) return [];
  return shownCommands(entity, commands.buttons).map(({ name, command, domain, idle, pressed }) => {
    const label = said(hass, command.label, command.said);
    const button: SubButtonConfig = {
      type: "sub_button",
      entity: config.entity,
      name: label,
      icon: commands.icons?.[name] ?? command.iconFor?.(entity) ?? command.icon,
      show_icon: true,
      ...(idle && { disabled: true }),
      ...(config.ask_code && { ask_code: true }),
      // In the text colour whatever the state: it says what a press does, not what the entity is.
      color: "var(--tangram-sub-icon-color, var(--primary-text-color))",
      ...(pressed && { tint: true, color: "primary" }),
      // Filled, round and 42px, as Bubble Card's play and pause. A media player's other buttons:
      // no background. Every icon, play and pause and power included, is painted in the text
      // colour, as on Bubble Card: its stylesheet sets `--icon-primary-color` to it on the buttons,
      // and Home Assistant's icons fill with that, whatever their `color` (HA-2, HA-3).
      ...(domain === "media_player" &&
        !command.main && {
          background: "var(--tangram-media-command-background, transparent)",
          state_color: false,
          color:
            name === "power" && entity.state !== "off" && entity.state !== "unknown"
              ? "var(--tangram-media-power-on-color, var(--primary-text-color))"
              : "currentColor",
        }),
      ...(command.main && {
        // Faded while it can do nothing, a strong colour would still draw the eye.
        ...(!idle && {
          background:
            "var(--tangram-main-command-background, var(--tangram-tint-color, var(--primary-color)))",
        }),
        color: "var(--tangram-main-command-color, var(--primary-text-color))",
        state_color: false,
        width: 42,
        style: { sub_height: 42 },
      }),
      tap_action: command.panel
        ? { action: PANEL_ACTION, panel: command.panel }
        : {
            action: "perform-action",
            perform_action: `${domain}.${command.service}`,
            target: { entity_id: config.entity },
            ...(command.data && { data: command.data(entity) }),
            ...(command.asks &&
              config.confirm_unlock !== false && {
                confirmation: {
                  text: `${label} ${nameFor(config, entity)}?`,
                  ...(typeof config.confirm_unlock === "object" && config.confirm_unlock),
                },
              }),
          },
      hold_action: NONE,
      double_tap_action: NONE,
    };
    made.add(button);
    if (command.main) COMMAND_LOOKS.set(button, "main");
    else if (domain === "media_player") COMMAND_LOOKS.set(button, "plain");
    return button;
  });
}
