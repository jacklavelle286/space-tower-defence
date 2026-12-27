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

/** UX1 (ADR-0063): the page has one <h1>, in its page header, and nothing on it names the plan (src/plainWords.test.ts
 * checks the source; this checks what is on screen, server text included). */
const PLAN_REF = /(?<![\w-])(?:[A-Z]\d+(?:\.\d+)+[a-z]?|R\d{2,3}|ADR-\d{4}|(?:LD|AB|AS|MG|YG|AM|UX)\d{1,2}|Phase \d{2,}|prompt\.md|§)(?!\w)/u;
async function plainPage(page: Page, name: string): Promise<void> {
  await expect(page.locator("main.page h1"), `${name}: one h1`).toHaveCount(1);
  await expect(page.locator("main.page .page-header h1"), `${name}: the h1 is the page header's`).toHaveCount(1);
  const text = await page.locator("main.page").innerText();
  expect(text.match(PLAN_REF)?.[0] ?? null, `${name}: no plan reference on screen`).toBeNull();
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
    await plainPage(page, item.label);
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
  await axe(page, "admin: a question");
  await tabWalk(page, "admin: a question", 80);
  await plainPage(page, "a question");

  await editableCopy(page);
  const tabs = page.getByRole("tab");
  for (const name of await tabs.allInnerTexts()) {
    await page.getByRole("tab", { name }).click();
    await axe(page, `admin: map editor, ${name} tab`);
    await plainPage(page, `map editor, ${name} tab`);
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

test("leaving a page with changes not saved asks first, by keyboard (UX1)", async ({ page }) => {
  await page.goto(`${APP}#versions`);
  await settled(page);
  await page.getByLabel("Tester code").fill("00000000-0000-4000-8000-000000000001"); // a made-up code, not a person
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const maps = page.getByRole("navigation", { name: "Admin pages" }).getByRole("link", { name: "Maps" });
  await maps.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Leave without saving?" });
  await dialog.waitFor();
  expect(await focused(page)).toMatch(/Stay on this page/u); // the safe choice first
  await axe(page, "admin: leave without saving");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/#versions$/u);
  expect(await focused(page)).toBe("A Maps");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Leave without saving" }).click();
  await expect(page).toHaveURL(/#levels$/u);
});

test("a number box can be emptied and typed into, and a click selects what is in it (UX1)", async ({ page }) => {
  // Owner, 2026-12-09: "all the number pickers when deleted go to 0 and i have to delete that zero before typing".
  await editableCopy(page);
  await page.getByRole("tab", { name: "Waves" }).click();
  const box = page.getByRole("spinbutton").first();
  await box.click();
  await page.keyboard.press("Backspace");
  await expect(box).toHaveValue("");
  await page.keyboard.type("12");
  await expect(box).toHaveValue("12");
  await page.keyboard.press("Tab");
  await expect(box).toHaveValue("12");
  await box.click(); // the click selects the 12, so typing replaces it
  await page.keyboard.type("3");
  await expect(box).toHaveValue("3");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Tab"); // left empty: the last good number comes back
  await expect(box).toHaveValue("3");
});

test("every old address lands on its new page and tab; each tab is axe clean (UX2)", async ({ page }) => {
  const moves: [string, string, string][] = [
    ["#new-activity", "#add-questions", "Write one"],
    ["#draft-questions", "#add-questions/ai", "Draft with AI"],
    ["#aliens", "#characters", "Aliens"],
    ["#bosses", "#characters/bosses", "Bosses"],
    ["#astronauts", "#characters/astronauts", "Astronauts"],
    ["#planets", "#levels", ""],
    ["", "#home", ""],
  ];
  for (const [old, now, tab] of moves) {
    await page.goto(`${APP}${old}`);
    await expect(page, `${old || "(no address)"} becomes ${now}`).toHaveURL(new RegExp(`${now}$`, "u"));
    await settled(page);
    if (tab !== "") await expect(page.locator("nav.tabs").getByRole("link", { name: tab })).toHaveAttribute("aria-current", "page");
    await axe(page, `admin: ${now}`);
    await plainPage(page, now);
  }
  // Home's picture card opens the library showing the drafts it counted.
  await page.goto(`${APP}#home`);
  await settled(page);
  await page.getByRole("link", { name: "Pictures to approve" }).click();
  await expect(page).toHaveURL(/#pictures\/library\/drafts$/u);
  await expect(page.getByLabel("Show")).toHaveValue("DRAFT");
});

test("Review and publish: every type drawn as the child sees it; the publish bar stays on screen (UX3)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${APP}#publish-drafts`);
  await settled(page);
  const cards = page.locator("ol.drafts > li");
  const count = await cards.count();
  expect(count, "the development drafts, one of each type").toBeGreaterThanOrEqual(11);
  for (let i = 0; i < count; i += 1) {
    const card = cards.nth(i);
    await expect(card.locator(".review-stage section.lp"), `card ${i + 1}: the child's panel`).toBeVisible();
    await expect(card.locator("figcaption"), `card ${i + 1}: the right answer`).toHaveText(/^Right (answer|answers|picture|number|word|spelling|order|shares|sorting|sentence): \S/u);
  }
  const bar = page.locator(".publish-bar");
  for (const at of ["top", "middle", "bottom"] as const) {
    await page.evaluate((where) => {
      const h = document.documentElement.scrollHeight;
      window.scrollTo(0, where === "top" ? 0 : where === "middle" ? h / 2 : h);
    }, at);
    const box = await bar.boundingBox();
    expect(box, `the bar at the ${at}`).not.toBeNull();
    expect(box!.y + box!.height, `the bar's bottom is on screen at the ${at}`).toBeLessThanOrEqual(800 + 1);
    expect(box!.y, `the bar's top is on screen at the ${at}`).toBeGreaterThanOrEqual(0);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "test-results/ux3-review.png" });
  await axe(page, "admin: Review and publish (UX3)");
});

test("All questions keeps its search in the address; Back from a question returns to it (UX3)", async ({ page }) => {
  await page.goto(`${APP}#activities`);
  await settled(page);
  await page.getByLabel("Search").fill("ma-91");
  await expect(page).toHaveURL(/#activities\?search=ma-91$/u);
  const rows = page.locator("table.activities tbody tr");
  const shown = await rows.count();
  expect(shown).toBeGreaterThan(0);
  await rows.first().locator("td").nth(1).click(); // the title, not the link
  await expect(page).toHaveURL(/#activities\/ma-91/u);
  await settled(page);
  await page.goBack();
  await settled(page);
  await expect(page.getByLabel("Search")).toHaveValue("ma-91");
  await expect(rows).toHaveCount(shown);
});

test("the map editor: real tabs by arrow keys, the saved chip, the problems panel by keyboard; axe clean (UX4)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await editableCopy(page);
  await expect(page.locator(".save-chip")).toHaveText(/^(Saved|Not saved)$/u);
  await page.getByRole("tab", { name: "Map" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Waves" })).toHaveAttribute("aria-selected", "true");
  expect(await focused(page)).toMatch(/Waves/u);
  await page.keyboard.press("Home");
  await expect(page.getByRole("tab", { name: "Map" })).toHaveAttribute("aria-selected", "true");
  const count = page.locator(".problems-count");
  await count.focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("complementary", { name: "Problems" });
  await expect(panel).toBeVisible();
  await page.screenshot({ path: "test-results/ux4-editor.png" });
  await axe(page, "admin: map editor with the problems panel (UX4)");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(count).toBeFocused();
});
