import { notify } from "../ha/adapters/app-root";
import type { Hass, HassConnection } from "../ha/types";
import { complete } from "./extend";
import type { History } from "./history";
import type { Tangrams } from "./resolve";
import type { ThemeEntry, ThemeNames } from "./themes";
import { VERSION } from "../version";
import { inTheirWords, translated, wordsIn, type Words } from "./words";

/** Whether the card picker lists the tangrams somebody made, and the library's. */
export interface Listed {
  mine: boolean;
  library: boolean;
}

/** The library's new version of something that is used, and so is still as it was. */
export interface NewVersion {
  definition: unknown;
  /** What changed, a sentence each, the oldest first. */
  changed: string[];
}

export interface Snapshot {
  tangrams: Tangrams;
  /** `tangram`: the one it is of, or that a file that could not be read is for. */
  errors: { file: string; message: string; tangram?: string }[];
  /** Studio tangrams not used because a file has the same id. */
  shadowed?: Tangrams;
  /** Old names that still work, and what they stand for now. */
  aliases?: Record<string, string>;
  /** What the library's tangrams were called before, and which it offers no more. */
  history?: History;
  /** Shipped, file and Studio themes (S19). */
  themes?: Record<string, ThemeEntry>;
  /** The global theme, if one is chosen: a look, add-ons, or a look with add-ons on top. */
  theme?: ThemeNames | null;
  /** The add-ons this user has on every card, beside everyone's. */
  own_add_ons?: string[];
  /** Whose each such add-on is, by user id: only an administrator is told. */
  theme_people?: Record<string, string[]>;
  /** Chosen for every card, but there is no such theme any more. */
  missing_themes?: string[];
  /** Whose tangrams have an entry of their own in the card picker: the integration's options. */
  picker?: Listed;
  /** What an update changed and is kept as it was, by id: only an administrator is told. */
  newer?: { tangrams?: Record<string, NewVersion>; themes?: Record<string, NewVersion> };
  /** When Home Assistant last started, if the integration was there to see it. */
  started?: string;
  /** The integration's version: another than this frontend's after an update. */
  version?: string;
}

const RELOADED = "tangram-studio-reloaded-for";
const UPDATED = "tangram-studio-updated";

/**
 * Whether this page runs an older frontend than the integration sends snapshots for, and has not
 * yet been reloaded for that version. Its code may not know the new version's options, so it would
 * reject the new themes and tangrams; a page reloaded once that still differs takes them.
 */
export function outdated(
  sent: string | undefined,
  own: string,
  reloadedFor: string | null,
): boolean {
  return !!sent && sent !== own && reloadedFor !== sent;
}

/** What was sent, with every tangram whole, and an error for each that cannot be. */
export function wholeSnapshot(sent: Snapshot, words?: Words): Snapshot {
  const tangrams = complete(
    translated(sent.tangrams, words),
    sent.aliases,
    sent.errors,
    sent.history,
  );
  const problems = Object.entries(tangrams).flatMap(([tangram, { file, problem }]) =>
    // What could not be read is among the errors already.
    problem && !sent.errors.some((error) => error.file === file && error.message === problem)
      ? [{ file, message: problem, tangram }]
      : [],
  );
  return {
    ...sent,
    tangrams,
    errors: [...sent.errors, ...problems],
    ...(sent.newer?.tangrams && {
      newer: { ...sent.newer, tangrams: inTheirWords(sent.newer.tangrams, words) },
    }),
  };
}

type Listener = (snapshot: Snapshot) => void;
const RETRY_MS = 5000;

/** One subscription per page, shared by every card. */
class RegistryClient {
  private snapshot?: Snapshot;
  /** The last one as it was sent, for another language. */
  private sent?: Snapshot;
  private language?: string | undefined;
  private connection?: HassConnection;
  /** The version a reload was offered for on this page. */
  private offered?: string;
  private readonly listeners = new Set<Listener>();

  subscribe(hass: Hass, listener: Listener): () => void {
    this.listeners.add(listener);
    this.speak(hass);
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

  /** The library's words in the language of this `hass`, also when that changes on an open page. */
  speak(hass: Hass): void {
    const language = hass.locale?.language;
    if (language === this.language) return;
    this.language = language;
    if (this.sent) this.take(this.sent);
    // Asked for now, so they are here by the time the tangrams are.
    else void wordsIn(language);
  }

  private take(sent: Snapshot): void {
    this.sent = sent;
    const { language } = this;
    const give = (words: Words | undefined): void => {
      // Another snapshot or language came while the words did.
      if (this.sent !== sent || this.language !== language) return;
      const whole = wholeSnapshot(sent, words);
      this.snapshot = whole;
      for (const listener of [...this.listeners]) listener(whole);
    };
    const words = wordsIn(language);
    if (words instanceof Promise) void words.then(give);
    else give(words);
  }

  private async connect(connection: HassConnection): Promise<void> {
    try {
      await connection.subscribeMessage<Snapshot>(
        (snapshot) => {
          // Updated: keep drawing with what this page has, and offer to load the new frontend.
          // Never reloaded without the user asking: they may be in the middle of something.
          const sent = snapshot.version;
          if (outdated(sent, VERSION, sessionStorage.getItem(RELOADED))) {
            if (this.offered !== sent) {
              this.offered = sent;
              notify(UPDATED, `Tangram Studio was updated to ${sent}.`, "Reload", () => {
                sessionStorage.setItem(RELOADED, sent!);
                window.location.reload();
              });
            }
            if (this.snapshot) return;
          }
          this.take(snapshot);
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
