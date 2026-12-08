// Shared by the local journeys (Phase 68): an axe scan that fails on serious and critical findings and records every
// finding, and a check that the focused control shows a focus ring.
//
// Each scan adds a line to test-results/axe-summary.jsonl (Playwright empties test-results/ at the start of a run), so
// the run leaves the record that docs/validation/phase-68-keyboard.md quotes, moderate and minor findings included.
import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const SUMMARY_DIR = join(import.meta.dirname, "..", "..", "test-results");

/** axe (WCAG 2.0/2.1 A and AA rules) on the page as it is now; serious and critical findings fail the test. */
export async function axe(page: Page, screen: string, options: { exclude?: string } = {}): Promise<void> {
  // Legacy mode runs the whole scan in this page. Otherwise @axe-core/playwright finishes it in a blank page it opens
  // and closes, and when that page closes Chrome can hand the focus to another control: a dialog's field lost its
  // focus to the page's Home button behind it (Phase 68), which no child's keyboard could do.
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).setLegacyMode(true);
  if (options.exclude !== undefined) builder = builder.exclude(options.exclude);
  const result = await builder.analyze();
  mkdirSync(SUMMARY_DIR, { recursive: true });
  appendFileSync(
    join(SUMMARY_DIR, "axe-summary.jsonl"),
    `${JSON.stringify({
      screen,
      passes: result.passes.length,
      violations: result.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })),
    })}\n`,
  );
  const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 4).join(", ")}`), `axe on ${screen}`).toEqual([]);
}

/** The focused element as "TAG name" (its aria-label, else its text). */
export const focused = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    return `${a?.tagName ?? ""} ${a?.getAttribute("aria-label") ?? a?.textContent?.trim().slice(0, 40) ?? ""}`;
  });

/**
 * Null when the focused control shows a focus ring (an outline, a box shadow, or a border drawn by ::before or ::after,
 * as the occupied pad's ring is; for a radio or checkbox, its label's ring), else the control's name. Nothing focused
 * also counts as null.
 */
export const missingRing = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (el === null || el === document.body) return null;
    const ring = (s: CSSStyleDeclaration) =>
      (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || (s.boxShadow !== "none" && s.boxShadow !== "");
    const pseudoRing = (s: CSSStyleDeclaration) => s.content !== "none" && (ring(s) || (s.borderStyle !== "none" && parseFloat(s.borderTopWidth) > 0));
    if (ring(getComputedStyle(el)) || pseudoRing(getComputedStyle(el, "::after")) || pseudoRing(getComputedStyle(el, "::before"))) return null;
    const label = el.closest("label");
    if (label !== null && ring(getComputedStyle(label))) return null;
    return `${el.tagName} ${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? ""}`;
  });

/**
 * Presses Tab `presses` times (or until the focus comes back round to where it started) and checks every stop shows a
 * focus ring. Returns the names of the stops, so a caller can check a control is reachable.
 */
export async function tabWalk(page: Page, screen: string, presses = 40): Promise<string[]> {
  const stops: string[] = [];
  const noRing: string[] = [];
  for (let k = 0; k < presses; k += 1) {
    await page.keyboard.press("Tab");
    // The first stop is marked, so the walk ends when the focus comes back round to that same element.
    const back = await page.evaluate((first) => {
      const el = document.activeElement;
      if (el === null) return false;
      if (first) el.setAttribute("data-tab-walk", "");
      return !first && el.hasAttribute("data-tab-walk");
    }, k === 0);
    if (back) break;
    stops.push(await focused(page));
    const missing = await missingRing(page);
    if (missing !== null) noRing.push(missing);
  }
  await page.evaluate(() => document.querySelector("[data-tab-walk]")?.removeAttribute("data-tab-walk"));
  expect(noRing, `controls on ${screen} with no visible focus`).toEqual([]);
  return stops;
}

/**
 * Both motion settings (MG8): each game's journey runs once as it is and once with reduced motion asked for, so a game
 * is played to the end both ways and its moving parts are checked to stand still.
 */
export const MOTIONS = ["no-preference", "reduce"] as const;

/** A computed style property (kebab-case, "animation-name") of the first element `selector` matches. */
export const styleOf = (page: Page, selector: string, property: string): Promise<string> =>
  page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);
