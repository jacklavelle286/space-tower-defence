// Alien Match by keys (Stage MG, MG4): a new Year 1 player goes from Home's games row to every pair found, pressing
// keys only, with an axe scan of each new screen. The arrow keys move between the cards (one tab stop for the grid),
// Enter turns one over; the player first looks at every card (misses included), then matches each question with its
// answer. Against the development server (fake sign-in, fake API and its made-up registry and deck:
// src/dev/fakePlays.ts).
// Run: cd web/player && npx playwright test -c playwright.local.config.ts e2e/local/alien-match.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { axe, focused, MOTIONS, missingRing, styleOf, tabWalk } from "./a11y";

/** The answer card for each made-up question (src/dev/fakePlays.ts FLASHCARD_ACTIVITIES). */
const ANSWER: Record<string, string> = {
  "What is 2 + 3?": "5",
  "What is 4 + 4?": "8",
  "What is 6 + 1?": "7",
  "What is 3 + 6?": "9",
  "What is 5 + 5?": "10",
  "What is 1 + 2?": "3",
};

async function tabTo(page: Page, name: RegExp, most = 20): Promise<void> {
  for (let k = 0; k < most && !name.test(await focused(page)); k += 1) await page.keyboard.press("Tab");
  expect(await focused(page)).toMatch(name);
  expect(await missingRing(page)).toBeNull();
}

/** Move to card `index` (0-based) with the arrow keys: Home, then right. */
async function goTo(page: Page, index: number): Promise<void> {
  await page.keyboard.press("Home");
  for (let k = 0; k < index; k += 1) await page.keyboard.press("ArrowRight");
  expect(await focused(page)).toMatch(new RegExp(`^BUTTON Card ${index + 1},`, "u"));
  expect(await missingRing(page)).toBeNull();
}

for (const motion of MOTIONS) {
  test(`a Year 1 player finds every pair in Alien Match with the keyboard only (motion: ${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto(`/auth/callback?devUser=pairs-${Date.now()}`);
    await page.getByRole("heading", { name: /set up your astronaut/u }).waitFor();
    await page.keyboard.press("Tab");
    await page.keyboard.type("Pairs");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight"); // Year 1
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");

    // Home: Alien Match in the games row; its one deck for Year 1 starts at once.
    await page.getByRole("heading", { name: /Hi, Pairs/u }).waitFor();
    await tabTo(page, /Play Alien Match/u, 30);
    await page.keyboard.press("Enter");

    // The grid: twelve cards face down, one tab stop.
    await page.getByRole("heading", { name: "Alien Match" }).waitFor();
    await page.getByText("0 of 6 pairs found · Tries: 0").waitFor();
    await tabTo(page, /^BUTTON Card \d+, face down$/u);
    await axe(page, "the Alien Match grid");
    // A card lifts when the pointer is over it; under reduced motion it does not move.
    expect(await styleOf(page, ".alien-match-card", "transition-duration")).toBe(motion === "reduce" ? "0s" : "0.15s");
    await tabWalk(page, "the Alien Match grid");
    await tabTo(page, /^BUTTON Card \d+, face down$/u);

    // Look at every card in turn: each pair of turns is a try, and a miss stays up until the next card.
    const said: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      await goTo(page, i);
      await page.keyboard.press("Enter");
      said.push(await focused(page));
      if (i === 1) await axe(page, "two cards up");
    }

    // Then match each question with its answer card.
    for (const [q, label] of said.entries()) {
      if ((await page.getByRole("button", { name: /^Card \d+,/u }).count()) === 0) break; // the last pair finished the play
      const question = /question: (.*)$/u.exec(label)?.[1];
      if (question === undefined) continue;
      const a = said.findIndex((l) => new RegExp(`, (answer|pair found): ${ANSWER[question] ?? "?"}$`, "u").test(l));
      expect(a, `${question} in ${said.join(" | ")}`).toBeGreaterThanOrEqual(0);
      await goTo(page, q);
      if ((await focused(page)).includes("pair found")) continue; // found by chance in the first look
      await page.keyboard.press("Enter");
      await goTo(page, a);
      await page.keyboard.press("Enter");
    }

    // The finish: all six found, the focus on the heading; Home shows the best.
    await page.getByRole("heading", { name: "All pairs found!" }).waitFor();
    expect(await focused(page)).toMatch(/All pairs found/u);
    await expect(page.getByText(/^You found 6 pairs in \d+ tries\.$/u)).toBeVisible();
    await axe(page, "the Alien Match finish");
    await tabTo(page, /^BUTTON Home$/u, 4);
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: /Hi, Pairs/u }).waitFor();
    await expect(page.getByText("Best: 6 pairs")).toBeVisible();
  });
}
