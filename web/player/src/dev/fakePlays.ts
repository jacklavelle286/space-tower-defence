// DEVELOPMENT AND TESTS ONLY. The play routes (R77-R79) and R2's `games` for the fake run server (MG3), small: one
// made-up deck of six questions, judged as the server judges (exact equality with the accepted answers), with the
// server's three boxes (the browser's copy of the rule, games/flashcards/boxes.ts). The registry the development
// backend serves (devServices.ts) names two Flashcards decks of it, so the deck chooser can be tried, and one Alien
// Match deck (MG4: each item says what its answer card shows, as plays.play_view does; the six answers differ).
import { LIMITS } from "@scd/shared";
import { dueAt, nextBox, rightFirstTime } from "../games/flashcards/boxes";
import type { FakeActivity } from "./fakeRunServer";

/** Made-up local questions for the dev deck. Not content: never seeded or published. */
export const FLASHCARD_ACTIVITIES: readonly FakeActivity[] = [
  ["2 + 3", "5", ["4", "5", "6", "7"]],
  ["4 + 4", "8", ["6", "7", "8", "9"]],
  ["6 + 1", "7", ["5", "6", "7", "8"]],
  ["3 + 6", "9", ["7", "8", "9", "10"]],
  ["5 + 5", "10", ["8", "9", "10", "11"]],
  ["1 + 2", "3", ["1", "2", "3", "4"]],
].map(([sum, right, options], index) => {
  const choices = options as string[];
  const ids = ["a", "b", "c", "d"];
  return {
    activityId: `dev-card-${index + 1}`,
    activityVersion: "20261208T120000Z",
    interactionType: "MULTIPLE_CHOICE",
    prompt: { text: `What is ${sum as string}?` },
    activityPayload: { optionStyle: "NUMERAL", options: choices.map((text, i) => ({ id: ids[i] ?? "x", text })) },
    answerSpecification: { accepted: [ids[choices.indexOf(right as string)] ?? "a"] },
    presentation: { optionOrder: ids },
  };
});

/** The registry the development backend serves at /game-data/games/ (games.schema.json). */
export const DEV_REGISTRY = {
  kind: "games",
  version: "g1",
  games: [
    {
      gameId: "flashcards",
      enabled: true,
      decks: [
        { deckId: "adding", title: "Adding to 10", schoolYears: [0, 1, 2, 3, 4, 5], topics: ["maths-add-within10"] },
        { deckId: "more-adding", title: "More adding", schoolYears: [1, 2], topics: ["maths-add-within10"] },
      ],
      options: { deckSize: 6 },
      assets: {},
    },
    {
      gameId: "alien-match",
      enabled: true,
      decks: [{ deckId: "sums", title: "Sums to 10", schoolYears: [0, 1, 2, 3, 4, 5], topics: ["maths-add-within10"] }],
      options: { pairs: 6 },
      assets: {},
    },
  ],
};

/** What an Alien Match answer card says: the right option's text (shared/selection/pairs.py `pair_label`). */
function pairLabel(activity: FakeActivity): string | null {
  const right = activity.answerSpecification.accepted[0];
  const options = (activity.activityPayload as { options?: { id: string; text?: string }[] }).options ?? [];
  return options.find((o) => o.id === right)?.text ?? null;
}

export interface FakePlayItem {
  itemId: string;
  activity: FakeActivity;
  status: "UNRESOLVED" | "SUCCEEDED" | "FAILED";
  attempts: { n: number; answer: string; correct: boolean }[];
}

export interface FakePlay {
  playId: string;
  gameId: string;
  deckId: string;
  gamesVersion: string;
  status: "IN_PROGRESS" | "FINISHED";
  revision: number;
  createdAt: string;
  finishedAt?: string;
  items: FakePlayItem[];
}

export interface FakePlayState {
  plays: FakePlay[];
  games: Record<string, { plays: number; bestScore: number; lastPlayedAt: string }>;
  cards: Record<string, { box: number; dueAt: string }>;
}

export function emptyPlays(): FakePlayState {
  return { plays: [], games: {}, cards: {} };
}

/** A new play: the deck's cards that are due (or new) first, then the others. */
export function newPlay(body: Record<string, unknown>, state: FakePlayState, now: string): FakePlay {
  const due = (a: FakeActivity) => (state.cards[a.activityId]?.dueAt ?? "") <= now;
  const ordered = [...FLASHCARD_ACTIVITIES.filter(due), ...FLASHCARD_ACTIVITIES.filter((a) => !due(a))];
  return {
    playId: String(body.playId),
    gameId: String(body.gameId),
    deckId: String(body.deckId),
    gamesVersion: String(body.gamesVersion),
    status: "IN_PROGRESS",
    revision: 0,
    createdAt: now,
    items: ordered.map((activity, i) => ({ itemId: `i-${String(i + 1).padStart(2, "0")}`, activity, status: "UNRESOLVED", attempts: [] })),
  };
}

