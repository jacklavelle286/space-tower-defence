// A boss wave by keyboard, with axe on what only a wave shows (Phase 68): the boss bar, the powers tray, aiming a
// Comet Burst and the paused board. The local slice (/play/local, no account): one Queen Bubbla wave first (?boss=),
// every power charged (?powers=all). Run: cd web/player && npx playwright test -c playwright.local.config.ts
import { expect, test, type Page } from "@playwright/test";
import { axe, focused, missingRing } from "./a11y";

/** "Got it!" on any new-alien cards that are up (each holds the wave until it goes). */
async function dismissCards(page: Page): Promise<void> {
  const gotIt = page.getByRole("button", { name: "Got it!" });
  for (let k = 0; k < 6 && (await gotIt.isVisible()); k += 1) {
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
  }
}

test("a boss wave: the boss bar, the powers, aiming and pause by keys", async ({ page }) => {
  await page.goto("/play/local?boss=boss3&powers=all&roster=all&credits=2000");
  await page.getByText(/Wave 1 of/u).waitFor();
  await page.keyboard.press("n");
  await page.keyboard.press("Enter");
  await page.keyboard.press("r");

  // The boss bar is a meter named for the boss.
  const bar = page.getByRole("meter", { name: /health/u });
  for (let k = 0; k < 40 && !(await bar.isVisible()); k += 1) {
    await dismissCards(page);
    await page.waitForTimeout(500);
  }
  await expect(bar).toBeVisible();
  await dismissCards(page);
  await axe(page, "the battlefield with a boss");

  // 2: Comet Burst. The board pauses, "Drop it here" has the focus; ← → move the ring and Enter drops it.
  const comet = page.getByRole("button", { name: /^Comet Burst, key 2/u });
  const left = async () => Number(/· (\d+) left/u.exec((await comet.getAttribute("aria-label")) ?? "")?.[1]);
  const before = await left();
  await page.keyboard.press("2");
  const drop = page.getByRole("button", { name: "Drop it here" });
  await drop.waitFor();
  expect(await focused(page)).toMatch(/Drop it here/u);
  expect(await missingRing(page)).toBeNull();
  await axe(page, "aiming a Comet Burst");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(drop).toBeHidden();
  await expect(comet).toBeVisible();
  expect(await left()).toBe(before - 1);

  // 1: Frost Pulse goes at once.
  await page.keyboard.press("1");
  await dismissCards(page);

  // Space pauses when no button has the focus; the board says so; Space again goes on.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press(" ");
  await expect(page.getByRole("button", { name: "Resume" }).first()).toBeVisible(); // the HUD's and the pause card's
  await axe(page, "the paused board");
  await page.keyboard.press(" ");
  await expect(page.getByRole("button", { name: "Pause" }).first()).toBeVisible();
});
