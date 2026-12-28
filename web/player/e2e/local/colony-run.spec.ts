// Colony Run (PG2; scope-platform-game.md §8, §9): a Year 1 player, with Wii Remote mode on (the game's card shows only
// there, PD1), plays a level of World 1 to the airlock, once by the keyboard only and once by a fake remote with a
// Nunchuk, with an axe scan of each new screen. The astronaut really runs and jumps; then the tests' hook (development
// server only) takes it to each gate in turn, as the other games' journeys answer quickly, so a journey does not
// depend on frame timing. Each gate's question is answered in the learning panel; the last airlock finishes the play.
// Run: cd web/player && npx playwright test -c playwright.local.config.ts e2e/local/colony-run.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { COLONY_ACTIVITIES } from "../../src/dev/fakePlays";
import { axe, focused, MOTIONS, missingRing } from "./a11y";
import { aim, fakeWii, hold, moveTo, reading, rumbles, shake, tap, tap2 } from "./fakeWii";
import ice1 from "../../src/games/colony-run/levels/ice-1.json" with { type: "json" };
import marsBoss from "../../src/games/colony-run/levels/mars-boss.json" with { type: "json" };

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
    players(): number;
    hero2X(): number | null;
    underPod(): number | null;
    power(who?: number): string | null;
    give(power: string | null, who?: number): void;
    lifting(): number | null;
    alienOnScreen(index: number): { x: number; y: number } | null;
    alienToLift(): number | null;
    placeAt(col: number, row: number): void;
    heroBox(): { w: number; gravity: number };
    nearTunnel(): number | null;
    secrets(): number;
    guard(who?: number): string | null;
    boss(): { shield: number; hits: number; beaten: boolean } | null;
    toShield(): boolean;
    overBoss(): void;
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

/** The start screen moves the focus to Start just after it is drawn: wait for that before pressing keys, or a fast
 * runner checks (or Tabs from) the page before the focus has moved. */
