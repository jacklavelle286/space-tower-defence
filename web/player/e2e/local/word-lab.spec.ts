// Word Lab by keys (Stage MG, MG6): a new Year 1 player goes from Home's games row through a deck of words, pressing
// keys only, with an axe scan of each new screen. A one-letter tile is caught by pressing its letter; a sound tile
// ("sh") by Tab to the aliens, the arrow keys and Enter. Played twice: the aliens float, and under reduced motion
// they stand still (MG8).
// Against the development server (fake sign-in, fake API and its made-up registry and words: src/dev/fakePlays.ts).
// Run: cd web/player && npx playwright test -c playwright.local.config.ts e2e/local/word-lab.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { axe, focused, MOTIONS, missingRing, styleOf, tabWalk } from "./a11y";

/** The tiles of each made-up word, in order (src/dev/fakePlays.ts SPELL_ACTIVITIES), by its cue's alt text. */
const TILES: Record<string, string[]> = {
  "a cat": ["c", "a", "t"],
  "a dog": ["d", "o", "g"],
  "a fish": ["f", "i", "sh"],
  "the moon": ["m", "o", "o", "n"],
  "a hat": ["h", "a", "t"],
  "a fox": ["f", "o", "x"],
};

async function tabTo(page: Page, name: RegExp, most = 20): Promise<void> {
  for (let k = 0; k < most && !name.test(await focused(page)); k += 1) await page.keyboard.press("Tab");
  expect(await focused(page)).toMatch(name);
  expect(await missingRing(page)).toBeNull();
}

/** Catch a tile of two letters: Tab to the aliens, then the arrow keys to it, then Enter. */
async function catchByArrows(page: Page, letters: string): Promise<void> {
  await tabTo(page, /^BUTTON Letter alien: /u);
  await page.keyboard.press("Home");
  for (let k = 0; k < 6 && (await focused(page)) !== `BUTTON Letter alien: ${letters}`; k += 1) await page.keyboard.press("ArrowRight");
  expect(await focused(page)).toBe(`BUTTON Letter alien: ${letters}`);
  await page.keyboard.press("Enter");
}

for (const motion of MOTIONS) {
  test(`a Year 1 player spells every word in Word Lab with the keyboard only (motion: ${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto(`/auth/callback?devUser=words-${Date.now()}`);
    await page.getByRole("heading", { name: /set up your astronaut/u }).waitFor();
    await page.keyboard.press("Tab");
    await page.keyboard.type("Words");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight"); // Year 1
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");

    await page.getByRole("heading", { name: /Hi, Words/u }).waitFor();
    await tabTo(page, /Play Word Lab/u, 30);
    await page.keyboard.press("Enter");

    await page.getByRole("heading", { name: "Word Lab" }).waitFor();
    for (let n = 1; n <= 6; n += 1) {
      await page.getByText(`Word ${n} of 6`).waitFor();
      const alt = (await page.locator(".word-lab-cue img").getAttribute("alt")) ?? "";
      const tiles = TILES[alt]!;
      expect(await focused(page)).toMatch(/^H2 Build the word\.$/u); // a new word: the focus on its question
      if (n === 1) {
        // The aliens float; under reduced motion they stand still.
        expect(await styleOf(page, ".word-lab-alien", "animation-name")).toBe(motion === "reduce" ? "none" : "word-lab-float");
        await axe(page, "a Word Lab word");
        await tabWalk(page, "a Word Lab word"); // letter keys catch wherever the focus is
      }
      for (const t of tiles) {
        if (t.length === 1) await page.keyboard.press(t);
        else await catchByArrows(page, t);
      }
      await page.getByText(`You spelled ${tiles.join("")}!`).waitFor();
      expect(await focused(page)).toBe("BUTTON Next word");
      if (n === 1) await axe(page, "a word spelled");
      await page.keyboard.press("Enter");
    }

    await page.getByRole("heading", { name: "Word Lab finished!" }).waitFor();
    expect(await focused(page)).toMatch(/Word Lab finished!/u);
    await expect(page.getByText("You got 6 words right.")).toBeVisible();
    await axe(page, "the Word Lab finish");
    await tabTo(page, /^BUTTON Home$/u, 4);
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: /Hi, Words/u }).waitFor();
    await expect(page.getByText("Best: 6 words")).toBeVisible();
  });
}
