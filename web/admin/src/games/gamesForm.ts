// The Games page's rules and words (Stage MG, MG2; ADR-0061), kept apart from React so they are tested on their own.
// The server checks the same things again (api/shared/games.py draft_problems on save; the publisher's bank and
// picture checks on publish): these are here so the owner sees a problem before pressing a button.
import { ApiError, type GameAssetKind, type GameDeck, type GameEntry, type GameId, type GameRuleView, type GameTopic } from "../api";

export const GAME_IDS: readonly GameId[] = ["flashcards", "alien-match", "rocket-countdown", "word-lab", "colony-run"];

export const GAME_NAMES: Readonly<Record<GameId, string>> = {
  flashcards: "Mission Flashcards",
  "alien-match": "Alien Match",
  "rocket-countdown": "Rocket Countdown",
  "word-lab": "Word Lab",
  "colony-run": "Colony Run",
};

/** The phase that builds each game's screen, for the games not built yet (docs/build-phases.md, Stage MG): none now
 * (Word Lab's spell it arrived in MG6; punctuate it and fix it in MG7). */
export const GAME_PHASE: Readonly<Partial<Record<GameId, string>>> = {};

export const TYPE_WORDS: Readonly<Record<string, string>> = {
  MULTIPLE_CHOICE: "multiple choice",
  PICTURE_SELECT: "pick a picture",
  NUMBER_SELECT: "pick a number",
  TYPED: "typed answers",
  ARRANGE: "put in order",
  PUNCTUATE: "punctuate",
  OBJECT_MANIPULATION: "move the objects",
};

export const KIND_WORDS: Readonly<Record<GameAssetKind, string>> = {
  background: "Backgrounds",
  card: "Cards",
  rocket: "Rockets",
  alien: "Aliens",
};

/** The kinds the games add to the picture library that are not there yet (scope §3.5, D7), and the phase that adds
 * each: none now (`card` arrived in MG4, `rocket` in MG5). */
export const NEW_KINDS: Readonly<Partial<Record<GameAssetKind, string>>> = {};

export const OPTION_WORDS: Readonly<Record<string, string>> = {
  deckSize: "Cards in a deck",
  pairs: "Pairs",
  countdownSeconds: "Countdown for Year 3 to Year 5 (seconds)",
  youngCountdownSeconds: "Countdown for Reception to Year 2 (seconds)",
};

export const MODE_WORDS: Readonly<Record<string, string>> = {
  spell: "Spell it",
  fix: "Fix it",
  punctuate: "Punctuate it",
};

export const DECK_ID = /^[a-z0-9-]{1,40}$/u;
export const DECKS_MAX = 60;
export const DECK_TOPICS_MAX = 12;

/** A school year's short name for tables: R, Y1 ... Y5. */
export function yearShort(year: number): string {
  return year === 0 ? "R" : `Y${year}`;
}

/** What a deck's depth is counted in: Alien Match's questions that fit a card (`countTypes`), Word Lab's types by its
 * mode (spell when none), every other game's types from code. */
export function deckTypes(rule: GameRuleView, deck: Pick<GameDeck, "mode">): string[] {
  if (rule.countTypes !== undefined) return rule.countTypes;
  if (rule.modeTypes !== undefined) return rule.modeTypes[deck.mode ?? "spell"] ?? [];
  return rule.types;
}

/** Published questions a play of these topics can draw for one school year, of these types (api: games.drawable). */
export function questionsFor(topics: ReadonlyMap<string, GameTopic>, topicIds: readonly string[], types: readonly string[], year: number): number {
  let total = 0;
  for (const topicId of new Set(topicIds)) {
    const byType = topics.get(topicId)?.counts[String(year)] ?? {};
    for (const type of new Set(types)) total += byType[type] ?? 0;
  }
  return total;
}

/** How many questions a play asks for, and the fewest it starts with (api: Deck.wanted and Deck.minimum). */
export function playSize(rule: GameRuleView, entry: Pick<GameEntry, "options">): { wanted: number; minimum: number } {
  const option = rule.wantedOption === null ? undefined : entry.options[rule.wantedOption as keyof GameEntry["options"]];
  const wanted = typeof option === "number" ? option : rule.wanted;
  return { wanted, minimum: Math.min(rule.minimum, wanted) };
}

/** A deck ID from its title: lower case, words joined by dashes, at most 40 characters. */
export function deckIdFrom(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, 40)
    .replace(/-+$/u, "");
}

/** A game added to the draft by hand: off, no decks yet, options at their defaults, no pictures. */
export function newEntry(rule: GameRuleView): GameEntry {
  const options: GameEntry["options"] = {};
  for (const [name, limits] of Object.entries(rule.options)) options[name as keyof GameEntry["options"]] = limits.default;
  return { gameId: rule.gameId, enabled: false, decks: [], options, assets: {} };
}

/** What stops one game from saving or publishing, in words. A thin deck matters only once the game is on. */
export function entryProblems(entry: GameEntry, rule: GameRuleView, topics: ReadonlyMap<string, GameTopic>): string[] {
  const name = GAME_NAMES[entry.gameId];
  const problems: string[] = [];
  if (entry.decks.length === 0) problems.push(`${name}: give it at least one deck.`);
  if (entry.decks.length > DECKS_MAX) problems.push(`${name}: at most ${DECKS_MAX} decks.`);
  const seen = new Set<string>();
  for (const deck of entry.decks) {
    if (seen.has(deck.deckId)) problems.push(`${name}: two decks are called ${deck.deckId}.`);
    seen.add(deck.deckId);
  }
  for (const [option, limits] of Object.entries(rule.options)) {
    const value = entry.options[option as keyof GameEntry["options"]];
    if (value !== undefined && (!Number.isInteger(value) || value < limits.min || value > limits.max)) {
      problems.push(`${name}: ${OPTION_WORDS[option] ?? option} must be ${limits.min} to ${limits.max}.`);
    }
  }
  if (entry.enabled) {
    const { minimum } = playSize(rule, entry);
    for (const deck of entry.decks) {
      for (const year of deck.schoolYears) {
        const have = questionsFor(topics, deck.topics, deckTypes(rule, deck), year);
        if (have < minimum) {
          problems.push(`${name}: “${deck.title}” has ${have} questions for ${yearShort(year)}; a play needs ${minimum}.`);
        }
      }
    }
  }
  return problems;
}

/** Why the publisher refused (R82's 409 PUBLISH_REFUSED), in words. */
export function refusalWords(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.code !== "PUBLISH_REFUSED") return null;
  switch (error.info["code"]) {
    case "FROZEN":
      return "Publishing is switched off (the game data is frozen).";
    case "DRAFT_CONFLICT":
      return "The draft changed since this page read it. Reload and try again.";
    case "NOT_FOUND":
      return "There is no saved draft to publish, or the live registry could not be read.";
    case "INVALID_GAMES":
      return "The draft is not finished. Save it again to see what is wrong.";
    case "PICTURES":
      return "A picture is no longer approved, or is not the kind it is listed under.";
    case "BANK_NOT_READY":
      return "A deck of a game that is on has too few published questions for one of its years. See the counts.";
    case "LIVE_MOVED":
      return "The live games changed meanwhile (someone else published). Reload and try again.";
    case "BUSY":
      return "The publisher was busy. Try again.";
    default:
      return "The publisher refused this draft.";
  }
}

/** The registries are the same games (order and all): nothing to publish. */
export function sameGames(a: readonly GameEntry[] | undefined, b: readonly GameEntry[] | undefined): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}
