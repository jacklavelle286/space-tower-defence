// Colony Run (PG2; scope-platform-game.md §8, §9): a Year 1 player, with Wii Remote mode on (the game's card shows only
// there, PD1), plays a level of World 1 to the airlock, once by the keyboard only and once by a fake remote with a
// Nunchuk, with an axe scan of each new screen. The astronaut really runs and jumps; then the tests' hook (development
// server only) takes it to each gate in turn, as the other games' journeys answer quickly, so a journey does not
// depend on frame timing. Each gate's question is answered in the learning panel; the last airlock finishes the play.
// Run: cd web/player && npx playwright test -c playwright.local.config.ts e2e/local/colony-run.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { COLONY_ACTIVITIES } from "../../src/dev/fakePlays";
import { axe, focused, MOTIONS, missingRing } from "./a11y";
import { fakeWii, hold, moveTo, tap } from "./fakeWii";

type Hook = { colonyRunTest?: { skipAhead(): void; heroX(): number } };

/** The right option's number key and text for a dev question, by its prompt. */
function right(prompt: string): { key: string; text: string } {
  const activity = COLONY_ACTIVITIES.find((a) => a.prompt.text === prompt)!;
  const options = (activity.activityPayload as { options: { id: string; text: string }[] }).options;
  const at = options.findIndex((o) => o.id === activity.answerSpecification.accepted[0]);
  return { key: String(at + 1), text: options[at]!.text };
}

async function newPlayer(page: Page, name: string): Promise<void> {
  await page.goto(`/auth/callback?devUser=colony-${name}-${Date.now()}`);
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
}

async function tabTo(page: Page, name: RegExp, most = 30): Promise<void> {
  for (let k = 0; k < most && !name.test(await focused(page)); k += 1) await page.keyboard.press("Tab");
  expect(await focused(page)).toMatch(name);
  expect(await missingRing(page)).toBeNull();
}

const heroX = (page: Page) => page.evaluate(() => (window as unknown as Hook).colonyRunTest!.heroX());

/** The level drawn and running (the hook is there while it runs). */
async function levelRunning(page: Page): Promise<void> {
  await page.locator(".colony-run-stage canvas").first().waitFor();
  await page.waitForFunction(() => (window as unknown as Hook).colonyRunTest !== undefined);
}

/** To the next gate (or the airlock) by the hook, and the question it opens, if a gate. */
async function skipAhead(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as Hook).colonyRunTest!.skipAhead());
}

async function gates(page: Page): Promise<number> {
  const text = (await page.locator(".colony-run-gates").textContent()) ?? "";
  return Number(/^(\d+)/u.exec(text)?.[1] ?? "0");
}

