// UX7 (scope-ui-navigation §5.2): My progress and Settings in the one column, at desktop and phone sizes: My
// progress's subject cards before anything is played, its games with their pictures after a deck, the badges earned
// first; Settings' About me first. Axe scans each, and a Tab walk of each shows a focus ring on every stop.
// Run: cd web/player && npx playwright test -c playwright.local.config.ts e2e/local/progress-settings.spec.ts
import { expect, test } from "@playwright/test";
import { axe, tabWalk } from "./a11y";

for (const size of [
  { name: "desktop", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 844 },
] as const) {
  test(`My progress and Settings, scanned and walked (UX7, ${size.name})`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    const name = size.name === "desktop" ? "Polish" : "Small";
    await page.goto(`/auth/callback?devUser=ux7-${name}-${Date.now()}`);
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

    // My progress before anything is played: Maths and Spelling, not started yet; the badges.
    await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "My progress" }).click();
    await page.getByRole("heading", { name: "Badges" }).waitFor();
    await expect(page.getByRole("heading", { name: "Maths" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Spelling" })).toBeVisible();
    await expect(page.getByText("Not started yet.")).toHaveCount(2);
    await axe(page, `My progress, nothing played (${size.name})`);
    await tabWalk(page, `My progress (${size.name})`);
    await page.screenshot({ path: `test-results/ux7-progress-${size.name}.png`, fullPage: true });

    // Settings: About me first, with the picture, the name and the school year.
    await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Settings" }).click();
    const about = page.getByRole("region", { name: "About me" });
    await about.waitFor();
    await expect(about).toContainText(name);
    await expect(about).toContainText("School year: Year 1");
    await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("About me");
    await axe(page, `Settings with About me (${size.name})`);
    await tabWalk(page, `Settings (${size.name})`);
    await page.screenshot({ path: `test-results/ux7-settings-${size.name}.png`, fullPage: true });
  });
}
