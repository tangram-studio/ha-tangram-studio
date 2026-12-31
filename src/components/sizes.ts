/**
 * Tells several elements that a size changed, with one observer for all of them: every host reads its
 * sizes before any of them draws again. With an observer each, a host drew after its own report, so
 * the next one's reading laid the page out once more, for every card of a view.
 */
const hosts = new Map<Element, () => void>();
let observer: ResizeObserver | undefined;

function report(entries: ResizeObserverEntry[]): void {
  const told = new Set<() => void>();
  for (const { target } of entries) {
    const tell = hosts.get(target);
    if (tell) told.add(tell);
  }
  for (const tell of told) tell();
}

/** One host's watched elements: `tell` runs once after layout, however many of them changed. */
export class Sizes {
  private watched: Element[] = [];
  private readonly tell: () => void;

  constructor(tell: () => void) {
    this.tell = tell;
  }

  /** Watches these instead of the ones before; each is reported once at the start. */
  watch(elements: Element[]): void {
    this.stop();
    if (!elements.length) return;
    observer ??= new ResizeObserver(report);
    this.watched = elements;
    for (const element of elements) {
      hosts.set(element, this.tell);
      observer.observe(element);
    }
  }

  stop(): void {
    for (const element of this.watched) {
      hosts.delete(element);
      observer?.unobserve(element);
    }
    this.watched = [];
  }
}
