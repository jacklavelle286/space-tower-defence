// DEVELOPMENT AND TESTS ONLY. The play routes (R77-R79) and R2's `games` for the fake run server (MG3), small: one
// made-up deck of six questions, judged as the server judges (exact equality with the accepted answers), with the
// server's three boxes (the browser's copy of the rule, games/flashcards/boxes.ts). The registry the development
// backend serves (devServices.ts) names two Flashcards decks of it, so the deck chooser can be tried, and one Alien
// Match deck (MG4: each item says what its answer card shows, as plays.play_view does; the six answers differ), and
// one Rocket Countdown deck of typed sums (MG5: the play pins its countdown by the child's school year, as R77 does),
// and one Word Lab spell deck of letter-building words (MG6), one of them with a sound tile ("sh") and one with two
// of the same letter ("moon"), and Word Lab punctuate and fix decks (MG7): sentences to put marks in, and for fix
// those sentences between grammar multiple-choice questions. And one Colony Run deck of sums (PG2).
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

/** Made-up typed sums for the dev Rocket Countdown deck. Not content: never seeded or published. */
export const ROCKET_ACTIVITIES: readonly FakeActivity[] = [
  [1, 1], [2, 2], [3, 1], [2, 4], [5, 1], [3, 3], [4, 4], [6, 2], [5, 4], [7, 3], [6, 6], [8, 1],
].map(([a, b], index) => ({
  activityId: `dev-rocket-${index + 1}`,
  activityVersion: "20261208T120000Z",
  interactionType: "TYPED",
  prompt: { text: `What is ${a} + ${b}?` },
  activityPayload: { mode: "NUMERIC", maxLength: 2 },
  answerSpecification: { accepted: [String((a ?? 0) + (b ?? 0))] },
}));

/** Made-up words to build for the dev Word Lab deck, with existing pictures as cues. Not content: never published. */
export const SPELL_ACTIVITIES: readonly FakeActivity[] = (
  [
    // The tiles jumbled, as a play's tileOrder shows them (selection/plan.py): never in the word's order.
    ["cat", "pic-cat", "a cat", ["a", "o", "t", "c"]],
    ["dog", "pic-dog", "a dog", ["g", "u", "d", "o"]],
    ["fish", "pic-fish", "a fish", ["sh", "i", "s", "f"]],
    ["moon", "pic-moon", "the moon", ["o", "n", "m", "o"]],
    ["hat", "pic-hat", "a hat", ["t", "e", "h", "a"]],
    ["fox", "pic-fox", "a fox", ["x", "i", "o", "f"]],
  ] as const
).map(([word, assetId, alt, letters], index) => ({
  activityId: `dev-spell-${index + 1}`,
  activityVersion: "20261208T120000Z",
  interactionType: "ARRANGE",
  prompt: { text: "Build the word." },
  activityPayload: {
    mode: "LETTERS",
    slots: word === "fish" ? 3 : word.length,
    cue: { assetId, alt },
    tiles: letters.map((value, i) => ({ id: `t${i + 1}`, value })),
  },
  answerSpecification: { accepted: [word] },
}));

/** Made-up sentences for the dev Word Lab punctuate deck (MG7): the words, the marks offered, the right answer. */
export const PUNCTUATE_ACTIVITIES: readonly FakeActivity[] = (
  [
    [["We", "packed", "eggs", "milk", "and", "bread"], ["stop", "comma", "question"], "3=comma;6=stop", "Put in the missing marks."],
    [["Where", "is", "the", "rocket"], ["stop", "question", "exclaim"], "4=question", "Put in the missing mark."],
    [["Later", "that", "day", "we", "landed."], ["stop", "comma"], "3=comma", "Where does the comma go?"],
    [["What", "a", "big", "moon"], ["stop", "question", "exclaim"], "4=exclaim", "Put in the missing mark."],
    [["The", "aliens", "landed", "Then", "they", "waved."], ["stop", "comma", "question"], "3=stop", "Where does the sentence end?"],
    [["Pip", "found", "a", "map", "a", "torch", "and", "a", "rope"], ["stop", "comma"], "4=comma;6=comma;9=stop", "Put in the missing marks."],
  ] as const
).map(([words, marks, answer, prompt], index) => ({
  activityId: `dev-punctuate-${index + 1}`,
  activityVersion: "20261208T120000Z",
  interactionType: "PUNCTUATE",
  prompt: { text: prompt },
  activityPayload: { words: [...words], marks: [...marks] },
  answerSpecification: { accepted: [answer] },
}));

