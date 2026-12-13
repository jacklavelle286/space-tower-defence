// Colony Run (PG2; scope-platform-game.md §8, §9): a Year 1 player, with Wii Remote mode on (the game's card shows only
// there, PD1), plays a level of World 1 to the airlock, once by the keyboard only and once by a fake remote with a
// Nunchuk, with an axe scan of each new screen. The astronaut really runs and jumps; then the tests' hook (development
// server only) takes it to each gate in turn, as the other games' journeys answer quickly, so a journey does not
// depend on frame timing. Each gate's question is answered in the learning panel; the last airlock finishes the play.
// Run: cd web/player && npx playwright test -c playwright.local.config.ts e2e/local/colony-run.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { COLONY_ACTIVITIES } from "../../src/dev/fakePlays";
import { axe, focused, MOTIONS, missingRing } from "./a11y";
import { aim, fakeWii, hold, moveTo, rumbles, shake, tap } from "./fakeWii";

type Hook = {
  colonyRunTest?: {
    skipAhead(): void;
    heroX(): number;
    heroVx(): number;
    topSpeed(): number;
    hearts(): number;
    besideAlien(): "left" | "right" | null;
    flashing(): boolean;
    seen(): string[];
    nearCrystal(): number | null;
    crystalOnScreen(index: number): { x: number; y: number } | null;
  };
};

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
const topSpeed = (page: Page) => page.evaluate(() => (window as unknown as Hook).colonyRunTest!.topSpeed());
const hearts = (page: Page) => page.evaluate(() => (window as unknown as Hook).colonyRunTest!.hearts());
const besideAlien = (page: Page) => page.evaluate(() => (window as unknown as Hook).colonyRunTest!.besideAlien());
const flashing = (page: Page) => page.evaluate(() => (window as unknown as Hook).colonyRunTest!.flashing());

/** What the level has done in this test (PG2A's moves are told apart by it): `saw(kind)` is true once the level has
 *  done `kind` since the last time `saw` found one, and uses that one up, so waiting twice needs it twice. */
function eventLog(page: Page) {
  const all: string[] = [];
  return async (kind: string) => {
    all.push(...(await page.evaluate(() => (window as unknown as Hook).colonyRunTest!.seen())));
    const at = all.indexOf(kind);
    if (at < 0) return false;
    all.splice(0, at + 1);
    return true;
  };
}

/** The top running speed (feel.ts), and a sprint's is 1.6 times it: a little past the run counts. */
const RUN_SPEED = 5.5;

/** Holds a key until the level has done `kind`, so a press is never lost between two of a slow browser's frames. */
async function keyUntil(page: Page, key: string, saw: (kind: string) => Promise<boolean>, kind: string): Promise<void> {
  await page.keyboard.down(key);
  await expect.poll(() => saw(kind), { timeout: 20_000 }).toBe(true);
  await page.keyboard.up(key);
}

/** Answers every gate right by keys, then the airlock. */
async function finishByKeys(page: Page): Promise<number> {
  const total = await gates(page);
  for (let g = 0; g < total; g += 1) {
    await skipAhead(page);
    const panel = page.getByRole("dialog");
    await panel.waitFor();
    const prompt = (await panel.getByText(/^What is \d \+ \d\?$/u).textContent()) ?? "";
    await tabTo(page, /^BUTTON \d: /u);
    await page.keyboard.press(right(prompt).key);
    await tabTo(page, /Check/u, 6);
    await page.keyboard.press("Enter");
    await tabTo(page, /Continue/u, 6);
    await page.keyboard.press("Enter");
    await levelRunning(page);
  }
  await skipAhead(page);
  await page.getByRole("heading", { name: "You reached the airlock!" }).waitFor();
  return total;
}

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

// PG2A (scope §3.5): the new moves by keys, every heart lost once (back at the beacon with three), and the level
// still finished. Each move is told by what the level did (the hook's log), not by frame timing.
test("Colony Run's moves and hearts by keyboard: sprint, double jump, spin, zoom down; out of hearts; the level finished", async ({ page }) => {
  test.setTimeout(4 * 60_000);
  await page.addInitScript(() => localStorage.setItem("scd-wii", JSON.stringify({ enabled: true })));
  await newPlayer(page, "Hearts");
  await tabTo(page, /Play Colony Run/u, 40);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor();
  await page.keyboard.press("Enter");
  await levelRunning(page);
  await expect(page.locator(".colony-run-hearts")).toContainText("3 hearts");
  await axe(page, "a Colony Run level with its hearts", { exclude: "canvas" });
  const saw = eventLog(page);

  // Sprint: Shift held with →, faster than the run.
  await topSpeed(page);
  await page.keyboard.down("ShiftLeft");
  await page.keyboard.down("ArrowRight");
  await expect.poll(() => topSpeed(page), { timeout: 20_000 }).toBeGreaterThan(RUN_SPEED * 1.2);
  await page.keyboard.up("ArrowRight");
  await page.keyboard.up("ShiftLeft");

  // Double jump: Space held into a jump, let go near its top, then Space again.
  await page.keyboard.down("Space");
  await expect.poll(() => saw("jumped"), { timeout: 20_000 }).toBe(true);
  await page.waitForTimeout(250);
  await page.keyboard.up("Space");
  await page.waitForTimeout(100);
  await keyUntil(page, "Space", saw, "doubleJumped");
  await expect.poll(() => saw("landed"), { timeout: 20_000 }).toBe(true);

  // Spin: X.
  await keyUntil(page, "KeyX", saw, "spun");

  // Zoom down: a held jump, then ↓ in the air; it lands.
  await page.keyboard.down("Space");
  await expect.poll(() => saw("jumped"), { timeout: 20_000 }).toBe(true);
  await keyUntil(page, "ArrowDown", saw, "pound");
  await page.keyboard.up("Space");
  await expect.poll(() => saw("pounded"), { timeout: 20_000 }).toBe(true);

  // Every heart lost once: run into an alien three times. Back at the beacon (or the start) with three.
  // (Placed beside one again until a heart goes: just after a bump nothing hurts for a moment.)
  let out = false;
  for (let lost = 1; lost <= 3; lost += 1) {
    for (let tries = 0; tries < 20 && (lost < 3 ? (await hearts(page)) > 3 - lost : !(out ||= await saw("outOfHearts"))); tries += 1) {
      await expect.poll(() => flashing(page), { timeout: 20_000 }).toBe(false);
      // (An alien landed on after a bump is away for a while: asked again until it is back.)
      let way: "left" | "right" | null = null;
      await expect.poll(async () => (way = await besideAlien(page)), { timeout: 20_000 }).not.toBeNull();
      const key = way === "left" ? "ArrowLeft" : "ArrowRight";
      await page.keyboard.down(key);
      await page.waitForTimeout(400);
      await page.keyboard.up(key);
    }
    if (lost < 3) await expect(page.locator(".colony-run-hearts")).toContainText(`${3 - lost} ${3 - lost === 1 ? "heart" : "hearts"}`);
  }
  // Back with three (world.test.ts checks the three; here an alien by the beacon may already have taken some).
  expect(out).toBe(true);
  expect(await hearts(page)).toBeGreaterThan(0);

  // And the level still ends: every gate, then the airlock.
  const total = await finishByKeys(page);
  await expect(page.getByText(`You earned ${total} stars.`)).toBeVisible();
});

