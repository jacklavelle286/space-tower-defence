// UX6 (scope-ui-navigation §5.2): Home's big adventure, challenges and mini games as picture tiles, each one press
// from Home, by keys alone, at desktop and phone sizes, with an axe scan of Home and of the deck chooser (its decks
// under their subjects). Against the development server (fake sign-in, fake API, the made-up registry: src/dev/).
// Run: cd web/player && npx playwright test -c playwright.local.config.ts e2e/local/home-tiles.spec.ts
import { expect, test, type Page } from "@playwright/test";
import { axe, focused, missingRing } from "./a11y";

const SIZES = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 844 },
] as const;

/** Every map and game on the dev Home for Year 1, and what one press of it opens. */
const TARGETS: readonly { stop: RegExp; opens: (page: Page) => Promise<void> }[] = [
  { stop: /^BUTTON First Contact/u, opens: (page) => page.getByRole("dialog", { name: "How hard?" }).waitFor() },
  { stop: /^BUTTON Play Mission Flashcards/u, opens: (page) => page.getByRole("dialog", { name: "Mission Flashcards: choose a deck" }).waitFor() },
  { stop: /^BUTTON Play Alien Match/u, opens: (page) => page.waitForURL(/\/game\/alien-match\//u) },
  { stop: /^BUTTON Play Rocket Countdown/u, opens: (page) => page.waitForURL(/\/game\/rocket-countdown\//u) },
  { stop: /^BUTTON Play Word Lab/u, opens: (page) => page.waitForURL(/\/game\/word-lab\//u) },
];

async function newPlayer(page: Page, name: string): Promise<void> {
  await page.goto(`/auth/callback?devUser=tiles-${name}-${Date.now()}`);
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

async function home(page: Page, name: string): Promise<void> {
  await page.goto("/home");
  await page.getByRole("heading", { name: new RegExp(`Hi, ${name}`, "u") }).waitFor();
  await page.getByRole("heading", { name: "Mini games" }).waitFor();
  await page.getByRole("button", { name: "Play Word Lab" }).waitFor();
  await page.getByRole("button", { name: "First Contact" }).waitFor(); // the maps answer after the games
}

for (const size of SIZES) {
  test(`every map and game is one press from Home by keys alone (UX6, ${size.name})`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    const name = size.name === "desktop" ? "Tiles" : "Phone";
    await newPlayer(page, name);
    await home(page, name);
    await expect(page.getByRole("heading", { name: "The big adventure" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Challenges" })).toBeVisible();
    // A picture on each game and challenge tile.
    for (const game of ["Mission Flashcards", "Alien Match", "Rocket Countdown", "Word Lab"]) {
      await expect(page.getByRole("listitem", { name: game }).locator(".game-picture img")).toBeVisible();
    }
    await expect(page.getByRole("button", { name: "First Contact" }).locator("img")).toBeVisible();
    await axe(page, `Home with its tiles (${size.name})`);
    await page.screenshot({ path: `test-results/ux6-home-${size.name}.png`, fullPage: true });

    for (const target of TARGETS) {
      await home(page, name);
      // From the top of the page, Tab to the tile's button (one Tab stop each), then one press.
      let reached = false;
      for (let k = 0; k < 30 && !reached; k += 1) {
        await page.keyboard.press("Tab");
        reached = target.stop.test(await focused(page));
      }
      expect(reached, `Tab reaches ${target.stop}`).toBe(true);
      expect(await missingRing(page)).toBeNull();
      await page.keyboard.press("Enter");
      await target.opens(page);
      if (target.stop.source.includes("Flashcards")) {
        // The deck chooser: the decks under Maths, its icon beside it; the first deck has the focus.
        const chooser = page.getByRole("dialog", { name: "Mission Flashcards: choose a deck" });
        const maths = chooser.getByRole("region", { name: "Maths" });
        await expect(maths.getByRole("button")).toHaveText(["Adding to 10", "More adding"]);
        expect(await focused(page)).toMatch(/Adding to 10/u);
        await axe(page, `the deck chooser by subject (${size.name})`);
        if (size.name === "phone") await page.screenshot({ path: "test-results/ux6-decks-phone.png" });
      }
    }
  });
}
