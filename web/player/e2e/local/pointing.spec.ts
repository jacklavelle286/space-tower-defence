// Pointing with the Wii Remote (WR2; scope §4.2, §7): the fake remote's camera sees the sensor bar where the test
// points, and the app's own mapping (pointer.ts) turns that into the cursor. On each screen of the journey every
// control takes the highlight when pointed at (pointWalk), and the game is played by pointing and A: Home, a game
// placed and answered, Settings (scrolled by holding the cursor at the edge) with the sensor bar's place, then
// scrolled by Z and the stick, and a Comet Burst aimed where the remote points. Run: cd web/player && npx playwright test -c playwright.local.config.ts
import { expect, test, type Page } from "@playwright/test";
import { axe, focused } from "./a11y";
import { aim, fakeWii, pointAt, pointWalk, scrollWithZ, tap } from "./fakeWii";

/** A new player set up by the grown-up with the keyboard (a name needs typing); then Home loaded again. */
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

/** Points at the control and presses A. */
async function press(page: Page, target: ReturnType<Page["getByRole"]>): Promise<void> {
  await pointAt(page, target);
  await tap(page, "a");
}

test("by pointing: Home, a game placed and answered, then Settings and the sensor bar's place", async ({ page }) => {
  test.setTimeout(6 * 60_000);
  await fakeWii(page);
  await newPlayer(page, "Pointer");
  await pointWalk(page, "Home");

  // The challenge, by pointing: How hard? then Easy.
  await press(page, page.getByRole("button", { name: "First Contact" }));
  const howHard = page.getByRole("dialog", { name: "How hard?" });
  await howHard.waitFor();
  await pointWalk(page, "How hard?");
  await press(page, howHard.getByRole("button", { name: /Easy/u }));

  // The battle: every control and every pad takes the highlight when pointed at. Then the shop card, a pad, Ready.
  await page.getByText(/Wave 1 of/u).waitFor();
  await page.locator(".bf-canvas canvas").first().waitFor();
  await page.getByText(/Getting your game ready/u).waitFor({ state: "hidden", timeout: 60_000 });
  await page.locator(".bf-pads").waitFor();
  const pads = await pointWalk(page, "the battlefield");
  expect(pads.filter((name) => /^BUTTON Pad \d+/u.test(name)).length).toBeGreaterThan(3);
  await press(page, page.getByRole("button", { name: /^Nova/u }));
  await press(page, page.getByRole("button", { name: /^Pad \d+, empty/u }).first());
  await expect(page.getByText("100", { exact: true })).toBeVisible(); // 150 credits less one Nova
  await press(page, page.getByRole("button", { name: /^Ready/u }));
  await press(page, page.getByRole("button", { name: "Got it!" }));

  // The learning activity by pointing: Play, the answer, Check, Continue.
  const panel = page.getByRole("dialog");
  await panel.waitFor({ timeout: 120_000 });
  await pointWalk(page, "the learning panel");
  await press(page, panel.getByRole("button", { name: /Play/u }).first());
  await page.waitForTimeout(1500);
  await press(page, panel.getByRole("radio", { name: /^4: /u }));
  await press(page, panel.getByRole("button", { name: /Check/u }));
  await press(page, panel.getByRole("button", { name: /Continue/u }));

  // Save and exit, Home, Settings: the page is taller than the window, so the cursor scrolls it at the bottom edge.
  await page.getByText(/Wave 2 of/u).waitFor();
  await press(page, page.getByRole("button", { name: /Save and exit/u }));
  await page.getByRole("heading", { name: /Hi, Pointer/u }).waitFor();
  await press(page, page.getByRole("button", { name: /^Settings/u }));
  await page.getByRole("heading", { name: /settings/iu }).first().waitFor();
  await axe(page, "Settings with the sensor bar's place");
  await pointWalk(page, "Settings");
  const above = page.getByRole("radio", { name: "Above the screen" });
  await press(page, above);
  await expect(above).toBeChecked();
  await press(page, page.getByRole("radio", { name: "Below the screen" }));
  await expect(page.getByRole("radio", { name: "Below the screen" })).toBeChecked();
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem("scd-wii"))) ?? "{}")).toMatchObject({ bar: "below" });

  // Holding Z, the stick scrolls the page (owner, 2026-12-11), and the highlight stays in sight.
  await aim(page, null);
  await page.evaluate(() => window.scrollTo(0, 0));
  const scrolledTo = () => page.evaluate(() => window.scrollY);
  const inSight = () =>
    page.evaluate(() => {
      const r = document.activeElement?.getBoundingClientRect();
      return r !== undefined && r.bottom > 0 && r.top < window.innerHeight;
    });
  await scrollWithZ(page, "down");
  const down = await scrolledTo();
  expect(down).toBeGreaterThan(100);
  expect(await inSight()).toBe(true);
  await scrollWithZ(page, "up");
  expect(await scrolledTo()).toBeLessThan(down);
  expect(await inSight()).toBe(true);
});

test("by pointing: a Comet Burst aimed where the remote points; the pads stand aside while it is aimed", async ({ page }) => {
  test.setTimeout(6 * 60_000);
  await fakeWii(page);
  await page.goto("/play/local?boss=boss3&powers=all&roster=all&credits=2000");
  await page.getByText(/Wave 1 of/u).waitFor();
  await page.locator(".bf-canvas canvas").first().waitFor();
  await page.locator(".bf-pads").waitFor();
  await tap(page, "z", "a", "c"); // the next astronaut, placed; Ready

  const bar = page.getByRole("meter", { name: /health/u });
  const gotIt = page.getByRole("button", { name: "Got it!" });
  for (let k = 0; k < 40 && !(await bar.isVisible()); k += 1) {
    if (await gotIt.isVisible()) await tap(page, "a");
    await page.waitForTimeout(500);
  }
  await expect(bar).toBeVisible();
  while (await gotIt.isVisible()) {
    await tap(page, "a");
    await page.waitForTimeout(300);
  }

  const comet = page.getByRole("button", { name: /^Comet Burst, key 2/u });
  const left = async () => Number(/· (\d+) left/u.exec((await comet.getAttribute("aria-label")) ?? "")?.[1]);
  const before = await left();
  await press(page, comet);
  const drop = page.getByRole("button", { name: "Drop it here" });
  await drop.waitFor();
  expect(await focused(page)).toMatch(/Drop it here/u);

  // The cursor goes over the board, pads and all: the highlight stays on Drop it here, so A drops it there.
  const board = await page.locator(".bf-canvas canvas").first().boundingBox();
  if (board === null) throw new Error("no board");
  for (const [fx, fy] of [[0.2, 0.3], [0.5, 0.5], [0.8, 0.6]] as const) {
    await aim(page, { x: board.x + board.width * fx, y: board.y + board.height * fy });
    await page.waitForTimeout(300);
    expect(await focused(page)).toMatch(/Drop it here/u);
  }
  await tap(page, "a");
  await expect(drop).toBeHidden();
  expect(await left()).toBe(before - 1);
});
