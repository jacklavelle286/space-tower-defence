// Wii Remote twins of the five mini-game journeys (WR3; scope §7): Mission Flashcards, Alien Match, Rocket Countdown,
// Word Lab spell, and Word Lab punctuate, each played from Home to its finish by a fake remote with a Nunchuk
// (fakeWii.ts), with Wii Remote mode on. The grown-up sets up the profile with the keyboard (a name needs typing); from
// Home on, only the remote: the stick moves the highlight (a grid's own arrows inside it, on to the next control at its
// end), A presses, and the typed answer's keypad keys are pressed one by one. Against the development server.
// Run: cd web/player && npx playwright test -c playwright.local.config.ts e2e/local/minigames-remote.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { axe, focused } from "./a11y";
import { fakeWii, lowBattery, moveTo, sleepRemote, tap } from "./fakeWii";

/** A new player of `year` (1 to 6) set up by the grown-up with the keyboard; then Home. */
async function newPlayer(page: Page, name: string, year: number): Promise<void> {
  await page.goto(`/auth/callback?devUser=wii-${name}-${Date.now()}`);
  await page.getByRole("heading", { name: /set up your astronaut/u }).waitFor();
  await page.keyboard.press("Tab");
  await page.keyboard.type(name);
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Tab");
  for (let k = 0; k < year; k += 1) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: new RegExp(`Hi, ${name}`, "u") }).waitFor();
}

