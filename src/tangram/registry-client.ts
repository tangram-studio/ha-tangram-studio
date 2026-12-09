import type { Hass, HassConnection } from "../ha/types";
import { ALIASES, type Tangrams } from "./resolve";
import type { ThemeEntry } from "./themes";
import { VERSION } from "../version";

export interface Snapshot {
  tangrams: Tangrams;
  errors: { file: string; message: string }[];
  /** Studio tangrams not used because a file has the same id. */
  shadowed?: Tangrams;
  /** Old names that still work, and what they stand for now. */
  aliases?: Record<string, string>;
  /** Shipped, file and Studio themes (S19). */
  themes?: Record<string, ThemeEntry>;
  /** The global theme, if one is chosen. */
  theme?: string | null;
  /** The integration's version: another than this frontend's after an update. */
  version?: string;
}

const RELOADED = "tangram-studio-reloaded-for";

/**
 * Whether this page runs an older frontend than the integration sends snapshots for, and has not
 * yet reloaded for that version. Its code may not know the new version's options, so it would
 * reject the new themes and tangrams; a page that reloaded once and still differs takes them.
 */
export function outdated(
  sent: string | undefined,
  own: string,
  reloadedFor: string | null,
): boolean {
  return !!sent && sent !== own && reloadedFor !== sent;
}

type Listener = (snapshot: Snapshot) => void;
const RETRY_MS = 5000;

/** One subscription per page, shared by every card. */
class RegistryClient {
  private snapshot?: Snapshot;
  private connection?: HassConnection;
  private readonly listeners = new Set<Listener>();

  subscribe(hass: Hass, listener: Listener): () => void {
    this.listeners.add(listener);
    if (this.snapshot) listener(this.snapshot);
    if (this.connection !== hass.connection) {
      const connection = hass.connection;
      this.connection = connection;
      // After a restart the connection comes back before the integration is set up, so its own
      // resubscribing fails for good; this page subscribes again itself, until it can.
      connection.addEventListener?.("ready", () => {
        if (this.connection === connection) void this.connect(connection);
      });
      void this.connect(connection);
    }
    return () => this.listeners.delete(listener);
  }

  get current(): Snapshot | undefined {
    return this.snapshot;
  }

  /** The first snapshot, as soon as there is one. */
  ready(hass: Hass): Promise<Snapshot> {
    return new Promise((resolve) => {
      const stop = this.subscribe(hass, (snapshot) => {
        resolve(snapshot);
        // Called at once when there already is one, before `stop` exists.
        queueMicrotask(() => stop());
      });
    });
  }

  private async connect(connection: HassConnection): Promise<void> {
    try {
      await connection.subscribeMessage<Snapshot>(
        (snapshot) => {
          // Updated: keep drawing with what this page has, and load the new frontend once.
          if (outdated(snapshot.version, VERSION, sessionStorage.getItem(RELOADED))) {
            sessionStorage.setItem(RELOADED, snapshot.version!);
            window.location.reload();
            return;
          }
          snapshot.tangrams[ALIASES] = snapshot.aliases ?? {};
          this.snapshot = snapshot;
          for (const listener of [...this.listeners]) listener(snapshot);
        },
        { type: "tangram_studio/subscribe" },
        { resubscribe: false },
      );
    } catch {
      // The page can be open before the integration is set up.
      window.setTimeout(() => {
        if (this.connection === connection) void this.connect(connection);
      }, RETRY_MS);
    }
  }
}

export const registry = new RegistryClient();
