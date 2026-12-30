import { html, type TemplateResult } from "lit";
import { slug } from "../studio/draft";

// The dialog of a card's editor that names a new tangram, over Home Assistant's own dialog of the
// card: what is under it stays where it is.

export interface Naming {
  name: string;
  /** Why it could not be made. */
  problem?: string;
  busy?: boolean;
}

interface Asked {
  title: string;
  /** What comes of it. */
  about: string;
  /** Names that are in use. */
  taken: readonly string[];
  naming: Naming | undefined;
  change: (naming: Naming | undefined) => void;
  create: (id: string) => void;
}

export function nameDialog(asked: Asked): TemplateResult {
  const { title, about, taken, naming, change, create } = asked;
  const id = slug(naming?.name ?? "");
  const used = taken.includes(id);
  const ready = id !== "" && !used && !naming?.busy;
  const run = () => {
    if (ready) create(id);
  };
  return html`<ha-dialog
    .open=${naming !== undefined}
    .headerTitle=${title}
    width="small"
    @opened=${(event: Event) => event.stopPropagation()}
    @closed=${(event: Event) => {
      // Not for the dialog around this one, which would close too.
      event.stopPropagation();
      if (event.target === event.currentTarget) change(undefined);
    }}
  >
    <p style="margin: 0 0 16px">${about}</p>
    <ha-input
      autofocus
      label="Name"
      .value=${naming?.name ?? ""}
      @focusin=${(event: Event) => {
        const field = event.composedPath()[0];
        // The name suggested gives way to what is typed.
        if (field instanceof HTMLInputElement) field.select();
      }}
      @input=${(event: Event) => change({ name: (event.target as HTMLInputElement).value })}
      @keydown=${(event: KeyboardEvent) => {
        if (event.key === "Enter") run();
      }}
    ></ha-input>
    <p
      role="status"
      style="margin: 8px 0 0; min-height: 1.5em; color: var(${naming?.problem || used ? "--error-color" : "--secondary-text-color"})"
    >
      ${
        naming?.problem ??
        (used
          ? `There already is a tangram called ${id}.`
          : id && id !== naming?.name
            ? `Dashboards refer to it as ${id}.`
            : "")
      }
    </p>
    <ha-dialog-footer slot="footer">
      <ha-button slot="secondaryAction" appearance="plain" @click=${() => change(undefined)}
        >Cancel</ha-button
      >
      <ha-button slot="primaryAction" ?disabled=${!ready} @click=${run}>Create</ha-button>
    </ha-dialog-footer>
  </ha-dialog>`;
}
