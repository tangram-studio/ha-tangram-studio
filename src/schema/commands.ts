// Buttons for what an entity can be told to do: open, stop and close a cover, lock a lock, send a
// vacuum home. Each knows its service, its icon, whether the entity supports it, and when it would
// do nothing (a cover that is already open), so it can be shown disabled. Feature numbers are Home
// Assistant's own (core 2026.11, `<domain>/const.py`).
import type { HassEntity } from "../ha/types";
import { ALARM_MODES } from "./alarm";

export interface Command {
  icon: string;
  /** An icon that follows the state, such as pause while playing. */
  iconFor?: (entity: HassEntity) => string;
  label: string;
  /** Home Assistant's own word for it, by its key, in other languages. */
  said?: string;
  service: string;
  /** The supported-features bits it needs, if any: any one of them will do. */
  feature?: number;
  data?: (entity: HassEntity) => Record<string, unknown>;
  /** True when pressing it now would change nothing. */
  idle?: (entity: HassEntity) => boolean;
  /** True when what it switches is on, so it is shown pressed. */
  pressed?: (entity: HassEntity) => boolean;
  /** The main one of its set, drawn filled, as Bubble Card's play and pause. */
  main?: boolean;
  /** Opens a panel on the card instead of calling a service: a media player's volume. */
  panel?: "volume";
  /** Asks before it is done: what lets somebody in. */
  asks?: boolean;
}

const at = (entity: HassEntity, attribute: string): number | undefined => {
  const value = entity.attributes[attribute];
  return typeof value === "number" ? value : undefined;
};
const isState =
  (...states: string[]) =>
  (entity: HassEntity) =>
    states.includes(entity.state);
const openish = (position: string) => ({
  open: (e: HassEntity) => e.state === "opening" || at(e, position) === 100,
  close: (e: HassEntity) =>
    e.state === "closing" ||
    at(e, position) === 0 ||
    (at(e, position) === undefined && e.state === "closed"),
});
const cover = openish("current_position");
const asleep = isState("off", "standby");
const tilt = openish("current_tilt_position");

