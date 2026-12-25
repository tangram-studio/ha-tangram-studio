// The Studio editor's menus, as the dev scripts reach them: the menu buttons over the preview
// ("Variant: No variant"), the Look popover and the page's "More actions" menu.

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Picks `item` in the editor's menu button labelled `label`; false, with the menu closed again,
 * when it has no such item.
 */
export async function pick(page, label, item) {
  await page.locator(`tgs-editor-page ha-button[title^="${label}: "]`).click();
  const entry = page
    .locator("tgs-editor-page ha-dropdown-item")
    .filter({ hasText: new RegExp(`^\\s*${escape(item)}\\s*$`) });
  if (!(await entry.count())) {
    await page.keyboard.press("Escape");
    return false;
  }
  await entry.first().click();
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

/** Sets the preview's mode ("Light" or "Dark") in the Look popover, then closes it. */
export async function look(page, mode) {
  const popover = page.locator("tgs-editor-page .look .popover");
  await page.locator("tgs-editor-page .look > ha-button").click();
  await popover.getByRole("button", { name: mode, exact: true }).click();
  await page.keyboard.press("Escape");
  await popover.waitFor({ state: "detached" });
}

/** Tests the card, where its entities' states are made up, or goes on building it. */
export async function testing(page, on = true) {
  const button = page.locator('tgs-editor-page ha-button[aria-label="Test"]');
  if (((await button.getAttribute("aria-pressed")) === "true") !== on) await button.click();
  await page.locator("tgs-states-panel").waitFor({ state: on ? "visible" : "detached" });
}
