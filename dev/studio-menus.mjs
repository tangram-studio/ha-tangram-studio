// The Studio editor's menus, as the dev scripts reach them: the variants over the card, the
// toolbar and the page's "More actions" menu.

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Shows a variant by its button over the card, or "All" of them at once; false when there is none of
 * that name.
 */
export async function variant(page, name) {
  const button = page
    .locator("tgs-editor-page .variants button.rule")
    .filter({ hasText: new RegExp(`^\\s*${escape(name)}\\s*$`) });
  if (!(await button.count())) return false;
  await button.first().click();
  return true;
}

/** Picks `item` in the editor's "More actions" menu. */
export async function more(page, item) {
  await page.locator('tgs-editor-page ha-icon-button[title="More actions"]').click();
  await page
    .locator("tgs-editor-page ha-dropdown-item")
    .filter({ hasText: new RegExp(`^\\s*${escape(item)}\\s*$`) })
    .first()
    .click();
}

/** Shows the card in "Light" or "Dark". */
export async function look(page, mode) {
  await page
    .locator("tgs-editor-page .stage-tools")
    .getByRole("button", { name: mode, exact: true })
    .click();
}

/** Tests the card, where its entities' states are made up, or goes on building it. */
export async function testing(page, on = true) {
  const button = page.locator('tgs-editor-page ha-button[aria-label="Test"]');
  if (((await button.getAttribute("aria-pressed")) === "true") !== on) await button.click();
  await page.locator("tgs-states-panel").waitFor({ state: on ? "visible" : "detached" });
}
