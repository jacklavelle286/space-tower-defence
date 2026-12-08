// Word Lab, punctuate it, by keys (Stage MG, MG7): a new Year 3 player chooses the punctuate deck from Home's games
// row and puts the marks in six sentences, pressing keys only, with an axe scan of each new screen. A gap is reached
// with Tab (one tab stop) and the arrow keys; a mark is typed (". , ? !") or chosen from the marks with Enter; the first
// sentence is missed once (the marks stay), then put right with Backspace and the right mark. Played twice, the second
// time with reduced motion asked for (MG8). Then a Year 4 player plays the fix deck, sentences and word questions mixed
// (MG8). Against the development server (fake sign-in, fake API and its made-up registry and sentences:
// src/dev/fakePlays.ts PUNCTUATE_ACTIVITIES and FIX_ACTIVITIES).
// Run: cd web/player && npx playwright test -c playwright.local.config.ts e2e/local/word-lab-punctuate.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { axe, focused, MOTIONS, missingRing, tabWalk } from "./a11y";

/** The right marks of each made-up sentence, by its first words: [word number, the key that types the mark]. */
const MARKS: Record<string, [number, string][]> = {
  "We packed eggs": [[3, ","], [6, "."]],
  "Where is the": [[4, "?"]],
  "Later that day": [[3, ","]],
  "What a big": [[4, "!"]],
  "The aliens landed": [[3, "."]],
  "Pip found a": [[4, ","], [6, ","], [9, "."]],
};

/** The right option's number key for each made-up word question in the fix deck (FIX_ACTIVITIES; options in order). */
const RIGHT_KEY: Record<string, string> = {
  "Which word fits? ___ alien waved.": "2",
  "Which word is the verb? The robot zoomed away.": "2",
  "Which word fits? We hid ___ the meteor hit.": "1",
};

async function tabTo(page: Page, name: RegExp, most = 20): Promise<void> {
  for (let k = 0; k < most && !name.test(await focused(page)); k += 1) await page.keyboard.press("Tab");
  expect(await focused(page)).toMatch(name);
  expect(await missingRing(page)).toBeNull();
}

/** The sentence's words, as shown. */
async function words(page: Page): Promise<string[]> {
  return page.locator(".lp-sentence .lp-word").allTextContents();
}

/** Move to the gap after word `n` (from 1) with the arrow keys, from wherever the gaps' tab stop is. */
async function toGap(page: Page, shown: string[], n: number): Promise<void> {
  await tabTo(page, /^BUTTON Gap after /u);
  await page.keyboard.press("Home");
  const word = shown[n - 1] ?? "";
  for (let k = 0; k < 16 && !(await focused(page)).startsWith(`BUTTON Gap after ${word}`); k += 1) await page.keyboard.press("ArrowRight");
  expect(await focused(page)).toMatch(new RegExp(`^BUTTON Gap after ${word}[,:]`, "u"));
}

async function check(page: Page): Promise<void> {
  await tabTo(page, /^BUTTON Check$/u, 12);
  await page.keyboard.press("Enter");
}

