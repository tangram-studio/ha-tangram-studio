import type { ReactiveController, ReactiveControllerHost } from "lit";
import type { Hass } from "../ha/types";

type Message = { result: unknown } | { error: string };

/** Jinja templates, rendered by Home Assistant and kept live while the element is on the page. */
export class TemplateSubscriptions implements ReactiveController {
  private readonly values = new Map<string, string>();
  private readonly active = new Map<string, Promise<(() => Promise<void> | void) | undefined>>();
  private entity: string | undefined;

  constructor(private readonly host: ReactiveControllerHost) {
    host.addController(this);
  }

  value(template: string): string {
    return this.values.get(template) ?? "";
  }

  sync(hass: Hass, templates: string[], entity: string | undefined): void {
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
    this.host.requestUpdate();
  }

  hostDisconnected(): void {
    this.stopAll();
  }

  private async start(hass: Hass, template: string, entity: string | undefined) {
    const set = (text: string): void => {
      if (this.values.get(template) === text) return;
      this.values.set(template, text);
      this.host.requestUpdate();
    };
    try {
      return await hass.connection.subscribeMessage<Message>(
        (message) =>
          set("error" in message ? `Template error: ${message.error}` : String(message.result)),
        { type: "render_template", template, variables: { entity }, report_errors: true },
      );
    } catch (error) {
      set(`Template error: ${(error as { message?: string }).message ?? "unknown"}`);
      return undefined;
    }
  }

  private stop(template: string): void {
    void this.active.get(template)?.then((unsubscribe) => unsubscribe?.());
    this.active.delete(template);
    this.values.delete(template);
  }

  private stopAll(): void {
    for (const template of [...this.active.keys()]) this.stop(template);
  }
}
