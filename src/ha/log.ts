/**
 * Writes each render error to the browser console once, so it can be found without the card in
 * view and read by tools that collect console output. The same message is not repeated while the
 * page stays open, whichever part found it.
 */
const said = new Set<string>();

export function logProblems(problems: readonly string[]): void {
  for (const problem of problems) {
    if (said.has(problem)) continue;
    said.add(problem);
    console.error(`Tangram Studio: ${problem}`);
  }
}
