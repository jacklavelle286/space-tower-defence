// Wii Remote twins of the keyboard journeys (WR1; scope §7, §8): the same player, screens and battle as
// keyboard.spec.ts and battle.spec.ts, played by a fake remote with a Nunchuk (fakeWii.ts) with Wii Remote mode on.
// The grown-up sets up the profile with the keyboard (a name needs typing); from Home on, only the remote. The mini
// games' twins come with their remote details in WR3. Whether Chrome plays sound when only the remote has been used is
// not shown here: Playwright's page scripts (which press the fake remote) count as a press on the page. The owner
// checks it on the television. Run: cd web/player && npx playwright test -c playwright.local.config.ts
import { expect, test, type Page } from "@playwright/test";
import { axe, focused, missingRing } from "./a11y";
import { fakeWii, moveTo, remoteWalk, tap } from "./fakeWii";

/** B closes the dialog, and the highlight goes back to the control that opened it. */
async function backTo(page: Page, dialog: ReturnType<Page["getByRole"]>, opener: RegExp): Promise<void> {
  await tap(page, "b");
  await expect(dialog).toBeHidden();
  expect(await focused(page)).toMatch(opener);
}

/** A new player set up by the grown-up with the keyboard; then Home loaded again. */
async function newPlayer(page: Page, name: string): Promise<void> {
  await page.goto(`/auth/callback?devUser=wii-${name}-${Date.now()}`);
  await page.getByRole("heading", { name: /set up your astronaut/u }).waitFor();
  await page.keyboard.press("Tab");
  await page.keyboard.type(name);
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight"); // Year 1
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: new RegExp(`Hi, ${name}`, "u") }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: new RegExp(`Hi, ${name}`, "u") }).waitFor();
}