export const COMMANDS = {
  alarm_control_panel: {
    arm_home: ALARM_MODES.armed_home,
    arm_away: ALARM_MODES.armed_away,
    arm_night: ALARM_MODES.armed_night,
    arm_vacation: ALARM_MODES.armed_vacation,
    arm_custom_bypass: ALARM_MODES.armed_custom_bypass,
    disarm: ALARM_MODES.disarmed,
  },
  cover: {
    open: {
      icon: "mdi:arrow-up",
      label: "Open",
      service: "open_cover",
      said: "ui.card.cover.open_cover",
      feature: 1,
      idle: cover.open,
    },
    stop: {
      icon: "mdi:stop",
      label: "Stop",
      service: "stop_cover",
      said: "ui.card.cover.stop_cover",
      feature: 8,
    },
    close: {
      icon: "mdi:arrow-down",
      label: "Close",
      service: "close_cover",
      said: "ui.card.cover.close_cover",
      feature: 2,
      idle: cover.close,
    },
    open_tilt: {
      icon: "mdi:arrow-top-right",
      label: "Open tilt",
      service: "open_cover_tilt",
      said: "ui.card.cover.open_tilt_cover",
      feature: 16,
      idle: tilt.open,
    },
    stop_tilt: {
      icon: "mdi:stop",
      label: "Stop tilt",
      service: "stop_cover_tilt",
      said: "ui.card.cover.stop_cover",
      feature: 64,
    },
    close_tilt: {
      icon: "mdi:arrow-bottom-left",
      label: "Close tilt",
      service: "close_cover_tilt",
      said: "ui.card.cover.close_tilt_cover",
      feature: 32,
      idle: tilt.close,
    },
  },
  valve: {
    open: {
      icon: "mdi:valve-open",
      label: "Open",
      service: "open_valve",
      said: "ui.card.valve.open_valve",
      feature: 1,
      idle: cover.open,
    },
    stop: {
      icon: "mdi:stop",
      label: "Stop",
      service: "stop_valve",
      said: "ui.card.valve.stop_valve",
      feature: 8,
    },
    close: {
      icon: "mdi:valve-closed",
      label: "Close",
      service: "close_valve",
      said: "ui.card.valve.close_valve",
      feature: 2,
      idle: cover.close,
    },
  },
  lock: {
    lock: {
      icon: "mdi:lock",
      label: "Lock",
      service: "lock",
      said: "ui.card.lock.lock",
      idle: isState("locked", "locking"),
    },
    unlock: {
      icon: "mdi:lock-open-variant",
      label: "Unlock",
      service: "unlock",
      said: "ui.card.lock.unlock",
      asks: true,
      idle: isState("unlocked", "unlocking", "open", "opening"),
    },
    open: {
      icon: "mdi:door-open",
      label: "Open",
      service: "open",
      said: "ui.card.lock.open",
      feature: 1,
      asks: true,
      idle: isState("open", "opening"),
    },
  },
  vacuum: {
    start: {
      icon: "mdi:play",
      label: "Start",
      service: "start",
      said: "ui.card.vacuum.actions.start_cleaning",
      feature: 8192,
      idle: isState("cleaning"),
    },
    pause: {
      icon: "mdi:pause",
      label: "Pause",
      service: "pause",
      said: "ui.card.lawn_mower.actions.pause",
      feature: 4,
      idle: (e) => e.state !== "cleaning",
    },
    stop: {
      icon: "mdi:stop",
      label: "Stop",
      service: "stop",
      said: "ui.card.media_player.media_stop",
      feature: 8,
      idle: isState("docked", "idle"),
    },
    return_to_base: {
      icon: "mdi:home-import-outline",
      label: "Return to base",
      service: "return_to_base",
      said: "ui.card.vacuum.actions.return_to_base",
      feature: 16,
      idle: isState("docked", "returning"),
    },
    clean_spot: {
      icon: "mdi:target-variant",
      label: "Clean spot",
      service: "clean_spot",
      feature: 1024,
    },
    locate: { icon: "mdi:map-marker", label: "Locate", service: "locate", feature: 512 },
  },
  lawn_mower: {
    start_mowing: {
      icon: "mdi:play",
      label: "Mow",
      service: "start_mowing",
      said: "ui.card.lawn_mower.actions.start_mowing",
      feature: 1,
      idle: isState("mowing"),
    },
    pause: {
      icon: "mdi:pause",
      label: "Pause",
      service: "pause",
      said: "ui.card.lawn_mower.actions.pause",
      feature: 2,
      idle: (e) => e.state !== "mowing",
    },
    dock: {
      icon: "mdi:home-import-outline",
      label: "Dock",
      service: "dock",
      said: "ui.card.lawn_mower.actions.dock",
      feature: 4,
      idle: isState("docked", "returning"),
    },
  },
  timer: {
    start: {
      icon: "mdi:play",
      label: "Start",
      service: "start",
      said: "ui.card.timer.actions.start",
      idle: isState("active"),
    },
    pause: {
      icon: "mdi:pause",
      label: "Pause",
      service: "pause",
      said: "ui.card.timer.actions.pause",
      idle: (e) => e.state !== "active",
    },
    cancel: {
      icon: "mdi:stop",
      label: "Cancel",
      service: "cancel",
      said: "ui.card.timer.actions.cancel",
      idle: isState("idle"),
    },
    finish: {
      icon: "mdi:check",
      label: "Finish",
      service: "finish",
      said: "ui.card.timer.actions.finish",
      idle: (e) => e.state !== "active",
    },
  },
  fan: {
    oscillate: {
      icon: "mdi:arrow-oscillating",
      label: "Oscillate",
      service: "oscillate",
      said: "ui.card.fan.oscillate",
      feature: 2,
      data: (e) => ({ oscillating: e.attributes.oscillating !== true }),
      pressed: (e) => e.attributes.oscillating === true,
    },
    direction: {
      icon: "mdi:rotate-3d-variant",
      label: "Direction",
      service: "set_direction",
      said: "ui.card.fan.direction",
      feature: 4,
      data: (e) => ({ direction: e.attributes.direction === "reverse" ? "forward" : "reverse" }),
      pressed: (e) => e.attributes.direction === "reverse",
    },
  },
  media_player: {
    previous: {
      icon: "mdi:skip-previous",
      label: "Previous",
      service: "media_previous_track",
      said: "ui.card.media_player.media_previous_track",
      feature: 16,
      idle: asleep,
    },
    play_pause: {
      icon: "mdi:play",
      iconFor: (e) => (e.state === "playing" ? "mdi:pause" : "mdi:play"),
      label: "Play or pause",
      service: "media_play_pause",
      said: "ui.card.media_player.media_play_pause",
      feature: 1 | 16384,
      idle: asleep,
      main: true,
    },
    next: {
      icon: "mdi:skip-next",
      label: "Next",
      service: "media_next_track",
      said: "ui.card.media_player.media_next_track",
      feature: 32,
      idle: asleep,
    },
    stop: {
      icon: "mdi:stop",
      label: "Stop",
      service: "media_stop",
      said: "ui.card.media_player.media_stop",
      feature: 4096,
      idle: (e) => e.state !== "playing" && e.state !== "paused" && e.state !== "buffering",
    },
    volume: {
      icon: "mdi:volume-high",
      label: "Volume",
      service: "volume_set",
      said: "ui.card.media_player.volume",
      feature: 4,
      idle: asleep,
      panel: "volume",
    },
    mute: {
      icon: "mdi:volume-high",
      iconFor: (e) =>
        e.attributes.is_volume_muted === true ? "mdi:volume-off" : "mdi:volume-high",
      label: "Mute",
      service: "volume_mute",
      said: "ui.card.media_player.volume_mute",
      feature: 8,
      data: (e) => ({ is_volume_muted: e.attributes.is_volume_muted !== true }),
      pressed: (e) => e.attributes.is_volume_muted === true,
      idle: asleep,
    },
    power: {
      icon: "mdi:power",
      label: "Power",
      service: "toggle",
      said: "ui.card.media_player.power",
      feature: 128 | 256,
      // Not pressed when on: its icon takes the player's colour, as on Bubble Card.
    },
  },
} as const satisfies Record<string, Record<string, Command>>;