function score(play: FakePlay) {
  const succeeded = play.items.filter((i) => i.status === "SUCCEEDED").length;
  const failed = play.items.filter((i) => i.status === "FAILED").length;
  return { answered: succeeded + failed, succeeded, failed };
}

export function playSummary(play: FakePlay) {
  const { items: _items, ...rest } = play;
  return { ...rest, score: score(play) };
}

export function playView(play: FakePlay, state: FakePlayState) {
  return {
    ...playSummary(play),
    items: play.items.map((item) => ({
      itemId: item.itemId,
      subject: "maths",
      topicId: "maths-add-within10",
      ...item.activity,
      clips: {},
      status: item.status,
      attempts: item.attempts,
      withdrawn: false,
      resolved: null,
      ...(play.gameId === "flashcards" ? { box: state.cards[item.activity.activityId]?.box ?? 1 } : {}),
      ...(play.gameId === "alien-match" ? { pair: pairLabel(item.activity) } : {}),
    })),
  };
}

/** R79 on the fake: each answer judged in order, then (finish) the play closed, GAME and the cards updated. */
export function applyAnswers(play: FakePlay, state: FakePlayState, body: { answers: Record<string, unknown>[]; finish?: boolean }, now: string) {
  const results: Record<string, unknown>[] = [];
  for (const answer of body.answers) {
    const itemId = String(answer.itemId);
    const n = Number(answer.n);
    const item = play.items.find((i) => i.itemId === itemId);
    if (play.status !== "IN_PROGRESS") results.push({ itemId, n, result: "REJECTED", code: "PLAY_FINISHED" });
    else if (item === undefined) results.push({ itemId, n, result: "REJECTED", code: "ITEM_NOT_FOUND" });
    else if (item.attempts.some((a) => a.n === n)) {
      results.push({ itemId, n, result: "ALREADY_APPLIED", correct: item.attempts.find((a) => a.n === n)?.correct, itemStatus: item.status });
    } else if (item.status !== "UNRESOLVED") results.push({ itemId, n, result: "REJECTED", code: "ITEM_RESOLVED" });
    else if (n !== item.attempts.length + 1) results.push({ itemId, n, result: "REJECTED", code: "OUT_OF_ORDER" });
    else {
      const correct = item.activity.answerSpecification.accepted.includes(String(answer.answer));
      item.attempts.push({ n, answer: String(answer.answer), correct });
      item.status = correct ? "SUCCEEDED" : n >= LIMITS.games.attemptsPerItem ? "FAILED" : "UNRESOLVED";
      results.push({ itemId, n, result: "APPLIED", correct, itemStatus: item.status });
    }
  }
  let cards: { activityId: string; box: number; dueAt: string }[] | undefined;
  if (body.finish === true && play.status === "IN_PROGRESS") {
    for (const item of play.items) if (item.status === "UNRESOLVED" && item.attempts.length > 0) item.status = "FAILED";
    play.status = "FINISHED";
    play.finishedAt = now;
    const best = score(play).succeeded;
    const game = state.games[play.gameId];
    state.games[play.gameId] = { plays: (game?.plays ?? 0) + 1, bestScore: Math.max(game?.bestScore ?? 0, best), lastPlayedAt: now };
    if (play.gameId === "flashcards") {
      cards = [];
      for (const item of play.items) {
        if (item.status === "UNRESOLVED") continue;
        const id = item.activity.activityId;
        const box = nextBox(state.cards[id]?.box, rightFirstTime(item.status, item.attempts));
        state.cards[id] = { box, dueAt: dueAt(box, new Date(now)) };
        cards.push({ activityId: id, ...state.cards[id] });
      }
      cards.sort((a, b) => a.activityId.localeCompare(b.activityId));
    }
  }
  play.revision += 1;
  return { results, play: playSummary(play), ...(cards !== undefined ? { cards } : {}) };
}

/** R2 on the fake: the topics the plays resolved, and each game finished. */
export function progress(state: FakePlayState) {
  const resolved = state.plays.flatMap((p) => p.items).filter((i) => i.status !== "UNRESOLVED");
  const summaries =
    resolved.length === 0
      ? []
      : [
          {
            subject: "maths",
            topicId: "maths-add-within10",
            completed: resolved.length,
            succeeded: resolved.filter((i) => i.status === "SUCCEEDED").length,
            failed: resolved.filter((i) => i.status === "FAILED").length,
            lastResolvedAt: state.plays.at(-1)?.createdAt ?? "",
          },
        ];
  const games = Object.entries(state.games).map(([gameId, g]) => ({ gameId, ...g }));
  return { summaries, games, planets: {}, badges: {} };
}
