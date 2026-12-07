// The admin by keyboard, and axe on its screens (Phase 68). Every page in the sidebar, through the development shell
// (/app-preview.html: the real pages on the fake API, no sign-in): reached by Tab and Enter from the sidebar, scanned,
// and every Tab stop checked for a visible focus ring. Then an activity, a map's editor (every tab), the Pictures tabs,
// the activity editor of each type, and a confirm dialog giving the focus back. Serious and critical findings fail.
import { expect, test, type Page } from "@playwright/test";
import { NAV } from "../../../admin/src/routes";
import { axe, focused, tabWalk } from "./a11y";

const ADMIN = "http://localhost:5174";
const APP = `${ADMIN}/app-preview.html`;

/** Waits until the page area has loaded (no "Loading…" left in it). */
async function settled(page: Page): Promise<void> {
  await page.locator("main.page").waitFor();
  await expect(page.locator("main.page")).not.toContainText("Loading…");
}

/** Maps → "Make an editable copy" of the built-in map (the fake API starts with no saved maps), by keyboard; the
 * copy's editor opens. */
async function editableCopy(page: Page): Promise<void> {
  await page.goto(`${APP}#levels`);
  await settled(page);
  await page.getByRole("button", { name: "Make an editable copy" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#levels\/./u);
  await settled(page);
  await page.getByRole("tab").first().waitFor(); // the editor holds its level: a Ctrl+S before this saves nothing
}

test("every sidebar page by keyboard: axe clean, every Tab stop shows its focus", async ({ page }) => {
  await page.goto(`${APP}#activities`);
  await settled(page);
  for (const item of NAV.flatMap((g) => g.items)) {
    // From the top of the page (a reload: Chrome starts Tab from where the focus last was), Tab to the page's link in
    // the sidebar and press Enter.
    await page.reload();
    await settled(page);
    let reached = false;
    for (let k = 0; k < 20 && !reached; k += 1) {
      await page.keyboard.press("Tab");
      reached = (await focused(page)) === `A ${item.label}`;
    }
    expect(reached, `Tab reaches "${item.label}" in the sidebar`).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${item.href}$`, "u"));
    await settled(page);
    const sidebar = page.getByRole("navigation", { name: "Admin pages" });
    await expect(sidebar.getByRole("link", { name: item.label })).toHaveAttribute("aria-current", "page");
    await axe(page, `admin: ${item.label}`);
    await tabWalk(page, `admin: ${item.label}`, 80);
  }
});

test("the Pictures tabs, an activity and a map's editor", async ({ page }) => {
  for (const tab of ["draw", "library"]) {
    await page.goto(`${APP}#pictures/${tab}`);
    await settled(page);
    await axe(page, `admin: Pictures, ${tab}`);
  }

  await page.goto(`${APP}#activities`);
  await settled(page);
  await page.locator('main.page a[href^="#activities/"]').first().click();
  await settled(page);
  await axe(page, "admin: an activity");
  await tabWalk(page, "admin: an activity", 80);

  await editableCopy(page);
  const tabs = page.getByRole("tab");
  for (const name of await tabs.allInnerTexts()) {
    await page.getByRole("tab", { name }).click();
    await axe(page, `admin: map editor, ${name} tab`);
  }
});

test("a confirm dialog gives the focus back to the button that opened it", async ({ page }) => {
  await editableCopy(page);
  await page.keyboard.press("Control+s"); // the copy is a draft map once saved, so the list offers Delete
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.goto(`${APP}#levels`);
  await settled(page);
  const remove = page.locator("main.page").getByRole("button", { name: "Delete", exact: true }).first();
  await remove.focus();
  const opener = await focused(page);
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  expect(await focused(page)).toMatch(/Cancel/u); // the safe choice first
  await axe(page, "admin: a confirm dialog");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(await focused(page)).toBe(opener);
});

test("the activity editor, each type (development page)", async ({ page }) => {
  await page.goto(`${ADMIN}/editor-preview.html`);
  const kinds = page.getByRole("navigation", { name: "Preview kinds" }).getByRole("button");
  await kinds.first().waitFor();
  for (const kind of await kinds.allInnerTexts()) {
    await kinds.getByText(kind, { exact: true }).click();
    await page.waitForTimeout(300);
    // The preview's own type switcher is not part of the admin app.
    await axe(page, `admin: activity editor, ${kind}`, { exclude: "header.top" });
  }
});