/** Made-up grammar questions for the dev Word Lab fix deck, between the sentences (MG7). */
export const FIX_ACTIVITIES: readonly FakeActivity[] = [
  ...PUNCTUATE_ACTIVITIES.slice(0, 3),
  ...(
    [
      ["Which word fits? ___ alien waved.", "An", ["A", "An", "The", "Some"]],
      ["Which word is the verb? The robot zoomed away.", "zoomed", ["robot", "zoomed", "away", "The"]],
      ["Which word fits? We hid ___ the meteor hit.", "when", ["when", "so", "but", "or"]],
    ] as const
  ).map(([question, right, options], index) => {
    const ids = ["a", "b", "c", "d"];
    return {
      activityId: `dev-fix-${index + 1}`,
      activityVersion: "20261208T120000Z",
      interactionType: "MULTIPLE_CHOICE",
      prompt: { text: question },
      activityPayload: { optionStyle: "WORD", options: options.map((text, i) => ({ id: ids[i] ?? "x", text })) },
      answerSpecification: { accepted: [ids[(options as readonly string[]).indexOf(right)] ?? "a"] },
      presentation: { optionOrder: ids },
    };
  }),
];

/** Made-up sums for the dev Colony Run deck (PG2): the six Flashcards questions and six more, enough for a level's
 * gates and crystals. Not content: never seeded or published. */
export const COLONY_ACTIVITIES: readonly FakeActivity[] = [
  ...FLASHCARD_ACTIVITIES,
  ...[
    ["7 + 2", "9", ["7", "8", "9", "10"]],
    ["3 + 3", "6", ["5", "6", "7", "8"]],
    ["8 + 2", "10", ["8", "9", "10", "11"]],
    ["4 + 1", "5", ["3", "4", "5", "6"]],
    ["2 + 6", "8", ["6", "7", "8", "9"]],
    ["5 + 2", "7", ["5", "6", "7", "8"]],
  ].map(([sum, right, options], index) => {
    const choices = options as string[];
    const ids = ["a", "b", "c", "d"];
    return {
      activityId: `dev-colony-${index + 1}`,
      activityVersion: "20261212T120000Z",
      interactionType: "MULTIPLE_CHOICE",
      prompt: { text: `What is ${sum as string}?` },
      activityPayload: { optionStyle: "NUMERAL", options: choices.map((text, i) => ({ id: ids[i] ?? "x", text })) },
      answerSpecification: { accepted: [ids[choices.indexOf(right as string)] ?? "a"] },
      presentation: { optionOrder: ids },
    };
  }),
];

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
    {
      gameId: "rocket-countdown",
      enabled: true,
      decks: [{ deckId: "quick-sums", title: "Quick sums", schoolYears: [0, 1, 2, 3, 4, 5], topics: ["maths-add-within10"] }],
      options: { countdownSeconds: 60, youngCountdownSeconds: 90 },
      assets: {},
    },
    {
      gameId: "word-lab",
      enabled: true,
      decks: [
        { deckId: "spell-it", title: "Build words", schoolYears: [0, 1, 2, 3, 4, 5], topics: ["spelling-cvc-build"], mode: "spell" },
        { deckId: "marks", title: "Full stops and commas", schoolYears: [3, 4, 5], topics: ["grammar-sentence-punctuation"], mode: "punctuate" },
        { deckId: "fix-it", title: "Fix the sentence", schoolYears: [3, 4, 5], topics: ["grammar-sentence-punctuation"], mode: "fix" },
      ],
      options: {},
      assets: {},
    },
    {
      gameId: "colony-run",
      enabled: true,
      decks: [{ deckId: "moon-sums", title: "Sums to 10", schoolYears: [0, 1, 2, 3, 4, 5], topics: ["maths-add-within10"] }],
      options: {},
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
  countdownSeconds?: number;
  items: FakePlayItem[];
  /** Colony Run's guest (PG4): their questions, never judged or counted here (as the server). */
  guest?: { schoolYear: number; items: FakePlayItem[] };
}

