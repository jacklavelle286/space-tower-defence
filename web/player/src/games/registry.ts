// The game registry as the player reads it (scope-more-games.md §3.1; MG2 publishes it, MG3 reads it): its own pointer
// /game-data/games/current.json names the version, then /game-data/games/<version>.json. No pointer (nothing published
// yet) means no games: Home shows no game row. Everything fetched is untrusted until parsed here.
import { LIMITS, libraryPictureUrl } from "@scd/shared";

export type GameId = (typeof LIMITS.games.gameIds)[number];

export interface RegistryDeck {
  readonly deckId: string;
  readonly title: string;
  readonly schoolYears: readonly number[];
  readonly topics: readonly string[];
  readonly mode?: string;
}

export interface RegistryGame {
  readonly gameId: GameId;
  readonly enabled: boolean;
  readonly decks: readonly RegistryDeck[];
  readonly options: Readonly<Record<string, number | string>>;
  /** Approved library pictures by kind (games.schema.json `assets`), e.g. `card` backs (MG4). */
  readonly assets: Readonly<Record<string, readonly string[]>>;
}

export interface GamesRegistry {
  readonly version: string;
  readonly games: readonly RegistryGame[];
}

const VERSION = /^g[0-9]{1,6}$/u;
const DECK_ID = /^[a-z0-9-]{1,40}$/u;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function bad(what: string): never {
  throw new Error(`games registry: ${what}`);
}

/** The registry document, checked for what the player reads. A game this player does not know is left out. */
export function parseRegistry(body: unknown, version: string): GamesRegistry {
  if (!isObject(body) || body.kind !== "games" || body.version !== version || !Array.isArray(body.games)) bad("not a registry");
  const known: readonly string[] = LIMITS.games.gameIds;
  const games: RegistryGame[] = [];
  for (const raw of body.games as unknown[]) {
    if (!isObject(raw) || typeof raw.gameId !== "string" || typeof raw.enabled !== "boolean" || !Array.isArray(raw.decks)) bad("a game");
    if (!known.includes(raw.gameId)) continue;
    const decks = (raw.decks as unknown[]).map((d): RegistryDeck => {
      if (!isObject(d) || typeof d.deckId !== "string" || !DECK_ID.test(d.deckId) || typeof d.title !== "string") bad("a deck");
      if (!Array.isArray(d.schoolYears) || !d.schoolYears.every((y) => Number.isInteger(y))) bad("a deck's years");
      if (!Array.isArray(d.topics) || !d.topics.every((t) => typeof t === "string")) bad("a deck's topics");
      return {
        deckId: d.deckId,
        title: d.title,
        schoolYears: d.schoolYears as number[],
        topics: d.topics as string[],
        ...(typeof d.mode === "string" ? { mode: d.mode } : {}),
      };
    });
    const assets: Record<string, string[]> = {};
    for (const [kind, ids] of Object.entries(isObject(raw.assets) ? raw.assets : {})) {
      if (Array.isArray(ids)) assets[kind] = ids.filter((id): id is string => typeof id === "string" && libraryPictureUrl(id) !== null);
    }
    games.push({ gameId: raw.gameId as GameId, enabled: raw.enabled, decks, options: isObject(raw.options) ? (raw.options as Record<string, number>) : {}, assets });
  }
  return { version, games };
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** The live registry, or null when none is published yet (no pointer). Throws when it cannot be read. */
export async function loadGames(fetchImpl: Fetch = (input, init) => fetch(input, init)): Promise<GamesRegistry | null> {
  const pointer = await fetchImpl("/game-data/games/current.json", { cache: "no-cache" });
  if (pointer.status === 404 || pointer.status === 403) return null; // S3 answers 403 for a missing key without ListBucket
  if (!pointer.ok) throw new Error(`games pointer: HTTP ${pointer.status}`);
  const named: unknown = await pointer.json();
  const version = isObject(named) ? named.gamesVersion : undefined;
  if (typeof version !== "string" || !VERSION.test(version)) bad("the pointer");
  const document = await fetchImpl(`/game-data/games/${version}.json`);
  if (!document.ok) throw new Error(`games ${version}: HTTP ${document.status}`);
  return parseRegistry(await document.json(), version);
}

export interface HomeGame {
  readonly gameId: GameId;
  readonly decks: readonly RegistryDeck[];
}

/** Games played on the television only: their card shows only where Wii Remote mode is on (Colony Run, PD1). */
export const TV_ONLY: readonly string[] = ["colony-run"];

/** The games Home offers: turned on, with their decks for the child's school year (a game with none is left out), and
 *  the television's games only where Wii Remote mode is on. */
export function homeGames(registry: GamesRegistry | null, schoolYear: number | null | undefined, remoteOn = false): HomeGame[] {
  if (registry === null || schoolYear === null || schoolYear === undefined) return [];
  return registry.games
    .filter((game) => game.enabled && (remoteOn || !TV_ONLY.includes(game.gameId)))
    .map((game) => ({ gameId: game.gameId, decks: game.decks.filter((deck) => deck.schoolYears.includes(schoolYear)) }))
    .filter((game) => game.decks.length > 0);
}

/** The URLs of a game's pictures of a kind, in the registry's order (approved library pictures only). */
export function gamePictures(registry: GamesRegistry | null, gameId: string, kind: string): string[] {
  const ids = registry?.games.find((g) => g.gameId === gameId)?.assets[kind] ?? [];
  return ids.flatMap((id) => libraryPictureUrl(id) ?? []);
}

/** The URL of a game's first picture of a kind, or null. */
export function gamePicture(registry: GamesRegistry | null, gameId: string, kind: string): string | null {
  return gamePictures(registry, gameId, kind)[0] ?? null;
}

/** A deck of a game in the registry, or null (no such deck, or the game is off). */
export function findDeck(registry: GamesRegistry | null, gameId: string, deckId: string): RegistryDeck | null {
  const game = registry?.games.find((g) => g.gameId === gameId && g.enabled);
  return game?.decks.find((d) => d.deckId === deckId) ?? null;
}
