import type { ReactiveController, ReactiveControllerHost } from "lit";
import type { Hass } from "../ha/types";

type Message = { result: unknown } | { error: string };

/** Jinja templates, rendered by Home Assistant and kept live while the element is on the page. */
export class TemplateSubscriptions implements ReactiveController {
  private readonly values = new Map<string, unknown>();
  private readonly errors = new Map<string, string>();
  private readonly active = new Map<string, Promise<(() => Promise<void> | void) | undefined>>();
  private entity: string | undefined;
  private connected = false;

  constructor(private readonly host: ReactiveControllerHost) {
    host.addController(this);
  }

  value(template: string): string {
    const value = this.errors.get(template) ?? this.values.get(template);
    return value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  }

  /** The result with its own type, or undefined while it is not known. */
  raw(template: string): unknown {
    return this.values.get(template);
  }

  error(template: string): string | undefined {
    return this.errors.get(template);
  }

  sync(hass: Hass, templates: string[], entity: string | undefined): void {
    // An element off the page still gets updates, but nothing would ever end its subscriptions.
    if (!this.connected) return;
    if (entity !== this.entity) this.stopAll();
    this.entity = entity;
    for (const template of this.active.keys()) {
      if (!templates.includes(template)) this.stop(template);
    }
    for (const template of templates) {
      if (!this.active.has(template)) this.active.set(template, this.start(hass, template, entity));
    }
  }

  hostConnected(): void {
    this.connected = true;
    this.host.requestUpdate();
  }

  hostDisconnected(): void {
    this.connected = false;
    this.stopAll();
  }

  private async start(hass: Hass, template: string, entity: string | undefined) {
    const set = (value: unknown): void => {
      if (!this.active.has(template)) return;
      const known = this.values.has(template) && !this.errors.has(template);
      if (known && Object.is(this.values.get(template), value)) return;
      this.errors.delete(template);
      this.values.set(template, value);
      this.host.requestUpdate();
    };
    const fail = (message: string): void => {
      if (!this.active.has(template)) return;
      this.errors.set(template, `Template error: ${message}`);
      this.host.requestUpdate();
    };
    try {
      return await hass.connection.subscribeMessage<Message>(
        (message) => ("error" in message ? fail(message.error) : set(message.result)),
        { type: "render_template", template, variables: { entity }, report_errors: true },
      );
    } catch (error) {
      fail((error as { message?: string }).message ?? "unknown");
      return undefined;
    }
  }

  private stop(template: string): void {
    void this.active.get(template)?.then((unsubscribe) => unsubscribe?.());
    this.active.delete(template);
    this.values.delete(template);
    this.errors.delete(template);
  }

  private stopAll(): void {
    for (const template of [...this.active.keys()]) this.stop(template);
  }
}