for (const motion of MOTIONS) {
  test(`a Year 1 player runs a Colony Run level to the airlock with the keyboard only (motion: ${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.addInitScript(() => localStorage.setItem("scd-wii", JSON.stringify({ enabled: true })));
    await newPlayer(page, "Runner");
    await tabTo(page, /Play Colony Run/u, 40);
    await page.keyboard.press("Enter");

    // The start screen: the six astronauts and three levels; Start has the focus.
    await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor();
    expect(await focused(page)).toBe("BUTTON Start");
    await axe(page, "Colony Run's start screen");
    await tabTo(page, /^BUTTON Nova$/u, 10);
    await page.keyboard.press("ArrowRight"); // Pip
    expect(await focused(page)).toBe("BUTTON Pip");
    await tabTo(page, /^BUTTON Start$/u, 10);
    await page.keyboard.press("Enter");

    // The level: the astronaut runs right and jumps.
    await levelRunning(page);
    await axe(page, "a Colony Run level", { exclude: "canvas" });
    // Held until it has run 3 tiles, not for a set time: CI's browsers draw few frames a second, and the level then
    // runs slower than the clock (scene.ts takes at most 100 ms a frame).
    const x0 = await heroX(page);
    await page.keyboard.down("ArrowRight");
    await page.keyboard.down("Space");
    await page.waitForTimeout(300);
    await page.keyboard.up("Space");
    await expect.poll(() => heroX(page), { timeout: 20_000 }).toBeGreaterThan(x0 + 3);
    await page.keyboard.up("ArrowRight");

    // Esc pauses; Carry on goes back.
    await page.keyboard.press("Escape");
    await page.getByRole("heading", { name: "Paused" }).waitFor();
    expect(await focused(page)).toBe("BUTTON Carry on");
    await page.keyboard.press("Enter");
    await levelRunning(page);

    // Each gate: its question in the panel, answered right by keys, then the gate opens.
    const total = await gates(page);
    expect(total).toBeGreaterThanOrEqual(4);
    for (let g = 0; g < total; g += 1) {
      await skipAhead(page);
      await expect(page.locator(".colony-run-asks")).toHaveText("Open the gate");
      const panel = page.getByRole("dialog");
      await panel.waitFor();
      if (g === 0) await axe(page, "a Colony Run gate's question", { exclude: "canvas" });
      const prompt = (await panel.getByText(/^What is \d \+ \d\?$/u).textContent()) ?? "";
      await tabTo(page, /^BUTTON \d: /u);
      await page.keyboard.press(right(prompt).key);
      await tabTo(page, /Check/u, 6);
      await page.keyboard.press("Enter");
      await tabTo(page, /Continue/u, 6);
      await page.keyboard.press("Enter");
      await levelRunning(page);
    }
    await expect(page.locator(".colony-run-gates")).toHaveText(/Every gate open/u);

    // The airlock: the play finishes, a star for each right answer.
    await skipAhead(page);
    await page.getByRole("heading", { name: "You reached the airlock!" }).waitFor();
    await expect(page.getByText(`You earned ${total} stars.`)).toBeVisible();
    await axe(page, "Colony Run's finish");
  });
}

test("a Year 1 player runs a Colony Run level to the airlock with a fake remote and Nunchuk", async ({ page }) => {
  test.setTimeout(6 * 60_000); // the remote's moves are slower than key presses
  await fakeWii(page);
  await newPlayer(page, "Remote");
  await moveTo(page, /Play Colony Run/u);
  await tap(page, "a");

  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor();
  expect(await focused(page)).toBe("BUTTON Start");
  await tap(page, "a");

  // The stick runs, A jumps (with a Nunchuk), + pauses.
  await levelRunning(page);
  const x0 = await heroX(page);
  await hold(page, ["a"], 1, 400);
  // On until it has run 3 tiles (see the keyboard journey: CI's browsers draw few frames a second).
  for (let k = 0; k < 40 && (await heroX(page)) <= x0 + 3; k += 1) await hold(page, [], 1, 500);
  expect(await heroX(page)).toBeGreaterThan(x0 + 3);
  await tap(page, "plus");
  await page.getByRole("heading", { name: "Paused" }).waitFor();
  await tap(page, "a"); // Carry on has the highlight
  await levelRunning(page);

  const total = await gates(page);
  for (let g = 0; g < total; g += 1) {
    await skipAhead(page);
    await expect(page.locator(".colony-run-asks")).toHaveText("Open the gate");
    const panel = page.getByRole("dialog");
    await panel.waitFor();
    const prompt = (await panel.getByText(/^What is \d \+ \d\?$/u).textContent()) ?? "";
    await moveTo(page, new RegExp(`^BUTTON \\d: ${right(prompt).text}$`, "u"));
    await tap(page, "a");
    await moveTo(page, /Check/u);
    await tap(page, "a");
    await moveTo(page, /Continue/u);
    await tap(page, "a");
    await levelRunning(page);
  }
  await skipAhead(page);
  await page.getByRole("heading", { name: "You reached the airlock!" }).waitFor();
  await expect(page.getByText(`You earned ${total} stars.`)).toBeVisible();
});