async function startFocused(page: Page): Promise<void> {
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeFocused();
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
const power = (page: Page) => page.evaluate(() => (window as unknown as Hook).colonyRunTest!.power());
const give = (page: Page, kind: string | null) => page.evaluate((k) => (window as unknown as Hook).colonyRunTest!.give(k), kind);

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

/** PG4A: beside an alien, the plasma blaster fired by `fire`, until a shot hits one (true); the blaster given again
 *  if a bump took it meanwhile. */
async function zapOne(page: Page, saw: (kind: string) => Promise<boolean>, fire: () => Promise<void>): Promise<boolean> {
  for (let tries = 0; tries < 5; tries += 1) {
    if ((await power(page)) !== "plasma") await give(page, "plasma");
    await expect.poll(() => flashing(page), { timeout: 20_000 }).toBe(false);
    await expect.poll(() => besideAlien(page), { timeout: 20_000 }).not.toBeNull();
    await fire();
    for (let k = 0; k < 25; k += 1) {
      if (await saw("zapped")) return true;
      await page.waitForTimeout(200);
    }
  }
  return false;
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
    await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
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

  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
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
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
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

  // Double jump: Space held into a jump, let go near its top, then Space again. (On a slow browser the astronaut can
  // land before the second press, which can then never double jump: tried again from the ground, up to 4 times.)
  let doubled = false;
  for (let attempt = 0; attempt < 4 && !doubled; attempt += 1) {
    await page.keyboard.down("Space");
    await expect.poll(() => saw("jumped"), { timeout: 20_000 }).toBe(true);
    await page.waitForTimeout(250);
    await page.keyboard.up("Space");
    await page.waitForTimeout(100);
    await page.keyboard.down("Space");
    doubled = await expect.poll(() => saw("doubleJumped"), { timeout: 3_000 }).toBe(true).then(() => true, () => false);
    await page.keyboard.up("Space");
    await expect.poll(() => saw("landed"), { timeout: 20_000 }).toBe(true);
    await page.waitForTimeout(300);
  }
  expect(doubled, "a double jump").toBe(true);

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
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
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
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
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

// PG4 (scope §3.3, PD6): two astronauts with two fake remotes through the bar's two slots. Player 1 chooses two players
// on the start screen (player 2 a Reception guest); both run; the gates take turns, each answered with its own player's
// remote (the other remote cannot touch the panel); the guest's answers never leave the browser; the level is finished.
test("Colony Run for two: two fake remotes, gates in turn, each answered by its own remote; the guest's answers kept out of the record", async ({ page }) => {
  test.setTimeout(8 * 60_000);
  await fakeWii(page, { second: true });
  // The play as the development backend keeps it (in this browser's storage, as the cloud would; the screen's unit
  // tests check that no guest answer is ever posted).
  type Stored = { guest?: { schoolYear: number; items: { status: string; attempts: unknown[] }[] }; items: { status: string }[] };
  const stored = () =>
    page.evaluate(() => {
      for (const key of Object.keys(localStorage)) {
        if (!key.includes("runs.")) continue;
        const state = JSON.parse(localStorage.getItem(key) ?? "{}") as { plays?: { plays?: { gameId: string }[] } };
        const play = state.plays?.plays?.find((p) => p.gameId === "colony-run");
        if (play !== undefined) return play as unknown as Stored;
      }
      return null;
    });
  await newPlayer(page, "Duo");
  await moveTo(page, /Play Colony Run/u);
  await tap(page, "a");

  // The start screen: two players, player 2's astronaut (Pip, as player 1 is Nova) and school year (Reception).
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
  await moveTo(page, /^BUTTON 2 players$/u);
  await tap(page, "a");
  await page.getByRole("heading", { name: "Player 2's astronaut" }).waitFor();
  await expect(page.getByText("Player 2 plays as a guest: their answers are not saved.")).toBeVisible();
  await axe(page, "Colony Run's start screen for two");
  await moveTo(page, /^BUTTON Start$/u);
  await tap(page, "a");
  await levelRunning(page);
  expect((await stored())?.guest?.schoolYear).toBe(0);
  expect(await page.evaluate(() => (window as unknown as Hook).colonyRunTest!.players())).toBe(2);
  await expect.poll(() => reading(page, 2), { timeout: 20_000 }).toBe(true);
  await axe(page, "a Colony Run level for two", { exclude: "canvas" });

  // Player 2 runs with the second remote's stick; player 1's astronaut is left where it was.
  const hero2X = () => page.evaluate(() => (window as unknown as Hook).colonyRunTest!.hero2X() ?? 0);
  const x1 = await heroX(page);
  const x2 = await hero2X();
  for (let k = 0; k < 40 && (await hero2X()) <= x2 + 3; k += 1) await hold(page, [], 1, 500, 2);
  expect(await hero2X()).toBeGreaterThan(x2 + 3);
  expect(Math.abs((await heroX(page)) - x1)).toBeLessThan(0.5);

  // Every gate, in turn: Nova's (player 1's remote), then Pip's (player 2's remote), and so on.
  const total = await gates(page);
  for (let g = 0; g < total; g += 1) {
    const which = g % 2 === 0 ? 1 : 2;
    await skipAhead(page);
    await expect(page.locator(".colony-run-asks")).toHaveText(`${which === 1 ? "Nova" : "Pip"}'s question: Open the gate`);
    const panel = page.getByRole("dialog");
    await panel.waitFor();
    const prompt = (await panel.getByText(/^What is \d \+ \d\?$/u).textContent()) ?? "";
    await moveTo(page, new RegExp(`^BUTTON \\d: ${right(prompt).text}$`, "u"), 60, which);
    if (which === 2) {
      // Player 1's remote cannot answer player 2's question: its moves and presses do nothing to the panel.
      const before = await focused(page);
      await tap(page, "down", "right", "a");
      expect(await focused(page)).toBe(before);
      await expect(panel.getByRole("button", { name: "Check" })).toBeVisible();
    }
    await (which === 2 ? tap2(page, "a") : tap(page, "a"));
    await moveTo(page, /Check/u, 60, which);
    await (which === 2 ? tap2(page, "a") : tap(page, "a"));
    await moveTo(page, /Continue/u, 60, which);
    await (which === 2 ? tap2(page, "a") : tap(page, "a"));
    await levelRunning(page);
  }
  expect(await rumbles(page, 2)).toBeGreaterThan(0); // player 2's gate buzzed player 2's remote
  await skipAhead(page);
  await page.getByRole("heading", { name: "You reached the airlock!" }).waitFor();
  const theirs = Math.floor(total / 2);
  await expect(page.getByText(`You earned ${total - theirs} stars.`)).toBeVisible();
  await expect(page.getByText(`Pip got ${theirs} ${theirs === 1 ? "answer" : "answers"} right.`)).toBeVisible();
  const play = (await stored())!;
  expect(play.items.filter((i) => i.status === "SUCCEEDED")).toHaveLength(total - theirs);
  expect(play.guest!.items.every((i) => i.status === "UNRESOLVED" && i.attempts.length === 0)).toBe(true);
});

// PG4A (scope §3.6): power-ups by the keyboard. A supply pod bumped from below with a jump; its capsule slides off ahead
// and is run into; the plasma blaster shows in the bar and fires on a tap of Shift, hitting an alien; then a bump
// takes the power-up and not a heart.
test("Colony Run's power-ups by keyboard: a pod bumped, its capsule taken, Shift fires the plasma blaster; a bump takes it, not a heart", async ({ page }) => {
  test.setTimeout(3 * 60_000);
  await page.addInitScript(() => localStorage.setItem("scd-wii", JSON.stringify({ enabled: true })));
  await newPlayer(page, "Blaster");
  await tabTo(page, /Play Colony Run/u, 40);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
  await page.keyboard.press("Enter");
  await levelRunning(page);
  const saw = eventLog(page);

  // Under the first pod (Level 1's holds the plasma blaster): a jump bumps it, and → runs into the capsule.
  expect(await page.evaluate(() => (window as unknown as Hook).colonyRunTest!.underPod())).toBe(0);
  await keyUntil(page, "Space", saw, "pod");
  await keyUntil(page, "ArrowRight", saw, "powerUp");
  expect(await power(page)).toBe("plasma");
  await expect(page.locator(".colony-run-power")).toContainText("Plasma blaster");
  await axe(page, "a Colony Run level with a power-up held", { exclude: "canvas" });

  // Beside an alien, facing it: Shift fires, and the ball hits it. (Tried again if the alien turned away first, or
  // walked into the astronaut and took the blaster: CI's browsers are slow.)
  expect(
    await zapOne(page, saw, async () => {
      await keyUntil(page, "ShiftLeft", saw, "fired");
    }),
  ).toBe(true);

  // Run into an alien: the power-up goes, the hearts stay.
  let lost = false;
  for (let tries = 0; tries < 20 && !(lost ||= await saw("powerLost")); tries += 1) {
    await expect.poll(() => flashing(page), { timeout: 20_000 }).toBe(false);
    let way: "left" | "right" | null = null;
    await expect.poll(async () => (way = await besideAlien(page)), { timeout: 20_000 }).not.toBeNull();
    const key = way === "left" ? "ArrowLeft" : "ArrowRight";
    await page.keyboard.down(key);
    await page.waitForTimeout(400);
    await page.keyboard.up(key);
  }
  expect(lost).toBe(true);
  expect(await power(page)).toBeNull();
  expect(await hearts(page)).toBe(3);
  await expect(page.locator(".colony-run-power")).toHaveCount(0);
});

// PG4A: power-ups by a fake remote with a Nunchuk. A pod bumped with A, its capsule taken with the stick, C fires the
// plasma blaster (and the remote buzzes for the power-up); then, given the tractor beam by the hook, an alien pointed at
// with the remote is lifted with B and thrown with C; the frost blaster fired with C freezes an alien.
test("Colony Run's power-ups by a fake remote: a pod bumped with A, C fires; the tractor beam lifts an alien pointed at with B and throws it", async ({ page }) => {
  test.setTimeout(3 * 60_000);
  await fakeWii(page);
  await newPlayer(page, "Beamer");
  await moveTo(page, /Play Colony Run/u);
  await tap(page, "a");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
  await tap(page, "a");
  await levelRunning(page);
  const saw = eventLog(page);

  expect(await page.evaluate(() => (window as unknown as Hook).colonyRunTest!.underPod())).toBe(0);
  const before = await rumbles(page);
  for (let k = 0; k < 20 && !(await saw("pod")); k += 1) await hold(page, ["a"], 0, 200);
  for (let k = 0; k < 20 && (await power(page)) === null; k += 1) await hold(page, [], 1, 150);
  expect(await power(page)).toBe("plasma");
  expect(await rumbles(page)).toBeGreaterThan(before);
  expect(
    await zapOne(page, saw, async () => {
      for (let k = 0; k < 20 && !(await saw("fired")); k += 1) await hold(page, ["c"], 0, 120);
    }),
  ).toBe(true);

  // The tractor beam: the nearest alien pointed at (aimed again each time, as it walks and the camera eases), B held a
  // moment, until it is lifted; then C throws it. (An alien that walks into the astronaut meanwhile takes the power-up,
  // as it should: given again.)
  await expect.poll(() => besideAlien(page), { timeout: 20_000 }).not.toBeNull();
  await expect
    .poll(
      async () => {
        if ((await power(page)) !== "tractor") await give(page, "tractor");
        const index = await page.evaluate(() => (window as unknown as Hook).colonyRunTest!.alienToLift());
        const at = index === null ? null : await page.evaluate((i) => (window as unknown as Hook).colonyRunTest!.alienOnScreen(i), index);
        if (at === null) return saw("lifted");
        await aim(page, at);
        await page.waitForTimeout(150);
        await hold(page, ["b"], 0, 250);
        return saw("lifted");
      },
      { timeout: 30_000, intervals: [0] },
    )
    .toBe(true);
  await aim(page, null);
  expect(await page.evaluate(() => (window as unknown as Hook).colonyRunTest!.lifting())).not.toBeNull();
  for (let k = 0; k < 20 && !(await saw("fired")); k += 1) await hold(page, ["c"], 0, 120);
  expect(await page.evaluate(() => (window as unknown as Hook).colonyRunTest!.lifting())).toBeNull();

  // The frost blaster freezes an alien: beside one, facing it, C.
  let frozen = false;
  for (let k = 0; k < 10 && !frozen; k += 1) {
    await give(page, "frost");
    await expect.poll(() => besideAlien(page), { timeout: 20_000 }).not.toBeNull();
    await hold(page, ["c"], 0, 120);
    for (let t = 0; t < 20 && !(frozen ||= await saw("zapped")); t += 1) await page.waitForTimeout(150);
  }
  expect(frozen).toBe(true);
});

const heroBox = (page: Page) => page.evaluate(() => (window as unknown as Hook).colonyRunTest!.heroBox());
const secrets = (page: Page) => page.evaluate(() => (window as unknown as Hook).colonyRunTest!.secrets());
/** Stands player 1 in open ground near Level 1's start, where nothing is overhead (and a mega suit has room). */
const toOpenGround = (page: Page) => page.evaluate(() => (window as unknown as Hook).colonyRunTest!.placeAt(3, 11));

// PG4B (scope §3.6): the moving power-ups by the keyboard, each given by the tests' hook. Shrunk, → runs through Level
// 1's tunnel into its secret room; then out on open ground, X blasts the rocket pack up, Shift dashes, Shift turns
// gravity over and Shift again brings it back, a jump in the moon boots lands with a shockwave, and the mega suit grows.
test("Colony Run's moving power-ups by keyboard: shrunk through a tunnel to a secret room, the rocket pack, a comet dash, gravity over and back, the moon boots, the mega suit", async ({ page }) => {
  test.setTimeout(3 * 60_000);
  await page.addInitScript(() => localStorage.setItem("scd-wii", JSON.stringify({ enabled: true })));
  await newPlayer(page, "Rocket");
  await tabTo(page, /Play Colony Run/u, 40);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
  await page.keyboard.press("Enter");
  await levelRunning(page);
  const saw = eventLog(page);

  await give(page, "shrink");
  await expect.poll(async () => (await heroBox(page)).w, { timeout: 20_000 }).toBeLessThan(0.5);
  await expect(page.locator(".colony-run-power")).toContainText("Shrink ray");
  expect(await page.evaluate(() => (window as unknown as Hook).colonyRunTest!.nearTunnel())).not.toBeNull();
  await keyUntil(page, "ArrowRight", saw, "secret");
  expect(await secrets(page)).toBe(1);
  await axe(page, "a Colony Run level with a secret room found", { exclude: "canvas" });

  await toOpenGround(page);
  await give(page, "rocket");
  await keyUntil(page, "KeyX", saw, "rocket");
  await give(page, "dash");
  await keyUntil(page, "ShiftLeft", saw, "dashed");
  await toOpenGround(page);
  await give(page, "gravity");
  await keyUntil(page, "ShiftLeft", saw, "flipped");
  expect((await heroBox(page)).gravity).toBe(-1);
  await keyUntil(page, "ShiftLeft", saw, "righted");
  await expect.poll(async () => (await heroBox(page)).gravity, { timeout: 20_000 }).toBe(1);
  await toOpenGround(page);
  await give(page, "boots");
  await keyUntil(page, "Space", saw, "shockwave");
  await toOpenGround(page);
  await give(page, "mega");
  await expect.poll(async () => (await heroBox(page)).w, { timeout: 20_000 }).toBeGreaterThan(2);
  // Ten seconds on, it wears off: the astronaut its own size, nothing held, and the screen says so.
  await expect.poll(() => saw("wornOff"), { timeout: 30_000 }).toBe(true);
  await expect(page.getByText("The mega suit wore off.")).toBeAttached();
  await expect(page.locator(".colony-run-power")).toHaveCount(0);
  await expect.poll(async () => (await heroBox(page)).w, { timeout: 20_000 }).toBeLessThan(1);
});

// PG4B: the moving power-ups by a fake remote with a Nunchuk: the stick runs a shrunk astronaut through the tunnel; a
// shake blasts the rocket pack; C dashes, and C turns gravity over and back; A jumps the moon boots to a shockwave.
test("Colony Run's moving power-ups by a fake remote: the stick through a tunnel, a shake for the rocket pack, C to dash and turn gravity over, A for the moon boots", async ({ page }) => {
  test.setTimeout(3 * 60_000);
  await fakeWii(page);
  await newPlayer(page, "Flipper");
  await moveTo(page, /Play Colony Run/u);
  await tap(page, "a");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
  await tap(page, "a");
  await levelRunning(page);
  const saw = eventLog(page);

  await give(page, "shrink");
  await expect.poll(async () => (await heroBox(page)).w, { timeout: 20_000 }).toBeLessThan(0.5);
  expect(await page.evaluate(() => (window as unknown as Hook).colonyRunTest!.nearTunnel())).not.toBeNull();
  for (let k = 0; k < 30 && !(await saw("secret")); k += 1) await hold(page, [], 1, 200);
  expect(await secrets(page)).toBe(1);

  await toOpenGround(page);
  await give(page, "rocket");
  for (let k = 0; k < 10 && !(await saw("rocket")); k += 1) await shake(page, 300);
  await toOpenGround(page);
  await give(page, "dash");
  for (let k = 0; k < 20 && !(await saw("dashed")); k += 1) await hold(page, ["c"], 0, 120);
  await toOpenGround(page);
  await give(page, "gravity");
  for (let k = 0; k < 20 && !(await saw("flipped")); k += 1) await hold(page, ["c"], 0, 120);
  expect((await heroBox(page)).gravity).toBe(-1);
  for (let k = 0; k < 20 && !(await saw("righted")); k += 1) await hold(page, ["c"], 0, 120);
  await expect.poll(async () => (await heroBox(page)).gravity, { timeout: 20_000 }).toBe(1);
  await toOpenGround(page);
  await give(page, "boots");
  for (let k = 0; k < 20 && !(await saw("shockwave")); k += 1) await hold(page, ["a"], 0, 250);
  expect(await power(page)).toBe("boots");
});

// PG4C (scope §3.6): the protections, each given by the tests' hook. Runs into the aliens until `kind` happens: by the
// keyboard's arrows, or by the Nunchuk's stick.
const guard = (page: Page) => page.evaluate(() => (window as unknown as Hook).colonyRunTest!.guard());
async function runIntoAliens(page: Page, done: () => Promise<boolean>, by: "keys" | "stick"): Promise<boolean> {
  for (let tries = 0; tries < 120; tries += 1) {
    let way: "left" | "right" | null = null;
    let finished = false;
    await expect.poll(async () => (finished = await done()) || (way = await besideAlien(page)) !== null, { timeout: 20_000 }).toBe(true);
    if (finished) return true;
    if (by === "stick") await hold(page, [], way === "left" ? -1 : 1, 100);
    else {
      const key = way === "left" ? "ArrowLeft" : "ArrowRight";
      await page.keyboard.down(key);
      await page.waitForTimeout(100);
      await page.keyboard.up(key);
    }
  }
  return done();
}

// PG4C by the keyboard: the star shield sends the aliens run into back to their portals and takes no hearts; the bubble
// helmet, held on top of the plasma blaster, pops at a bump and keeps the blaster and the hearts; the satellite buddy
// zaps an alien near the astronaut standing still. The bar names both things held.
test("Colony Run's protections by keyboard: the star shield rams aliens, the bubble helmet takes a bump for the blaster, the satellite buddy zaps", async ({ page }) => {
  test.setTimeout(3 * 60_000);
  await page.addInitScript(() => localStorage.setItem("scd-wii", JSON.stringify({ enabled: true })));
  await newPlayer(page, "Shield");
  await tabTo(page, /Play Colony Run/u, 40);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
  await page.keyboard.press("Enter");
  await levelRunning(page);
  const saw = eventLog(page);

  await give(page, "star");
  await expect(page.locator(".colony-run-power")).toContainText("Star shield");
  expect(await runIntoAliens(page, () => saw("rammed"), "keys")).toBe(true);
  expect(await hearts(page)).toBe(3);
  await axe(page, "a Colony Run level with a protection held", { exclude: "canvas" });

  await give(page, null);
  await give(page, "plasma");
  await give(page, "helmet");
  await expect(page.locator(".colony-run-power")).toContainText("Holding the plasma blaster and the bubble helmet");
  await expect.poll(() => flashing(page), { timeout: 20_000 }).toBe(false);
  // Straight after the pop (an alien still there bumps again once the flashing stops).
  expect(await runIntoAliens(page, async () => (await guard(page)) === null, "keys")).toBe(true);
  expect(await power(page)).toBe("plasma");
  expect(await hearts(page)).toBe(3);

  await give(page, "buddy");
  expect(await runIntoAliens(page, () => saw("buddyZap"), "keys")).toBe(true);
});

// PG4C by a fake remote with a Nunchuk: the stick runs the star shield into aliens; the helmet, given on top of the frost
// blaster, pops at a bump (and the remote buzzes); the satellite buddy zaps.
test("Colony Run's protections by a fake remote: the stick runs the star shield into aliens, the helmet pops and buzzes, the buddy zaps", async ({ page }) => {
  test.setTimeout(3 * 60_000);
  await fakeWii(page);
  await newPlayer(page, "Helmet");
  await moveTo(page, /Play Colony Run/u);
  await tap(page, "a");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
  await tap(page, "a");
  await levelRunning(page);
  const saw = eventLog(page);

  await give(page, "star");
  expect(await runIntoAliens(page, () => saw("rammed"), "stick")).toBe(true);
  expect(await hearts(page)).toBe(3);

  await give(page, null);
  await give(page, "frost");
  await give(page, "helmet");
  await expect.poll(() => guard(page), { timeout: 20_000 }).toBe("helmet");
  await expect.poll(() => flashing(page), { timeout: 20_000 }).toBe(false);
  const before = await rumbles(page);
  expect(await runIntoAliens(page, async () => (await guard(page)) === null, "stick")).toBe(true);
  expect(await power(page)).toBe("frost");
  expect(await rumbles(page)).toBeGreaterThan(before);
  expect(await saw("guardGone")).toBe(true);
  expect(await hearts(page)).toBe(3);

  await give(page, "buddy");
  await expect.poll(() => guard(page), { timeout: 20_000 }).toBe("buddy");
  expect(await runIntoAliens(page, () => saw("buddyZap"), "stick")).toBe(true);
});

// PG3 (scope §3.2): World 1's boss. In Queen Bubbla's arena, the hook stands the astronaut by each shield crystal in
// turn (the boss walks and hops meanwhile); touched with a jump or a walk, it asks its question, answered right; with
// her bubble popped, the hook drops the astronaut onto her three times; then the airlock.
// null once the play has finished (the hook goes with the level).
const bossNow = (page: Page) => page.evaluate(() => (window as unknown as Hook).colonyRunTest?.boss() ?? null);

async function shieldsDown(page: Page, jump: () => Promise<void>, walk: () => Promise<void>, answerRight: (prompt: string) => Promise<void>): Promise<void> {
  const panel = page.getByRole("dialog");
  for (let n = 0; n < 3; n += 1) {
    for (let k = 0; k < 40 && !(await panel.isVisible()); k += 1) {
      if (!(await page.evaluate(() => (window as unknown as Hook).colonyRunTest!.toShield()))) {
        await page.waitForTimeout(200);
        continue;
      }
      await jump();
      if (!(await panel.isVisible())) await walk();
    }
    await expect(page.locator(".colony-run-asks")).toHaveText("Shield crystal: answer to weaken the shield");
    if (n === 0) await axe(page, "a Colony Run shield crystal's question", { exclude: "canvas" });
    const prompt = (await panel.getByText(/^What is \d \+ \d\?$/u).textContent()) ?? "";
    await answerRight(prompt);
    await levelRunning(page);
    await expect.poll(async () => (await bossNow(page))?.shield, { timeout: 20_000 }).toBe(2 - n);
  }
}

/** Jumps on the boss until she is beaten; then the airlock (by the hook, unless the last bounce landed there). */
async function jumpsOnBoss(page: Page): Promise<void> {
  for (let k = 0; k < 30 && (await bossNow(page))?.beaten === false; k += 1) {
    await page.evaluate(() => (window as unknown as Hook).colonyRunTest?.overBoss());
    await page.waitForTimeout(700);
  }
  const now = await bossNow(page);
  if (now !== null) {
    expect(now.beaten).toBe(true);
    await expect(page.locator(".colony-run-gates")).toHaveText("The boss is beaten: run to the airlock!");
    await skipAhead(page);
  }
  await page.getByRole("heading", { name: "You reached the airlock!" }).waitFor();
}

test("Colony Run's boss by keyboard: Queen Bubbla's shield crystals answered, her bubble popped, three jumps on her, the airlock", async ({ page }) => {
  test.setTimeout(4 * 60_000);
  await page.addInitScript(() => localStorage.setItem("scd-wii", JSON.stringify({ enabled: true })));
  await newPlayer(page, "Bossy");
  await tabTo(page, /Play Colony Run/u, 40);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
  await tabTo(page, /^BUTTON Level 1: /u, 20);
  for (let k = 0; k < 3; k += 1) await page.keyboard.press("ArrowRight");
  expect(await focused(page)).toBe("BUTTON The boss: Queen Bubbla's crater");
  await tabTo(page, /^BUTTON Start$/u, 10);
  await page.keyboard.press("Enter");
  await levelRunning(page);
  await expect(page.locator(".colony-run-gates")).toHaveText("3 questions to weaken the shield");
  await axe(page, "Colony Run's boss arena", { exclude: "canvas" });

  const press = async (key: string, ms: number) => {
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
  };
  await shieldsDown(
    page,
    () => press("Space", 350),
    () => press("ArrowRight", 200),
    async (prompt) => {
      await tabTo(page, /^BUTTON \d: /u);
      await page.keyboard.press(right(prompt).key);
      await tabTo(page, /Check/u, 6);
      await page.keyboard.press("Enter");
      await tabTo(page, /Continue/u, 6);
      await page.keyboard.press("Enter");
    },
  );
  await expect(page.locator(".colony-run-gates")).toHaveText("The shield is down: jump on the boss! 3 jumps to win");
  await jumpsOnBoss(page);
  await expect(page.getByText("You earned 3 stars.")).toBeVisible();
});

test("Colony Run's boss by a fake remote: the arena chosen with the remote, A jumps to the shield crystals, the stick walks, the answers by remote", async ({ page }) => {
  test.setTimeout(6 * 60_000);
  await fakeWii(page);
  await newPlayer(page, "Queen");
  await moveTo(page, /Play Colony Run/u);
  await tap(page, "a");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
  await moveTo(page, /^BUTTON The boss: /u);
  await tap(page, "a");
  await moveTo(page, /^BUTTON Start$/u);
  await tap(page, "a");
  await levelRunning(page);
  expect(await bossNow(page)).toEqual({ shield: 3, hits: 3, beaten: false });

  await shieldsDown(
    page,
    () => hold(page, ["a"], 0, 350),
    () => hold(page, [], 1, 200),
    async (prompt) => {
      await moveTo(page, new RegExp(`^BUTTON \\d: ${right(prompt).text}$`, "u"));
      await tap(page, "a");
      await moveTo(page, /Check/u);
      await tap(page, "a");
      await moveTo(page, /Continue/u);
      await tap(page, "a");
    },
  );
  const before = await rumbles(page);
  await jumpsOnBoss(page);
  expect(await rumbles(page)).toBeGreaterThan(before);
});

// PG6 and PG7 (the owner's choice, PD30, PD31): the ice moon and Mars, each chosen on the start screen. On the ice
// moon, an icicle shaken loose over the astronaut falls on it; on Mars, a geyser throws it up; each world's boss beaten.
/** Where a level's first piece `ch` is (its column and row), from its file. */
function first(rows: readonly string[], ch: string): { col: number; row: number } {
  const row = rows.findIndex((r) => r.includes(ch));
  return { col: rows[row]!.indexOf(ch), row };
}

test("Colony Run's ice moon by keyboard: World 2 chosen, an icicle falls on the astronaut, the level finished; then Clank beaten", async ({ page }) => {
  test.setTimeout(6 * 60_000);
  await page.addInitScript(() => localStorage.setItem("scd-wii", JSON.stringify({ enabled: true })));
  await newPlayer(page, "Frosty");
  await tabTo(page, /Play Colony Run/u, 40);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
  await tabTo(page, /^BUTTON World 1: the Moon$/u, 20);
  await page.keyboard.press("ArrowRight");
  expect(await focused(page)).toBe("BUTTON World 2: the ice moon");
  await expect(page.getByRole("radio", { name: "The boss: Clank's ice rink" })).toBeVisible();
  await axe(page, "Colony Run's start, World 2 chosen", { exclude: "canvas" });
  await tabTo(page, /^BUTTON Start$/u, 10);
  await page.keyboard.press("Enter");
  await levelRunning(page);
  await expect(page.locator(".colony-run-level")).toHaveText("Level 1: Slippery steps");

  const saw = eventLog(page);
  const icicle = first(ice1.rows, "y");
  let smashed = false;
  for (let k = 0; k < 5 && !smashed; k += 1) {
    await page.evaluate(([col]) => (window as unknown as Hook).colonyRunTest!.placeAt(col!, 11), [icicle.col]);
    await page.waitForTimeout(1500);
    smashed = await saw("icicleSmashed");
  }
  expect(smashed).toBe(true);
  await finishByKeys(page);
  await expect(page.getByRole("button", { name: "Next level" })).toBeVisible();

  // Clank's arena: his armour knocked off by three questions, then three jumps on him.
  await page.getByRole("button", { name: "Play again" }).click();
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
  await page.getByRole("radio", { name: "The boss: Clank's ice rink" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await levelRunning(page);
  await expect(page.locator(".colony-run-gates")).toHaveText("3 questions to weaken the shield");
  const press = async (key: string, ms: number) => {
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
  };
  await shieldsDown(
    page,
    () => press("Space", 350),
    () => press("ArrowRight", 200),
    async (prompt) => {
      await tabTo(page, /^BUTTON \d: /u);
      await page.keyboard.press(right(prompt).key);
      await tabTo(page, /Check/u, 6);
      await page.keyboard.press("Enter");
      await tabTo(page, /Continue/u, 6);
      await page.keyboard.press("Enter");
    },
  );
  await jumpsOnBoss(page);
});

test("Colony Run's Mars by a fake remote: World 3 chosen with the remote, a geyser throws the astronaut up; the Great Glorp beaten", async ({ page }) => {
  test.setTimeout(6 * 60_000);
  await fakeWii(page);
  await newPlayer(page, "Rusty");
  await moveTo(page, /Play Colony Run/u);
  await tap(page, "a");
  await page.getByRole("heading", { name: "Choose your astronaut" }).waitFor(); await startFocused(page);
  await moveTo(page, /^BUTTON World 3: Mars$/u);
  await tap(page, "a");
  await moveTo(page, /^BUTTON The boss: The Great Glorp's volcano$/u);
  await tap(page, "a");
  await moveTo(page, /^BUTTON Start$/u);
  await tap(page, "a");
  await levelRunning(page);
  expect(await bossNow(page)).toEqual({ shield: 3, hits: 3, beaten: false });

  const saw = eventLog(page);
  const geyser = first(marsBoss.rows, "g");
  let thrown = false;
  // Up to 24 seconds: an eruption comes every 3.8 seconds of game time, which runs slower than the clock on a slow runner.
  for (let k = 0; k < 30 && !thrown; k += 1) {
    await page.evaluate(([col, row]) => (window as unknown as Hook).colonyRunTest!.placeAt(col!, row!), [geyser.col, geyser.row]);
    await page.waitForTimeout(800);
    thrown = await saw("geyser");
  }
  expect(thrown).toBe(true);

  await shieldsDown(
    page,
    () => hold(page, ["a"], 0, 350),
    () => hold(page, [], 1, 200),
    async (prompt) => {
      await moveTo(page, new RegExp(`^BUTTON \\d: ${right(prompt).text}$`, "u"));
      await tap(page, "a");
      await moveTo(page, /Check/u);
      await tap(page, "a");
      await moveTo(page, /Continue/u);
      await tap(page, "a");
    },
  );
  await jumpsOnBoss(page);
});
