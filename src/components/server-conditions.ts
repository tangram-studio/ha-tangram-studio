import type { ReactiveController, ReactiveControllerHost } from "lit";
import type { Hass } from "../ha/types";
import type { ServerCondition } from "../schema/conditions";

// Conditions in Home Assistant's automation format, checked by Home Assistant itself
// (`subscribe_condition`, as its own dashboards do), which says again whenever the answer changes.
// One subscription for each different condition on the page, however many parts use it.

type Message = { result?: boolean; error?: string; template_errors?: unknown[] };

interface Shared {
  result: boolean | undefined;
  error: string | undefined;
  users: Set<() => void>;
  stop: Promise<(() => Promise<void> | void) | undefined>;
}

/** By connection, then by the condition as JSON. */
const shared = new WeakMap<object, Map<string, Shared>>();

const keyOf = (condition: ServerCondition): string => JSON.stringify(condition);

function join(hass: Hass, key: string, condition: ServerCondition, user: () => void): Shared {
  let all = shared.get(hass.connection);
  if (!all) shared.set(hass.connection, (all = new Map()));
  let one = all.get(key);
  if (!one) {
    const made: Shared = {
      result: undefined,
      error: undefined,
      users: new Set(),
      stop: Promise.resolve(undefined),
    };
    const tell = () => made.users.forEach((u) => u());
    made.stop = hass.connection
      .subscribeMessage<Message>(
        (message) => {
          const error = message.error ?? undefined;
          const result = error === undefined ? message.result === true : undefined;
          if (result === made.result && error === made.error) return;
          made.result = result;
          made.error = error;
          tell();
        },
        { type: "subscribe_condition", condition },
      )
      .catch((failed: { message?: string }) => {
        made.error = failed.message ?? "unknown";
        tell();
        return undefined;
      });
    all.set(key, (one = made));
  }
  one.users.add(user);
  return one;
}

function leave(hass: Hass, key: string, user: () => void): void {
  const all = shared.get(hass.connection);
  const one = all?.get(key);
  if (!all || !one) return;
  one.users.delete(user);
  if (one.users.size) return;
  all.delete(key);
  void one.stop.then((unsubscribe) => unsubscribe?.());
}

/** The conditions one element needs Home Assistant to check, kept live while it is on the page. */
export class ServerConditions implements ReactiveController {
  private readonly joined = new Map<string, Shared>();
  private hass: Hass | undefined;
  private connected = false;
  private readonly changed: () => void;

  constructor(host: ReactiveControllerHost) {
    this.changed = () => host.requestUpdate();
    host.addController(this);
  }

  /** What Home Assistant said, or undefined while it has not. */
  result(condition: ServerCondition): boolean | undefined {
    return this.joined.get(keyOf(condition))?.result;
  }

  error(condition: ServerCondition): string | undefined {
    return this.joined.get(keyOf(condition))?.error;
  }

  sync(hass: Hass, conditions: ServerCondition[]): void {
    // An element off the page still gets updates, but nothing would ever end its subscriptions.
    if (!this.connected) return;
    if (this.hass && this.hass.connection !== hass.connection) this.leaveAll();
    this.hass = hass;
    const wanted = new Map(conditions.map((condition) => [keyOf(condition), condition]));
    for (const key of [...this.joined.keys()]) {
      if (wanted.has(key)) continue;
      leave(hass, key, this.changed);
      this.joined.delete(key);
    }
    for (const [key, condition] of wanted) {
      if (!this.joined.has(key)) this.joined.set(key, join(hass, key, condition, this.changed));
    }
  }

  hostConnected(): void {
    this.connected = true;
  }

  hostDisconnected(): void {
    this.connected = false;
    this.leaveAll();
  }

  private leaveAll(): void {
    if (this.hass) for (const key of this.joined.keys()) leave(this.hass, key, this.changed);
    this.joined.clear();
  }
}