export type CommandDomain = keyof typeof COMMANDS;
export const ALL_COMMANDS = [
  ...new Set(Object.values(COMMANDS).flatMap((set) => Object.keys(set))),
] as [string, ...string[]];

export const commandsOf = (domain: string): readonly string[] =>
  Object.hasOwn(COMMANDS, domain) ? Object.keys(COMMANDS[domain as CommandDomain]) : [];

const supports = (entity: HassEntity, feature: number | undefined): boolean =>
  feature === undefined || ((Number(entity.attributes.supported_features) || 0) & feature) !== 0;

export interface ShownCommand {
  name: string;
  command: Command;
  domain: string;
  /** Pressing it now would change nothing, or the entity has no value. */
  idle: boolean;
  pressed: boolean;
}

/**
 * The commands to show for an entity, in order: those asked for, or every one it supports. An
 * asked-for command the entity does not support is left out, as Home Assistant's own cards do.
 */
/**
 * The most buttons the entity can show in any state: those it supports. An alarm panel shows the
 * ways to arm it or how to disarm it, never both.
 */
export function mostCommands(entity: HassEntity, asked?: readonly string[]): number {
  const domain = entity.entity_id.split(".")[0]!;
  const set: Record<string, Command> = Object.hasOwn(COMMANDS, domain)
    ? COMMANDS[domain as CommandDomain]
    : {};
  const names = (asked ?? Object.keys(set)).filter(
    (name) => set[name] && supports(entity, set[name].feature),
  );
  if (domain !== "alarm_control_panel") return names.length;
  const arming = names.filter((name) => name !== "disarm").length;
  return Math.max(arming, names.length - arming);
}

export function shownCommands(entity: HassEntity, asked?: readonly string[]): ShownCommand[] {
  const domain = entity.entity_id.split(".")[0]!;
  const set: Record<string, Command> = Object.hasOwn(COMMANDS, domain)
    ? COMMANDS[domain as CommandDomain]
    : {};
  const offline = entity.state === "unavailable" || entity.state === "unknown";
  const names = asked ?? Object.keys(set);
  return names.flatMap((name) => {
    const command = set[name];
    if (!command || !supports(entity, command.feature)) return [];
    // Disarmed, an alarm panel shows the ways to arm it, and otherwise only how to disarm it, as
    // Home Assistant's alarm panel card.
    if (domain === "alarm_control_panel" && (name === "disarm") === (entity.state === "disarmed"))
      return [];
    return [
      {
        name,
        command,
        domain,
        idle: offline || (command.idle?.(entity) ?? false),
        pressed: !offline && (command.pressed?.(entity) ?? false),
      },
    ];
  });
}
