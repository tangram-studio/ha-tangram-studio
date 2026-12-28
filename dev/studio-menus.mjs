// The Studio editor's menus, as the dev scripts reach them: the variants over the card, the
// toolbar and the page's "More actions" menu.

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Shows a variant from the list over the card, or "All" of them; false when there is none of that name. */
export async function variant(page, name) {
  const line = page.locator("tgs-editor-page .variants");
  if (name === "All") {
    const all = line.locator("ha-button.toggle");
    if (!(await all.count())) return false;
    if ((await all.getAttribute("aria-pressed")) !== "true") await all.click();
    return true;
  }
  if (!(await line.locator(".picker").count())) return false;
  await line.locator(".picker").click();
  const row = line
    .locator(".list .item .name")
    .filter({ hasText: new RegExp(`^\\s*${escape(name)}\\s*$`) });
  if (await row.count()) {
    await row.first().click();
    return true;
  }
  await page.keyboard.press("Escape");
  return false;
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
