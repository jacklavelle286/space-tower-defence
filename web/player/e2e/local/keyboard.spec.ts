// Keyboard-only play and axe scans (Phase 68; D5): a new player, from profile setup to a finished two-wave game,
// pressing keys only, with an axe scan of every screen on the way. Every dialog on the way opens with the focus inside
// it, closes with Esc and gives the focus back to the control that opened it; Home, the battlefield, Saved games, My
// progress and Settings are walked with Tab, every stop showing its focus. Against the development server (fake
// sign-in and API, no account). Run: cd web/player && npx playwright test -c playwright.local.config.ts
import { expect, test, type Page } from "@playwright/test";
import { axe, focused, missingRing, tabWalk } from "./a11y";

/** Esc closes the dialog, and the focus goes back to the control that opened it. */
async function escapeBackTo(page: Page, dialog: ReturnType<Page["getByRole"]>, opener: RegExp): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(await focused(page)).toMatch(opener);
}

test("a new player sets up, plays two waves and answers an activity with the keyboard only", async ({ page }) => {
  await page.goto(`/auth/callback?devUser=keys-${Date.now()}`); // the dev server's fake sign-in (managed login is AWS's)
  await page.getByRole("heading", { name: /set up your astronaut/u }).waitFor();
  await axe(page, "profile setup");

  // Name, picture, school year (YG1: Year 1, band 6 for the dev activity), Done.
  await page.keyboard.press("Tab");
  await page.keyboard.type("Keys");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Tab"); // into the school years: Reception
  await page.keyboard.press("ArrowRight"); // Year 1
  await expect(page.getByLabel("Year 1", { exact: true })).toBeChecked();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");

  await page.getByRole("heading", { name: /Hi, Keys/u }).waitFor();
  await axe(page, "Home");
  await page.keyboard.press("Tab");
  expect(await focused(page)).toMatch(/Change/u); // YG1: the school year's Change button comes first

  // The school year dialog: the chosen year has the focus; Esc closes it, back on Change.
  await page.keyboard.press("Enter");
  const yearDialog = page.getByRole("dialog");
  await yearDialog.waitFor();
  expect(await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.checked)).toBe(true);
  expect(await missingRing(page)).toBeNull();
  await axe(page, "the school year dialog");
  await escapeBackTo(page, yearDialog, /Change/u);

  await page.keyboard.press("Tab");
  expect(await focused(page)).toMatch(/First Contact/u); // LD23: the dev map's one challenge, on its map card
  await page.keyboard.press("Enter");
  // YG1: How hard? Easy has the focus. Esc goes back to the challenge; Enter opens it again.
  const howHard = page.getByRole("dialog", { name: "How hard?" });
  await howHard.waitFor();
  expect(await focused(page)).toMatch(/Easy/u);
  await axe(page, "how hard");
  await escapeBackTo(page, howHard, /First Contact/u);
  await page.keyboard.press("Enter");
  await howHard.waitFor();
  expect(await focused(page)).toMatch(/Easy/u);
  await page.keyboard.press("Enter");

  // The battle: every control shows its focus. N chooses Nova and goes to the first empty pad, Enter places.
  await page.getByText(/Wave 1 of/u).waitFor();
  await axe(page, "the battlefield (before the wave)");
  await tabWalk(page, "the battlefield");
  await page.keyboard.press("n");
  expect(await focused(page)).toMatch(/Pad \d+, empty/u);
  await page.keyboard.press("Enter");
  await expect(page.getByText("100", { exact: true })).toBeVisible(); // 150 credits less one Nova
  const pad = /^BUTTON Pad \d+/u;
  expect(await focused(page)).toMatch(pad);
  expect(await missingRing(page)).toBeNull(); // the ring round the base of a pad that holds an astronaut (owner report)

  // ? opens the Keys card (Close has the focus); Esc goes back to the pad.
  await page.keyboard.press("?");
  const keys = page.getByRole("dialog", { name: "Keys" });
  await keys.waitFor();
  expect(await focused(page)).toMatch(/Close/u);
  await axe(page, "the Keys card");
  await escapeBackTo(page, keys, pad);

  // Enter chooses the astronaut on the pad; X asks to send it home (Keep has the focus); Esc keeps it, back on the pad.
  await page.keyboard.press("Enter");
  await page.keyboard.press("x");
  const sendHome = page.getByRole("dialog", { name: "Send home" });
  await sendHome.waitFor();
  expect(await focused(page)).toMatch(/Keep Nova/u);
  await axe(page, "send home");
  await escapeBackTo(page, sendHome, pad);
  await page.keyboard.press("Escape"); // puts the pad down
  await page.keyboard.press("r");

  // The new-alien card has the focus; Enter goes on.
  await page.getByRole("button", { name: "Got it!" }).waitFor();
  expect(await focused(page)).toMatch(/Got it/u);
  await axe(page, "the new-alien card");
  await page.keyboard.press("Enter");
  await page.keyboard.press("f"); // 2x

  // The learning activity: Tab stays inside it; the keys line says what to press; 4 picks "sh", Tab to Check, Enter.
  const panel = page.getByRole("dialog");
  await panel.waitFor({ timeout: 120_000 });
  await expect(panel.getByText(/^Keys:/u)).toBeVisible();
  await axe(page, "the learning panel");
  for (let k = 0; k < 12; k += 1) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null), `Tab ${k + 1} left the panel`).toBe(true);
    expect(await missingRing(page), `Tab ${k + 1} in the panel`).toBeNull();
  }
  // Play first (the sound must be heard before a try counts, D6.5), then the choices.
  for (let k = 0; k < 4 && !/Play/u.test(await focused(page)); k += 1) await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1500);
  for (let k = 0; k < 4 && !/^BUTTON \d: /u.test(await focused(page)); k += 1) await page.keyboard.press("Tab");
  await page.keyboard.press("4");
  await page.keyboard.press("Tab");
  expect(await focused(page)).toMatch(/Check/u);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /Continue/u }).waitFor();
  expect(await focused(page)).toMatch(/Continue/u);
  await page.keyboard.press("Enter");

  // Wave 2. Give up… asks first (Keep it has the focus); Esc keeps the game, back on Give up….
  await page.getByText(/Wave 2 of/u).waitFor();
  await page.getByRole("button", { name: "Give up…" }).focus();
  await page.keyboard.press("Enter");
  const giveUp = page.getByRole("alertdialog");
  await giveUp.waitFor();
  expect(await focused(page)).toMatch(/Keep it/u);
  await axe(page, "give up?");
  await escapeBackTo(page, giveUp, /Give up/u);
  await page.keyboard.press("r");
  await page.getByRole("heading", { name: /complete/iu }).waitFor({ timeout: 120_000 });
  await axe(page, "the end screen");
  expect(await focused(page)).toMatch(/Home/u);
  await page.keyboard.press("Enter");

  // Home again, walked with Tab.
  await page.getByRole("heading", { name: /Hi, Keys/u }).waitFor();
  await tabWalk(page, "Home");

  // Saved games, My progress and Settings, by Tab and Enter: scanned and walked.
  for (const [name, heading] of [["Saved games", /saved games/iu], ["My progress", /progress/iu], ["Settings", /settings/iu]] as const) {
    await page.getByRole("heading", { name: /Hi, Keys/u }).waitFor();
    for (let k = 0; k < 12 && !(await focused(page)).includes(name); k += 1) await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: heading }).first().waitFor();
    await axe(page, name);
    await tabWalk(page, name);
    if (name === "Settings") {
      // A reset asks for its word first (the field has the focus); Esc closes it, back on its button.
      await page.getByRole("button", { name: "Clear learning stars" }).focus();
      await page.keyboard.press("Enter");
      const reset = page.getByRole("alertdialog");
      await reset.waitFor();
      expect(await focused(page)).toMatch(/^INPUT/u);
      await axe(page, "a reset dialog");
      await escapeBackTo(page, reset, /Clear learning stars/u);
    }
    await page.goBack();
  }
});