for (const motion of MOTIONS) {
  test(`a Year 3 player punctuates every sentence in Word Lab with the keyboard only (motion: ${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto(`/auth/callback?devUser=marks-${Date.now()}`);
    await page.getByRole("heading", { name: /set up your astronaut/u }).waitFor();
    await page.keyboard.press("Tab");
    await page.keyboard.type("Marks");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Tab");
    for (let k = 0; k < 3; k += 1) await page.keyboard.press("ArrowRight"); // Year 3
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");

    await page.getByRole("heading", { name: /Hi, Marks/u }).waitFor();
    await tabTo(page, /Play Word Lab/u, 30);
    await page.keyboard.press("Enter");

    // Three decks for Year 3: spell it, punctuate it, fix it.
    const chooser = page.getByRole("dialog", { name: "Word Lab: choose a deck" });
    await chooser.waitFor();
    expect(await focused(page)).toMatch(/Build words/u);
    await tabTo(page, /Full stops and commas/u, 3);
    await page.keyboard.press("Enter");
    await expect(chooser).toBeHidden();

    // The game's own heading (Home's game card and the chooser also say "Word Lab").
    await page.getByRole("heading", { name: "Word Lab", level: 1, exact: true }).waitFor();
    for (let n = 1; n <= 6; n += 1) {
      await page.getByText(`Sentence ${n} of 6`).waitFor();
      const shown = await words(page);
      const marks = MARKS[shown.slice(0, 3).join(" ")];
      expect(marks, shown.join(" ")).toBeDefined();
      if (n === 1) {
        await axe(page, "a Word Lab sentence");
      await tabWalk(page, "a Word Lab sentence");
        // A miss first: a question mark at the end. The marks stay after the try.
        await toGap(page, shown, 3);
        await page.keyboard.press(",");
        expect(await focused(page)).toBe("BUTTON Gap after eggs: comma");
        await toGap(page, shown, 6);
        await page.keyboard.press("?");
        await check(page);
        await page.getByText("Not quite. Have another go.").waitFor();
        await axe(page, "a sentence tried");
        await toGap(page, shown, 6);
        expect(await focused(page)).toBe("BUTTON Gap after bread: question mark");
        await page.keyboard.press("Backspace");
        // The marks by Enter: from the gap to the marks, Enter puts the full stop in and comes back to the gap.
        await page.keyboard.press("Enter");
        expect(await focused(page)).toBe("BUTTON Put in a full stop");
        expect(await missingRing(page)).toBeNull();
        await page.keyboard.press("Enter");
        expect(await focused(page)).toBe("BUTTON Gap after bread: full stop");
      } else {
        for (const [word, key] of marks ?? []) {
          await toGap(page, shown, word);
          await page.keyboard.press(key);
        }
      }
      await check(page);
      await page.getByText("You got it!").waitFor();
      if (motion === "reduce") await expect(page.getByTestId("lp-fx")).toHaveCount(0);
      await page.getByRole("button", { name: "Continue" }).waitFor();
      expect(await focused(page)).toMatch(/Continue/u);
      await page.keyboard.press("Enter");
    }

    await page.getByRole("heading", { name: "Word Lab finished!" }).waitFor();
    await expect(page.getByText("You got 6 sentences right.")).toBeVisible();
    await axe(page, "the Word Lab punctuate finish");
  });
}

test("a Year 4 player fixes every sentence in Word Lab's fix deck with the keyboard only", async ({ page }) => {
  await page.goto(`/auth/callback?devUser=fix-${Date.now()}`);
  await page.getByRole("heading", { name: /set up your astronaut/u }).waitFor();
  await page.keyboard.press("Tab");
  await page.keyboard.type("Fixer");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Tab");
  for (let k = 0; k < 4; k += 1) await page.keyboard.press("ArrowRight"); // Year 4
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");

  await page.getByRole("heading", { name: /Hi, Fixer/u }).waitFor();
  await tabTo(page, /Play Word Lab/u, 30);
  await page.keyboard.press("Enter");
  const chooser = page.getByRole("dialog", { name: "Word Lab: choose a deck" });
  await chooser.waitFor();
  await tabTo(page, /Fix the sentence/u, 4);
  await page.keyboard.press("Enter");
  await expect(chooser).toBeHidden();

  await page.getByRole("heading", { name: "Word Lab", level: 1, exact: true }).waitFor();
  let sentences = 0;
  let questions = 0;
  for (let n = 1; n <= 6; n += 1) {
    await page.getByText(`Question ${n} of 6`).waitFor();
    if ((await page.locator(".lp-sentence").count()) > 0) {
      const shown = await page.locator(".lp-sentence .lp-word").allTextContents();
      const marks = MARKS[shown.slice(0, 3).join(" ")];
      expect(marks, shown.join(" ")).toBeDefined();
      for (const [word, key] of marks ?? []) {
        await toGap(page, shown, word);
        await page.keyboard.press(key);
      }
      sentences += 1;
    } else {
      let key: string | undefined;
      for (const [q, k] of Object.entries(RIGHT_KEY)) if (await page.getByText(q, { exact: true }).isVisible()) key = k;
      expect(key, "a word question from FIX_ACTIVITIES").toBeDefined();
      if (questions === 0) await axe(page, "a Word Lab word question");
      await tabTo(page, /^BUTTON \d: /u);
      await page.keyboard.press(key ?? "1");
      questions += 1;
    }
    await check(page);
    await page.getByText("You got it!").waitFor();
    await page.getByRole("button", { name: "Continue" }).waitFor();
    expect(await focused(page)).toMatch(/Continue/u);
    await page.keyboard.press("Enter");
  }
  expect([sentences, questions]).toEqual([3, 3]);

  await page.getByRole("heading", { name: "Word Lab finished!" }).waitFor();
  await expect(page.getByText("You got 6 questions right.")).toBeVisible();
  await axe(page, "the Word Lab fix finish");
  await tabTo(page, /^BUTTON Home$/u, 4);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: /Hi, Fixer/u }).waitFor();
});