test("Colony Run's moves by a fake remote and Nunchuk: C sprints, A twice, a shake spins, Z zooms down; a bump rumbles", async ({ page }) => {
  test.setTimeout(4 * 60_000);
  await fakeWii(page);
  await newPlayer(page, "Shaker");
  await moveTo(page, /Play Colony Run/u);
  await tap(page, "a");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor();
  await tap(page, "a");
  await levelRunning(page);
  const saw = eventLog(page);

  // C held with the stick right: a sprint, read while it is held (the step at column 10 stops it before any alien).
  await topSpeed(page);
  const sprinting = hold(page, ["c"], 1, 3000);
  await expect.poll(() => topSpeed(page), { timeout: 20_000 }).toBeGreaterThan(RUN_SPEED * 1.2);
  await sprinting;

  // A held into a jump, then A again in the air.
  await hold(page, ["a"], 0, 300);
  await hold(page, ["a"], 0, 200);
  await expect.poll(() => saw("doubleJumped"), { timeout: 20_000 }).toBe(true);
  await expect.poll(() => saw("landed"), { timeout: 20_000 }).toBe(true);

  // A shake spins.
  await shake(page, 300);
  await expect.poll(() => saw("spun"), { timeout: 20_000 }).toBe(true);

  // A held jump, then Z held in the air: a zoom down.
  await hold(page, ["a"], 0, 250);
  await hold(page, ["z"], 0, 300);
  await expect.poll(() => saw("pound"), { timeout: 20_000 }).toBe(true);
  await expect.poll(() => saw("pounded"), { timeout: 20_000 }).toBe(true);

  // Into an alien: a heart lost, and the remote buzzes.
  const before = await rumbles(page);
  // (The spin above may have sent the nearest alien away for a while: asked again until it is back.)
  let way: "left" | "right" | null = null;
  await expect.poll(async () => (way = await besideAlien(page)), { timeout: 20_000 }).not.toBeNull();
  // Short runs until the bump, so it does not run into the alien again.
  let bumped = false;
  for (let k = 0; k < 40 && !(bumped ||= await saw("bump")); k += 1) await hold(page, [], way === "left" ? -1 : 1, 150);
  expect(bumped).toBe(true);
  expect(await hearts(page)).toBe(2);
  expect(await rumbles(page)).toBeGreaterThan(before);
});

// PG2B (scope §3.5): a crystal pointed at with the remote and pulled in with B, then its question, answered by the
// remote. The hook stands the astronaut a few tiles from the crystal, as a child would get there by running.
test("Colony Run: a crystal pointed at with a fake remote and pulled in with B asks its question", async ({ page }) => {
  test.setTimeout(3 * 60_000);
  await fakeWii(page);
  await newPlayer(page, "Grabber");
  await moveTo(page, /Play Colony Run/u);
  await tap(page, "a");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor();
  await tap(page, "a");
  await levelRunning(page);
  const saw = eventLog(page);

  const index = await page.evaluate(() => (window as unknown as Hook).colonyRunTest!.nearCrystal());
  expect(index).not.toBeNull();
  // Pointed at (aimed again each time, as it bobs and the camera eases), then B held a moment, until it is pulled in.
  await expect
    .poll(
      async () => {
        const at = await page.evaluate((i) => (window as unknown as Hook).colonyRunTest?.crystalOnScreen(i) ?? null, index!);
        if (at === null) return saw("grab");
        await aim(page, at);
        await page.waitForTimeout(150);
        await hold(page, ["b"], 0, 250);
        return saw("grab");
      },
      { timeout: 30_000, intervals: [0] },
    )
    .toBe(true);
  await aim(page, null);
  await expect(page.locator(".colony-run-asks")).toHaveText("Star crystal: a bonus question");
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
  await expect(page.locator(".colony-run-stars")).toHaveText(/1 star/u);
});
