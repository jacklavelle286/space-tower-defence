// Mission Flashcards by keys (Stage MG, MG3): a new Year 1 player goes from Home's games row to a finished deck,
// pressing keys only, with an axe scan of each new screen. The first card is missed and comes back at the end of the
// deck; the finish shows the three boxes; Home then shows the best and My progress the game's card. Against the
// development server (fake sign-in, fake API and its made-up registry and deck: src/dev/fakePlays.ts).
// Run: cd web/player && npx playwright test -c playwright.local.config.ts e2e/local/games.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { axe, focused, MOTIONS, missingRing, tabWalk } from "./a11y";

/** The right option's number key for each made-up card (src/dev/fakePlays.ts FLASHCARD_ACTIVITIES; options in order). */
const RIGHT_KEY: Record<string, string> = {
  "What is 2 + 3?": "2",
  "What is 4 + 4?": "3",
  "What is 6 + 1?": "3",
  "What is 3 + 6?": "3",
  "What is 5 + 5?": "3",
  "What is 1 + 2?": "3",
};

async function tabTo(page: Page, name: RegExp, most = 20): Promise<void> {
  for (let k = 0; k < most && !name.test(await focused(page)); k += 1) await page.keyboard.press("Tab");
  expect(await focused(page)).toMatch(name);
  expect(await missingRing(page)).toBeNull();
}

/** Answer the card shown with a number key, then Check. */
async function answer(page: Page, right: boolean): Promise<string> {
  const panel = page.getByRole("dialog");
  await panel.waitFor();
  const prompt = (await panel.getByText(/^What is \d \+ \d\?$/u).textContent()) ?? "";
  const key = RIGHT_KEY[prompt];
  expect(key, prompt).toBeDefined();
  await tabTo(page, /^BUTTON \d: /u);
  await page.keyboard.press(right ? (key ?? "1") : key === "1" ? "2" : "1");
  await tabTo(page, /Check/u, 6);
  await page.keyboard.press("Enter");
  return prompt;
}

for (const motion of MOTIONS) {
  test(`a Year 1 player plays a Mission Flashcards deck with the keyboard only (motion: ${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto(`/auth/callback?devUser=cards-${Date.now()}`);
    await page.getByRole("heading", { name: /set up your astronaut/u }).waitFor();
    await page.keyboard.press("Tab");
    await page.keyboard.type("Cards");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight"); // Year 1: the dev registry has two decks for it
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");

    // Home: the games row under the maps.
    await page.getByRole("heading", { name: /Hi, Cards/u }).waitFor();
    await page.getByRole("heading", { name: "Mini games" }).waitFor();
    await expect(page.getByRole("listitem").filter({ hasText: "Mission Flashcards" }).getByText("Not played yet")).toBeVisible();
    await axe(page, "Home with the games row");
    await tabTo(page, /Play Mission Flashcards/u);
    await page.keyboard.press("Enter");

    // Two decks for Year 1: the chooser has the focus on the first; Esc goes back to Play; Enter again, then the deck.
    const chooser = page.getByRole("dialog", { name: "Mission Flashcards: choose a deck" });
    await chooser.waitFor();
    expect(await focused(page)).toMatch(/Adding to 10/u);
    await axe(page, "the deck chooser");
    await page.keyboard.press("Escape");
    await expect(chooser).toBeHidden();
    expect(await focused(page)).toMatch(/Play Mission Flashcards/u);
    await page.keyboard.press("Enter");
    await chooser.waitFor();
    await page.keyboard.press("Enter");

    // The deck: card 1 is missed and goes to the back; Next card has the focus.
    await page.getByText("Card 1 of 6").waitFor();
    await axe(page, "a flashcard");
    const missed = await answer(page, false);
    await page.getByText(/This card will come back later/u).waitFor();
    expect(await focused(page)).toMatch(/Next card/u);
    await axe(page, "a missed card");
    await page.keyboard.press("Enter");

    // The other five, right first time: Continue has the focus after each.
    for (let card = 0; card < 5; card += 1) {
      if (card === 0) await tabWalk(page, "a flashcard");
      await answer(page, true);
      await page.getByRole("button", { name: "Continue" }).waitFor();
      // The sparkle on a right answer is not drawn under reduced motion (the words say it is right).
      if (motion === "reduce") await expect(page.getByTestId("lp-fx")).toHaveCount(0);
      expect(await focused(page)).toMatch(/Continue/u);
      await page.keyboard.press("Enter");
    }

    // The missed card comes back last, its wrong try greyed; right this time.
    await expect(page.getByRole("dialog").getByText(missed)).toBeVisible();
    await answer(page, true);
    await page.getByRole("button", { name: "Continue" }).waitFor();
    await page.keyboard.press("Enter");

    // The finish: the boxes (five cards to box 2, back tomorrow; the missed one in box 1).
    await page.getByRole("heading", { name: "Deck finished!" }).waitFor();
    expect(await focused(page)).toMatch(/Deck finished/u);
    await expect(page.getByText("You got 6 cards right.")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Box 2" })).toContainText("5 cards");
    await expect(page.getByRole("listitem").filter({ hasText: "Box 1" })).toContainText("1 card");
    await axe(page, "the finish screen");
    await tabTo(page, /^BUTTON Home$/u, 4);
    await page.keyboard.press("Enter");

    // Home shows the best; My progress has the game's card.
    await page.getByRole("heading", { name: /Hi, Cards/u }).waitFor();
    await expect(page.getByText("Best: 6 right")).toBeVisible();
    // My progress is in the top bar now (UX5), above the page: back up to it.
    for (let k = 0; k < 40 && !/^BUTTON My progress/u.test(await focused(page)); k += 1) await page.keyboard.press("Shift+Tab");
    expect(await focused(page)).toMatch(/^BUTTON My progress/u);
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: "Mission Flashcards" }).waitFor();
    await expect(page.getByText("Played 1 time · Best: 6 right")).toBeVisible();
    await axe(page, "My progress with a game");
  });
}