/** Moves the highlight there and presses A. */
async function press(page: Page, label: RegExp): Promise<void> {
  await moveTo(page, label);
  await tap(page, "a");
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

test("by remote: Mission Flashcards, a deck chosen and every card answered", async ({ page }) => {
  test.setTimeout(5 * 60_000);
  // The right option's number for each made-up card (src/dev/fakePlays.ts FLASHCARD_ACTIVITIES; as games.spec.ts).
  const RIGHT: Record<string, string> = { "What is 2 + 3?": "2", "What is 4 + 4?": "3", "What is 6 + 1?": "3", "What is 3 + 6?": "3", "What is 5 + 5?": "3", "What is 1 + 2?": "3" };
  await fakeWii(page);
  await newPlayer(page, "Cards", 1);
  await press(page, /Play Mission Flashcards/u);
  await page.getByRole("dialog", { name: "Mission Flashcards: choose a deck" }).waitFor();
  expect(await focused(page)).toMatch(/Adding to 10/u);
  await tap(page, "a");
  for (let card = 1; card <= 6; card += 1) {
    await page.getByText(`Card ${card} of 6`).waitFor();
    const prompt = (await page.getByRole("dialog").getByText(/^What is \d \+ \d\?$/u).textContent()) ?? "";
    await press(page, new RegExp(`^BUTTON ${RIGHT[prompt]}: `, "u"));
    await press(page, /^BUTTON Check$/u);
    await page.getByRole("button", { name: "Continue" }).waitFor();
    if (card === 1) await axe(page, "a flashcard answered by remote");
    await press(page, /^BUTTON Continue/u);
  }
  await page.getByRole("heading", { name: "Deck finished!" }).waitFor();
  await expect(page.getByText("You got 6 cards right.")).toBeVisible();
  await press(page, /^BUTTON Home$/u);
  await expect(page.getByText("Best: 6 right")).toBeVisible();
});

test("by remote: Alien Match, every card looked at, then every pair found; the stick leaves the grid at its end", async ({ page }) => {
  test.setTimeout(8 * 60_000);
  const ANSWER: Record<string, string> = { "What is 2 + 3?": "5", "What is 4 + 4?": "8", "What is 6 + 1?": "7", "What is 3 + 6?": "9", "What is 5 + 5?": "10", "What is 1 + 2?": "3" };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fakeWii(page);
  await newPlayer(page, "Pairs", 1);
  await press(page, /Play Alien Match/u);
  await page.getByText("0 of 6 pairs found · Tries: 0").waitFor();
  const card = (n: number) => new RegExp(`^BUTTON Card ${n},`, "u");
  const said: string[] = [];
  for (let i = 1; i <= 12; i += 1) {
    await press(page, card(i));
    said.push(await focused(page));
  }
  await axe(page, "Alien Match by remote");
  for (const [at, label] of said.entries()) {
    if ((await page.getByRole("button", { name: /^Card \d+,/u }).count()) === 0) break; // the last pair finished it
    const question = /question: (.*)$/u.exec(label)?.[1];
    if (question === undefined) continue;
    const answer = said.findIndex((l) => new RegExp(`, (answer|pair found): ${escape(ANSWER[question] ?? "?")}$`, "u").test(l));
    expect(answer, `${question} in ${said.join(" | ")}`).toBeGreaterThanOrEqual(0);
    await moveTo(page, card(at + 1));
    if ((await focused(page)).includes("pair found")) continue;
    await tap(page, "a");
    await press(page, card(answer + 1));
  }
  await page.getByRole("heading", { name: "All pairs found!" }).waitFor();
  await press(page, /^BUTTON Home$/u);
  await expect(page.getByText("Best: 6 pairs")).toBeVisible();
});

test("by remote: Rocket Countdown, each sum answered on the keypad, then lift-off", async ({ page }) => {
  test.setTimeout(5 * 60_000);
  await page.clock.install();
  await fakeWii(page);
  await newPlayer(page, "Rocket", 1);
  await press(page, /Play Rocket Countdown/u);
  await page.getByRole("heading", { name: "Rocket Countdown" }).waitFor();
  await press(page, /^BUTTON Start the countdown$/u);
  for (let n = 1; n <= 3; n += 1) {
    const question = page.getByRole("heading", { level: 2, name: /^What is \d+ \+ \d+\?$/u });
    await question.waitFor();
    const [, a, b] = /What is (\d+) \+ (\d+)\?/u.exec((await question.textContent()) ?? "") ?? [];
    for (const digit of String(Number(a) + Number(b))) await press(page, new RegExp(`^BUTTON ${digit}$`, "u"));
    if (n === 1) await axe(page, "a Rocket Countdown sum on the keypad");
    await press(page, /^BUTTON Check$/u);
    await expect(page.getByText(`Fuel: ${n}`, { exact: true })).toBeVisible();
  }
  await page.clock.fastForward(90_000);
  await page.getByRole("heading", { name: "Lift-off!" }).waitFor();
  await page.getByRole("button", { name: "Play again" }).waitFor();
  await press(page, /^BUTTON Home$/u);
  await expect(page.getByText("Best: above the clouds")).toBeVisible();
});

test("by remote: Word Lab, every word spelled by catching its letters", async ({ page }) => {
  test.setTimeout(6 * 60_000);
  const TILES: Record<string, string[]> = { "a cat": ["c", "a", "t"], "a dog": ["d", "o", "g"], "a fish": ["f", "i", "sh"], "the moon": ["m", "o", "o", "n"], "a hat": ["h", "a", "t"], "a fox": ["f", "o", "x"] };
  await page.emulateMedia({ reducedMotion: "reduce" }); // the letters stand still
  await fakeWii(page);
  await newPlayer(page, "Words", 1);
  await press(page, /Play Word Lab/u);
  for (let n = 1; n <= 6; n += 1) {
    await page.getByText(`Word ${n} of 6`).waitFor();
    const alt = (await page.locator(".word-lab-cue img").getAttribute("alt")) ?? "";
    for (const t of TILES[alt] ?? []) await press(page, new RegExp(`^BUTTON Letter alien: ${t}$`, "u"));
    await page.getByText(/^You spelled /u).waitFor();
    if (n === 1) await axe(page, "a Word Lab word by remote");
    await press(page, /^BUTTON Next word$/u);
  }
  await page.getByRole("heading", { name: "Word Lab finished!" }).waitFor();
  await expect(page.getByText("You got 6 words right.")).toBeVisible();
});

test("by remote: Word Lab punctuate, each mark put in a gap from the marks; a wrong one taken out", async ({ page }) => {
  test.setTimeout(8 * 60_000);
  /** The right marks of each made-up sentence, by its first words: [word number, the mark's name] (as word-lab-punctuate.spec.ts). */
  const MARKS: Record<string, [number, string][]> = {
    "We packed eggs": [[3, "comma"], [6, "full stop"]],
    "Where is the": [[4, "question mark"]],
    "Later that day": [[3, "comma"]],
    "What a big": [[4, "exclamation mark"]],
    "The aliens landed": [[3, "full stop"]],
    "Pip found a": [[4, "comma"], [6, "comma"], [9, "full stop"]],
  };
  await fakeWii(page);
  await newPlayer(page, "Marks", 3);
  await press(page, /Play Word Lab/u);
  await page.getByRole("dialog", { name: "Word Lab: choose a deck" }).waitFor();
  await press(page, /Full stops and commas/u);
  for (let n = 1; n <= 6; n += 1) {
    await page.getByText(`Sentence ${n} of 6`).waitFor();
    const shown = await page.locator(".lp-sentence .lp-word").allTextContents();
    const marks = MARKS[shown.slice(0, 3).join(" ")] ?? [];
    const put = async (word: number, mark: string) => {
      await press(page, new RegExp(`^BUTTON Gap after ${escape(shown[word - 1] ?? "")}[,:]`, "u")); // A on a gap: to the marks
      await press(page, new RegExp(`^BUTTON Put in a ${mark}$`, "u")); // and back to the gap
      expect(await focused(page)).toMatch(new RegExp(`^BUTTON Gap after ${escape(shown[word - 1] ?? "")}: ${mark}$`, "u"));
    };
    if (n === 1) {
      // A wrong mark first, taken out again with Take it out.
      await put(2, "comma");
      await press(page, new RegExp(`^BUTTON Gap after ${escape(shown[1] ?? "")}:`, "u"));
      await press(page, /^BUTTON Take it out$/u);
      expect(await focused(page)).toMatch(new RegExp(`^BUTTON Gap after ${escape(shown[1] ?? "")}, empty$`, "u"));
      await axe(page, "a Word Lab sentence by remote");
    }
    for (const [word, mark] of marks) await put(word, mark);
    await press(page, /^BUTTON Check$/u); // the stick leaves the gaps for Check
    await page.getByText("You got it!").waitFor();
    await press(page, /^BUTTON Continue/u);
  }
  await page.getByRole("heading", { name: "Word Lab finished!" }).waitFor();
  await expect(page.getByText("You got 6 sentences right.")).toBeVisible();
});

test("by remote: the sign says when the remote falls asleep, and goes when it wakes; and when its batteries run low", async ({ page }) => {
  test.setTimeout(2 * 60_000);
  await fakeWii(page);
  await newPlayer(page, "Sleepy", 1);
  const sign = page.locator(".wii-sign");
  await expect(sign).toBeHidden();
  await moveTo(page, /Play Mission Flashcards/u); // the remote in use
  await sleepRemote(page, true);
  await expect(sign).toHaveText("The Wii Remote is asleep. Press a button on it to wake it.", { timeout: 10_000 });
  await axe(page, "Home with the remote's sign");
  await sleepRemote(page, false);
  await expect(sign).toBeHidden({ timeout: 10_000 });
  await lowBattery(page, true);
  await expect(sign).toHaveText("The Wii Remote's batteries are nearly empty. Put new ones in soon.", { timeout: 10_000 });
  await lowBattery(page, false);
  await expect(sign).toBeHidden({ timeout: 10_000 });
});
