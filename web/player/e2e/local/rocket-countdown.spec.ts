// Rocket Countdown by keys (Stage MG, MG5): a new Year 1 player goes from Home's games row to a launch, pressing keys
// only, with an axe scan of each new screen. Year 1 gets the young countdown (1:30); the countdown starts on Start;
// each right answer adds fuel and brings the next question at once; when the countdown ends the rocket launches. The
// page's clock is Playwright's, so the 90 seconds pass at once. Against the development server (fake sign-in, fake API
// and its made-up registry and typed sums: src/dev/fakePlays.ts).
// Run: cd web/player && npx playwright test -c playwright.local.config.ts e2e/local/rocket-countdown.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { axe, focused, MOTIONS, missingRing, styleOf, tabWalk } from "./a11y";

async function tabTo(page: Page, name: RegExp, most = 20): Promise<void> {
  for (let k = 0; k < most && !name.test(await focused(page)); k += 1) await page.keyboard.press("Tab");
  expect(await focused(page)).toMatch(name);
  expect(await missingRing(page)).toBeNull();
}

/** The sum on screen, typed in its box (the focus starts on the question), then Enter for Check. */
async function answerSum(page: Page): Promise<string> {
  const question = page.getByRole("heading", { level: 2, name: /^What is \d+ \+ \d+\?$/u });
  await question.waitFor();
  const text = (await question.textContent()) ?? "";
  const [, a, b] = /What is (\d+) \+ (\d+)\?/u.exec(text) ?? [];
  await tabTo(page, /^INPUT /u, 6);
  await page.keyboard.type(String(Number(a) + Number(b)));
  await page.keyboard.press("Enter");
  return text;
}

for (const motion of MOTIONS) {
  test(`a Year 1 player launches the rocket in Rocket Countdown with the keyboard only (motion: ${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.clock.install();
    await page.goto(`/auth/callback?devUser=rocket-${Date.now()}`);
    await page.getByRole("heading", { name: /set up your astronaut/u }).waitFor();
    await page.keyboard.press("Tab");
    await page.keyboard.type("Rocket");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight"); // Year 1
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");

    // Home: Rocket Countdown in the games row; its one deck starts at once.
    await page.getByRole("heading", { name: /Hi, Rocket/u }).waitFor();
    await tabTo(page, /Play Rocket Countdown/u, 30);
    await page.keyboard.press("Enter");

    // Ready: Year 1's countdown is the young one; Start has the focus.
    await page.getByRole("heading", { name: "Rocket Countdown" }).waitFor();
    await expect(page.getByText("Time left: 1:30")).toBeVisible();
    expect(await focused(page)).toMatch(/^BUTTON Start the countdown$/u);
    await axe(page, "the Rocket Countdown start");
    await page.keyboard.press("Enter");

    // Three right answers: three fuel, each next question at once.
    const first = await answerSum(page);
    await expect(page.getByText("Fuel: 1", { exact: true })).toBeVisible();
    await axe(page, "a Rocket Countdown question");
    await tabWalk(page, "a Rocket Countdown question");
    expect(await answerSum(page)).not.toBe(first);
    await answerSum(page);
    await expect(page.getByText("Fuel: 3", { exact: true })).toBeVisible();

    // The countdown ends: lift-off, the focus on the heading; Home shows the best.
    await page.clock.fastForward(90_000);
    await page.getByRole("heading", { name: "Lift-off!" }).waitFor();
    expect(await focused(page)).toMatch(/Lift-off!/u);
    await expect(page.getByText("Your rocket flew above the clouds!")).toBeVisible();
    await page.getByRole("button", { name: "Play again" }).waitFor();
    await axe(page, "the Rocket Countdown lift-off");
    // The rocket flies up with a flickering flame; under reduced motion it is simply there.
    expect(await styleOf(page, ".rocket-countdown-rocket", "transition-duration")).toBe(motion === "reduce" ? "0s" : "2.5s");
    expect(await styleOf(page, ".rocket-countdown-flame", "animation-name")).toBe(motion === "reduce" ? "none" : "rocket-countdown-flicker");
    await tabTo(page, /^BUTTON Home$/u, 4);
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: /Hi, Rocket/u }).waitFor();
    await expect(page.getByText("Best: above the clouds")).toBeVisible();
  });
}