export interface FakePlayState {
  plays: FakePlay[];
  games: Record<string, { plays: number; bestScore: number; lastPlayedAt: string }>;
  cards: Record<string, { box: number; dueAt: string }>;
}

export function emptyPlays(): FakePlayState {
  return { plays: [], games: {}, cards: {} };
}

/** A Rocket Countdown play's countdown: the young one up to Year 2 (D4; games.countdown_seconds). */
function countdownFor(schoolYear: number | undefined): number {
  const rocket = DEV_REGISTRY.games.find((g) => g.gameId === "rocket-countdown")!.options as Record<string, number>;
  return (schoolYear ?? 0) <= 2 ? (rocket.youngCountdownSeconds ?? 90) : (rocket.countdownSeconds ?? 60);
}

/** Word Lab's questions by the deck's mode. */
function wordLabActivities(deckId: string): readonly FakeActivity[] {
  const deck = DEV_REGISTRY.games.find((g) => g.gameId === "word-lab")?.decks.find((d) => d.deckId === deckId) as { mode?: string } | undefined;
  const mode = deck?.mode;
  return mode === "punctuate" ? PUNCTUATE_ACTIVITIES : mode === "fix" ? FIX_ACTIVITIES : SPELL_ACTIVITIES;
}

/** A new play: the deck's cards that are due (or new) first, then the others; Rocket Countdown's typed sums; Word
 * Lab's words. */
export function newPlay(body: Record<string, unknown>, state: FakePlayState, now: string, schoolYear?: number): FakePlay {
  const due = (a: FakeActivity) => (state.cards[a.activityId]?.dueAt ?? "") <= now;
  const rocket = body.gameId === "rocket-countdown";
  const ordered = rocket
    ? ROCKET_ACTIVITIES
    : body.gameId === "word-lab"
      ? wordLabActivities(String(body.deckId))
      : body.gameId === "colony-run"
        ? COLONY_ACTIVITIES
        : [...FLASHCARD_ACTIVITIES.filter(due), ...FLASHCARD_ACTIVITIES.filter((a) => !due(a))];
  return {
    ...(rocket ? { countdownSeconds: countdownFor(schoolYear) } : {}),
    playId: String(body.playId),
    gameId: String(body.gameId),
    deckId: String(body.deckId),
    gamesVersion: String(body.gamesVersion),
    status: "IN_PROGRESS",
    revision: 0,
    createdAt: now,
    items: ordered.map((activity, i) => ({ itemId: `i-${String(i + 1).padStart(2, "0")}`, activity, status: "UNRESOLVED", attempts: [] })),
    ...(guestOf(body) !== null ? { guest: { schoolYear: guestOf(body) ?? 0, items: GUEST_ACTIVITIES.map((activity, i) => ({ itemId: `g-${String(i + 1).padStart(2, "0")}`, activity, status: "UNRESOLVED", attempts: [] })) } } : {}),
  };
}

/** R77's guest school year (Colony Run, PG4), or null. */
function guestOf(body: Record<string, unknown>): number | null {
  const guest = body.guest as { schoolYear?: unknown } | undefined;
  return body.gameId === "colony-run" && typeof guest?.schoolYear === "number" ? guest.schoolYear : null;
}

/** A guest's questions on the fake: the same sums as the child's, as other activities. */
const GUEST_ACTIVITIES: readonly FakeActivity[] = COLONY_ACTIVITIES.map((a, i) => ({ ...a, activityId: `dev-colony-guest-${i + 1}` }));

function score(play: FakePlay) {
  const succeeded = play.items.filter((i) => i.status === "SUCCEEDED").length;
  const failed = play.items.filter((i) => i.status === "FAILED").length;
  return { answered: succeeded + failed, succeeded, failed };
}

export function playSummary(play: FakePlay) {
  const { items: _items, guest: _guest, ...rest } = play;
  return { ...rest, score: score(play) };
}

function guestView(item: FakePlayItem) {
  return { itemId: item.itemId, subject: "maths", topicId: "maths-add-within10", ...item.activity, clips: {}, status: item.status, attempts: item.attempts, withdrawn: false, resolved: null };
}

export function playView(play: FakePlay, state: FakePlayState) {
  return {
    ...playSummary(play),
    ...(play.guest !== undefined ? { guest: { schoolYear: play.guest.schoolYear, items: play.guest.items.map(guestView) } } : {}),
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
