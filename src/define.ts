/**
 * Defines an element, unless the page has it already: a tab that was open before an update holds the
 * last version's, and Home Assistant loads the new one into it. A second definition is an error that
 * would stop all that comes after it; so that tab goes on with what it has until it is loaded again.
 */
export function define(tag: string, element: CustomElementConstructor): void {
  if (!customElements.get(tag)) customElements.define(tag, element);
}