test("by remote: Home, a two-wave game with an activity, then Saved games, My progress and Settings", async ({ page }) => {
  test.setTimeout(6 * 60_000); // the remote's moves are slower than key presses, and CI slower still
  await fakeWii(page);
  await newPlayer(page, "Remote");
  expect(await page.evaluate(() => document.documentElement.classList.contains("tv"))).toBe(true);
  await axe(page, "Home with TV sizing");
  await remoteWalk(page, "Home");

  // The school year dialog: the chosen year has the highlight; B closes it, back on Change.
  await moveTo(page, /Change/u);
  await tap(page, "a");
  const yearDialog = page.getByRole("dialog");
  await yearDialog.waitFor();
  expect(await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.checked)).toBe(true);
  await remoteWalk(page, "the school year dialog");
  await backTo(page, yearDialog, /Change/u);

  // The challenge: How hard? (Easy has the highlight); B back to the challenge; A again, then Easy.
  await moveTo(page, /First Contact/u);
  await tap(page, "a");
  const howHard = page.getByRole("dialog", { name: "How hard?" });
  await howHard.waitFor();
  expect(await focused(page)).toMatch(/Easy/u);
  await backTo(page, howHard, /First Contact/u);
  await tap(page, "a");
  await howHard.waitFor();
  await tap(page, "a");

  // The battle. Every control reachable; Z chooses the next astronaut and goes to the first empty pad; A places it.
  await page.getByText(/Wave 1 of/u).waitFor();
  // The board drawn and its pads in place (the loading line can be gone before it has even come).
  await page.locator(".bf-canvas canvas").first().waitFor();
  await page.getByText(/Getting your game ready/u).waitFor({ state: "hidden", timeout: 60_000 });
  await page.locator(".bf-pads").waitFor();
  await axe(page, "the battlefield with TV sizing");
  await remoteWalk(page, "the battlefield");
  await tap(page, "z");
  expect(await focused(page)).toMatch(/Pad \d+, empty/u);
  await tap(page, "a");
  await expect(page.getByText("100", { exact: true })).toBeVisible(); // 150 credits less one Nova
  const pad = /^BUTTON Pad \d+/u;
  expect(await focused(page)).toMatch(pad);
  expect(await missingRing(page)).toBeNull();

  // Home opens the Keys card with the remote's buttons first; B goes back to the pad.
  await tap(page, "home");
  const keys = page.getByRole("dialog", { name: "Keys" });
  await keys.waitFor();
  await expect(keys.getByRole("heading", { name: "Wii Remote" })).toBeVisible();
  await axe(page, "the Keys card with the remote's buttons");
  await backTo(page, keys, pad);

  // A chooses the astronaut on the pad (its panel shows a game tick later); 2 asks to send it home (Keep has the
  // highlight); B keeps it.
  await tap(page, "a");
  await expect(page.getByRole("button", { name: /^Send home/u })).toBeVisible();
  await tap(page, "two");
  const sendHome = page.getByRole("dialog", { name: "Send home" });
  await sendHome.waitFor();
  expect(await focused(page)).toMatch(/Keep Nova/u);
  await backTo(page, sendHome, pad);
  await tap(page, "b"); // puts the pad down
  await tap(page, "c"); // Ready

  // The new-alien card has the highlight; A goes on. + is 2x.
  await page.getByRole("button", { name: "Got it!" }).waitFor();
  expect(await focused(page)).toMatch(/Got it/u);
  await tap(page, "a");
  await tap(page, "plus");

  // The learning activity: Play first (the sound must be heard before a try counts), then the choice, Check, Continue.
  const panel = page.getByRole("dialog");
  await panel.waitFor({ timeout: 120_000 });
  await axe(page, "the learning panel with TV sizing");
  await remoteWalk(page, "the learning panel");
  await moveTo(page, /Play/u);
  await tap(page, "a");
  await page.waitForTimeout(1500);
  await moveTo(page, /^BUTTON 4: /u);
  await tap(page, "a");
  await moveTo(page, /Check/u);
  await tap(page, "a");
  await page.getByRole("button", { name: /Continue/u }).waitFor();
  expect(await focused(page)).toMatch(/Continue/u);
  await tap(page, "a");

  // Wave 2. Give up… asks first (Keep it has the highlight); B keeps the game. C starts the wave; the end screen.
  await page.getByText(/Wave 2 of/u).waitFor();
  await moveTo(page, /Give up/u);
  await tap(page, "a");
  const giveUp = page.getByRole("alertdialog");
  await giveUp.waitFor();
  expect(await focused(page)).toMatch(/Keep it/u);
  await backTo(page, giveUp, /Give up/u);
  await tap(page, "c");
  await page.getByRole("heading", { name: /complete/iu }).waitFor({ timeout: 120_000 });
  expect(await focused(page)).toMatch(/Home/u);
  await tap(page, "a");

  // Saved games, My progress and Settings: reached, scanned and walked by remote, and back Home by its button.
  for (const [name, heading] of [["Saved games", /saved games/iu], ["My progress", /progress/iu], ["Settings", /settings/iu]] as const) {
    await page.getByRole("heading", { name: /Hi, Remote/u }).waitFor();
    await moveTo(page, new RegExp(`^BUTTON ${name}`, "u"));
    await tap(page, "a");
    await page.getByRole("heading", { name: heading }).first().waitFor();
    await axe(page, `${name} with TV sizing`);
    await remoteWalk(page, name);
    if (name === "Settings") await expect(page.getByRole("status").filter({ hasText: /Wii Remote and Nunchuk connected/u })).toBeVisible();
    await moveTo(page, /^BUTTON Home/u);
    await tap(page, "a");
  }
});

/** A on any new-alien cards that are up (each holds the wave until it goes; the card's button has the highlight). */
async function dismissCards(page: Page): Promise<void> {
  const gotIt = page.getByRole("button", { name: "Got it!" });
  for (let k = 0; k < 6 && (await gotIt.isVisible()); k += 1) {
    await tap(page, "a");
    await page.waitForTimeout(300);
  }
}

