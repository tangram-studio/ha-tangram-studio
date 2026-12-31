import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Stands in for the browser's: `report` says that these changed, all in one call. */
class Observer {
  static made: Observer[] = [];
  readonly seen = new Set<unknown>();
  private readonly tell: (entries: { target: unknown }[]) => void;
  constructor(tell: (entries: { target: unknown }[]) => void) {
    this.tell = tell;
    Observer.made.push(this);
  }
  observe(target: unknown): void {
    this.seen.add(target);
  }
  unobserve(target: unknown): void {
    this.seen.delete(target);
  }
  report(...targets: unknown[]): void {
    this.tell(targets.map((target) => ({ target })));
  }
}

const element = () => ({}) as Element;

describe("the sizes of several elements", () => {
  beforeEach(() => {
    Observer.made = [];
    vi.resetModules();
    vi.stubGlobal("ResizeObserver", Observer);
  });
  afterEach(() => void vi.unstubAllGlobals());

  it("are read by every host before any of them draws again", async () => {
    const { Sizes } = await import("./sizes");
    const log: string[] = [];
    const host = (name: string) =>
      new Sizes(() => {
        log.push(`${name} reads`);
        void Promise.resolve().then(() => log.push(`${name} draws`));
      });
    const [a, b] = [element(), element()];
    host("one").watch([a]);
    host("two").watch([b]);
    expect(Observer.made).toHaveLength(1);
    Observer.made[0]!.report(a, b);
    await Promise.resolve();
    expect(log).toEqual(["one reads", "two reads", "one draws", "two draws"]);
  });

  it("are told once, however many of a host's elements changed", async () => {
    const { Sizes } = await import("./sizes");
    const tell = vi.fn();
    const [a, b] = [element(), element()];
    new Sizes(tell).watch([a, b]);
    Observer.made[0]!.report(a, b);
    expect(tell).toHaveBeenCalledTimes(1);
  });

  it("are no longer watched once others are, or once it stops", async () => {
    const { Sizes } = await import("./sizes");
    const tell = vi.fn();
    const sizes = new Sizes(tell);
    const [a, b] = [element(), element()];
    sizes.watch([a]);
    sizes.watch([b]);
    const [observer] = Observer.made;
    expect([...observer!.seen]).toEqual([b]);
    observer!.report(a);
    sizes.stop();
    observer!.report(b);
    expect(observer!.seen.size).toBe(0);
    expect(tell).not.toHaveBeenCalled();
  });
});
