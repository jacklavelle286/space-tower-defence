import { describe, expect, it } from "vitest";
import type { GameData, GamesView, PlanetSummary } from "../api";
import { gamesChangesWaiting, gamesOn, lastLiveChange, mapsNotPublished, mapsOnHome, notPublished } from "./needs";

describe("what Home counts (UX2)", () => {
  it("counts made characters not in the game, and the refused ones among them", () => {
    expect(
      notPublished([
        { status: "DRAFT" },
        { status: "DRAFT", publish: { state: "REFUSED" } },
        { status: "PUBLISHED", publish: { state: "DONE" } },
        { status: "PUBLISHED", publish: { state: "REFUSED" } }, // published before; a later refusal does not unpublish it
      ]),
    ).toEqual({ drafts: 2, refused: 1 });
  });

  it("counts maps saved but never published", () => {
    const at = "2026-12-01T10:00:00Z";
    expect(mapsNotPublished([{ levelId: "a", name: "A", status: "DRAFT", updatedAt: at }, { levelId: "b", name: "B", status: "PUBLISHED", updatedAt: at }])).toHaveLength(1);
  });

  it("knows when Games has saved changes that are not published", () => {
    const view = (draft: GamesView["draft"]) => ({ draft }) as GamesView;
    expect(gamesChangesWaiting(view(null))).toBe(false);
    expect(gamesChangesWaiting(view({ revision: 3, games: [], updatedAt: "", published: { gamesVersion: "g3", revision: 3, at: "" } }))).toBe(false);
    expect(gamesChangesWaiting(view({ revision: 4, games: [], updatedAt: "", published: { gamesVersion: "g3", revision: 3, at: "" } }))).toBe(true);
    expect(gamesChangesWaiting(view({ revision: 1, games: [], updatedAt: "" }))).toBe(true);
  });

  it("names the games turned on in the live registry", () => {
    const entry = (gameId: "flashcards" | "word-lab", enabled: boolean) => ({ gameId, enabled, decks: [], options: {}, assets: {} });
    expect(gamesOn({ live: { gamesVersion: "g1", games: [entry("flashcards", true), entry("word-lab", false)] } } as unknown as GamesView)).toEqual(["Mission Flashcards"]);
    expect(gamesOn({ live: null } as unknown as GamesView)).toEqual([]);
  });

  it("lists the maps on children's Home in Home's order", () => {
    const planet = (planetId: string, status: PlanetSummary["status"], order: number): PlanetSummary => ({ planetId, name: planetId.toUpperCase(), status, order });
    expect(mapsOnHome([planet("b", "RELEASED", 2), planet("c", "HIDDEN", 0), planet("a", "RELEASED", 1), planet("d", "DRAFT", 3)])).toEqual(["A", "B"]);
  });

  it("takes the newest version made live or level published live, and none when there is no history", () => {
    const data = (history: GameData["history"]) => ({ history }) as GameData;
    expect(lastLiveChange(data([]))).toBeNull();
    expect(
      lastLiveChange(
        data([
          { at: "2026-12-01T10:00:00Z", action: "make-live", campaignVersion: "v1" },
          { at: "2026-12-03T10:00:00Z", action: "publish", campaignVersion: "v3", live: false },
          { at: "2026-12-02T10:00:00Z", action: "publish", campaignVersion: "v2", live: true },
        ]),
      ),
    ).toEqual({ at: "2026-12-02T10:00:00Z", campaignVersion: "v2" });
  });
});