test("by remote: a boss wave, the powers, aiming a Comet Burst with the + pad, and pause", async ({ page }) => {
  test.setTimeout(6 * 60_000); // the remote's moves are slower than key presses, and CI slower still
  await fakeWii(page);
  await page.goto("/play/local?boss=boss3&powers=all&roster=all&credits=2000");
  await page.getByText(/Wave 1 of/u).waitFor();
  await page.locator(".bf-canvas canvas").first().waitFor();
  await page.locator(".bf-pads").waitFor();
  await tap(page, "z", "a", "c"); // the next astronaut, placed; Ready

  const bar = page.getByRole("meter", { name: /health/u });
  for (let k = 0; k < 40 && !(await bar.isVisible()); k += 1) {
    await dismissCards(page);
    await page.waitForTimeout(500);
  }
  await expect(bar).toBeVisible();
  await dismissCards(page);

  // Frost Pulse first: it goes at once, and while the aliens are frozen the boss wave cannot end before the Comet
  // Burst (on CI's slower machines it once ended while the remote was still on its way to the second power: CI
  // 48870194285). Powers share a 3-second lockout (ruleset `sharedLockoutSeconds`), so the Comet Burst waits it out.
  const frost = page.getByRole("button", { name: /^Frost Pulse, key 1/u });
  const frostLeft = async () => Number(/· (\d+) left/u.exec((await frost.getAttribute("aria-label")) ?? "")?.[1]);
  const frostBefore = await frostLeft();
  await moveTo(page, /Frost Pulse/u);
  await tap(page, "a");
  await expect.poll(frostLeft).toBe(frostBefore - 1);
  await page.waitForTimeout(3_300);
  await dismissCards(page);

  // Comet Burst: highlighted and pressed; "Drop it here" has the highlight; the + pad moves the ring, A drops it.
  const comet = page.getByRole("button", { name: /^Comet Burst, key 2/u });
  const left = async () => Number(/· (\d+) left/u.exec((await comet.getAttribute("aria-label")) ?? "")?.[1]);
  const before = await left();
  await moveTo(page, /Comet Burst/u);
  await tap(page, "a");
  const drop = page.getByRole("button", { name: "Drop it here" });
  await drop.waitFor();
  expect(await focused(page)).toMatch(/Drop it here/u);
  expect(await missingRing(page)).toBeNull();
  await tap(page, "right", "left", "a");
  await expect(drop).toBeHidden();
  await expect.poll(left).toBe(before - 1);
  await dismissCards(page);

  // − pauses whatever has the highlight (a power button has it now); − again goes on.
  await tap(page, "minus");
  await expect(page.getByRole("button", { name: "Resume" }).first()).toBeVisible();
  await axe(page, "the paused board with TV sizing");
  await tap(page, "minus");
  await expect(page.getByRole("button", { name: "Pause" }).first()).toBeVisible();
});

test("the Settings switch: on connects the remote and turns on TV sizing; off, the remote does nothing", async ({ page }) => {
  await fakeWii(page, { on: false });
  await newPlayer(page, "Switch");
  const tv = () => page.evaluate(() => document.documentElement.classList.contains("tv"));
  expect(await tv()).toBe(false);
  await page.getByRole("button", { name: "Settings" }).click();
  const toggle = page.getByRole("checkbox", { name: "Wii Remote mode" });
  await expect(toggle).not.toBeChecked();
  await page.getByRole("button", { name: "Home" }).focus();
  await tap(page, "down");
  expect(await focused(page)).toMatch(/^BUTTON Home/u); // off: the remote moves nothing

  await toggle.click();
  expect(await tv()).toBe(true);
  await expect(page.getByRole("status").filter({ hasText: /Wii Remote and Nunchuk connected/u })).toBeVisible();
  await axe(page, "Settings with Wii Remote mode on");
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Wii Remote mode" })).toBeChecked(); // remembered on this computer
  expect(await tv()).toBe(true);

  await page.getByRole("checkbox", { name: "Wii Remote mode" }).click();
  expect(await tv()).toBe(false);
  await page.getByRole("button", { name: "Home" }).focus();
  await tap(page, "down");
  expect(await focused(page)).toMatch(/^BUTTON Home/u);
  await page.getByRole("checkbox", { name: "Wii Remote mode" }).click(); // on again: the same press moves now
  await page.getByRole("button", { name: "Home" }).focus();
  await expect(page.getByRole("status").filter({ hasText: /connected/u })).toBeVisible();
  await tap(page, "down");
  expect(await focused(page)).not.toMatch(/^BUTTON Home/u);
});
