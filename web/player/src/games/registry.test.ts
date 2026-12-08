// The game registry as Home reads it (MG3): no pointer is no games; the games that are on, with their decks for the
// child's school year.
import { describe, expect, it } from "vitest";
import { findDeck, gamePicture, homeGames, loadGames, parseRegistry } from "./registry";

const REGISTRY = {
  kind: "games",
  version: "g3",
  games: [
    {
      gameId: "flashcards",
      enabled: true,
      decks: [
        { deckId: "adding", title: "Adding", schoolYears: [0, 1], topics: ["maths-add-within10"] },
        { deckId: "maths-mix-y4", title: "Maths mix (Year 4)", schoolYears: [4], topics: ["maths-times-tables"] },
      ],
      options: { deckSize: 8 },
      assets: {},
    },
    {
      gameId: "alien-match",
      enabled: false,
      decks: [{ deckId: "adding", title: "Adding", schoolYears: [0], topics: ["t"] }],
      options: {},
      assets: { card: ["not-a-library-id", `lib-${"c".repeat(32)}`] },
    },
    { gameId: "rocket-countdown", enabled: true, decks: [{ deckId: "bonds", title: "Bonds", schoolYears: [2], topics: ["t"] }], options: {}, assets: {} },
  ],
};

const respond = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe("the game registry", () => {
  it("offers the games that are on with the decks for the child's year", () => {
    const registry = parseRegistry(REGISTRY, "g3");
    expect(homeGames(registry, 0)).toEqual([{ gameId: "flashcards", decks: [REGISTRY.games[0]!.decks[0]] }]);
    expect(homeGames(registry, 2).map((g) => g.gameId)).toEqual(["rocket-countdown"]);
    expect(homeGames(registry, 3)).toEqual([]);
    expect(homeGames(registry, null)).toEqual([]);
    expect(homeGames(null, 0)).toEqual([]);
    expect(findDeck(registry, "flashcards", "maths-mix-y4")?.title).toBe("Maths mix (Year 4)");
    expect(findDeck(registry, "alien-match", "adding")).toBeNull(); // off
  });

  it("reads its own pointer, then the version it names; no pointer is no games", async () => {
    const asked: string[] = [];
    const registry = await loadGames(async (url) => {
      asked.push(url);
      return url.endsWith("current.json") ? respond(200, { gamesVersion: "g3" }) : respond(200, REGISTRY);
    });
    expect(asked).toEqual(["/game-data/games/current.json", "/game-data/games/g3.json"]);
    expect(registry?.games.map((g) => g.gameId)).toEqual(["flashcards", "alien-match", "rocket-countdown"]);
    expect(await loadGames(async () => respond(404, {}))).toBeNull();
    expect(await loadGames(async () => respond(403, {}))).toBeNull();
    await expect(loadGames(async () => respond(200, { gamesVersion: "../x" }))).rejects.toThrow(/pointer/u);
  });

  it("gives a game's first approved picture of a kind, and only library pictures", () => {
    const registry = parseRegistry(REGISTRY, "g3");
    expect(gamePicture(registry, "alien-match", "card")).toBe(`/pictures/v1/lib-${"c".repeat(32)}.png`);
    expect(gamePicture(registry, "flashcards", "card")).toBeNull();
    expect(gamePicture(null, "alien-match", "card")).toBeNull();
  });

  it("refuses a document that is not the version named, and leaves out a game this player does not know", () => {
    expect(() => parseRegistry(REGISTRY, "g4")).toThrow(/not a registry/u);
    const newer = { ...REGISTRY, games: [...REGISTRY.games, { gameId: "space-quiz", enabled: true, decks: [], options: {}, assets: {} }] };
    expect(parseRegistry(newer, "g3").games).toHaveLength(3);
  });
});
