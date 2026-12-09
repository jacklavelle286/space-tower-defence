// What Home counts (UX2, ADR-0063, UD2), as plain functions over what the admin API already returns: no new route.
// The pages Home links to count with the same functions (Review and publish, Speech's listening queue, the picture
// library's Drafts), so Home's numbers are the numbers the operator finds on arriving.
import { bandName } from "@scd/shared";
import type { ActivitySummary, BankStatus, GameEntry, GamesView, GameData, LevelSummary, PictureSummary, PlanetSummary, SpeechSummary } from "../api";
import { MODE_LABEL } from "../bank/status";
import { GAME_NAMES } from "../games/gamesForm";

/** Questions never published that are still drafts: what Review and publish reads (it then leaves out any with no
 * question written yet, and says how many). */
export function unpublishedDrafts(items: readonly ActivitySummary[]): ActivitySummary[] {
  return items.filter((item) => item.state === "DRAFT" && item.publishedVersion === null);
}

/** Pictures waiting for approval: the library with "Show: Drafts". */
export function picturesWaiting(pictures: readonly PictureSummary[]): PictureSummary[] {
  return pictures.filter((p) => p.state === "DRAFT");
}

/** Speech waiting for a listen: what the listening queue plays with no filter set. */
export function speechWaiting(items: readonly SpeechSummary[]): SpeechSummary[] {
  return items.filter((item) => item.state === "DRAFT");
}

/** Each school year that is not ready, with Question bank's word for its state ("Starter rules", "Blocked"). */
export function yearsNotReady(bank: BankStatus): { readonly year: string; readonly state: string }[] {
  return bank.ageBands.filter((b) => b.mode !== "READY").map((b) => ({ year: bandName(b.ageBand), state: MODE_LABEL[b.mode] }));
}

type Made = { readonly status: "DRAFT" | "PUBLISHED"; readonly publish?: { readonly state: string } };

/** Made characters of one kind not in the game yet, and how many of those had their publish refused. */
export function notPublished(made: readonly Made[]): { readonly drafts: number; readonly refused: number } {
  const drafts = made.filter((m) => m.status !== "PUBLISHED");
  return { drafts: drafts.length, refused: drafts.filter((m) => m.publish?.state === "REFUSED").length };
}

/** Maps saved but never published. */
export function mapsNotPublished(levels: readonly LevelSummary[]): LevelSummary[] {
  return levels.filter((l) => l.status === "DRAFT");
}

/** True when Games has saved changes the children do not have yet. */
export function gamesChangesWaiting(view: GamesView): boolean {
  return view.draft !== null && view.draft.published?.revision !== view.draft.revision;
}

/** The names of the games children can play now (the live registry's turned-on games), in the registry's order. */
export function gamesOn(view: GamesView): string[] {
  return (view.live?.games ?? []).filter((g: GameEntry) => g.enabled).map((g) => GAME_NAMES[g.gameId] ?? g.gameId);
}

/** The maps on children's Home now, in Home's order. */
export function mapsOnHome(planets: readonly PlanetSummary[]): string[] {
  return planets
    .filter((p) => p.status === "RELEASED")
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((p) => p.name);
}

/** The newest change children got from the admin's Versions history: a version made live, or a level published
 * live. Null when nothing was (a release writes no history). */
export function lastLiveChange(data: GameData): { readonly at: string; readonly campaignVersion: string } | null {
  const live = data.history.filter((h) => h.action === "make-live" || h.live === true).sort((a, b) => b.at.localeCompare(a.at));
  const newest = live[0];
  return newest === undefined ? null : { at: newest.at, campaignVersion: newest.campaignVersion };
}

export function count(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
