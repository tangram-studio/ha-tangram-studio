import type { Hass, HassConnection } from "../ha/types";
import { ALIASES, type Tangrams } from "./resolve";
import type { ThemeEntry } from "./themes";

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
      this.connection = hass.connection;
      void this.connect(hass.connection);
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
      // The connection itself subscribes again after a reconnect.
      await connection.subscribeMessage<Snapshot>(
        (snapshot) => {
          snapshot.tangrams[ALIASES] = snapshot.aliases ?? {};
          this.snapshot = snapshot;
          for (const listener of [...this.listeners]) listener(snapshot);
        },
        { type: "tangram_studio/subscribe" },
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
