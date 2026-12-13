// Shapes of the play routes the games read (R77-R79; scope-more-games.md §3.2; api/shared/plays.py), with small
// parsers: every response is untrusted until it has the fields the screen relies on.
import { ResponseShapeError, parseLease, type LeaseView } from "../run/types";

/** R77 request (contracts/schemas/play-start.schema.json). */
export interface StartPlayBody {
  playId: string;
  gameId: string;
  deckId: string;
  gamesVersion: string;
  sessionId: string;
  deviceLabel: string;
  takeover?: boolean;
  difficulty?: "EASY" | "HARD";
  /** Colony Run's second player (PG4, PD6): a guest with a school year (0 Reception ... 5 Year 5). */
  guest?: { schoolYear: number };
}

/** One answer the browser judged (R79's `answers[]`). The server judges it again. */
export interface PlayAnswer {
  itemId: string;
  n: number;
  answer: string;
  clientTime?: string;
}

/** R79 request (contracts/schemas/play-answers.schema.json). */
export interface PlayAnswersBody {
  sessionId: string;
  generation: number;
  answers: PlayAnswer[];
  finish?: boolean;
}

export type ItemStatus = "UNRESOLVED" | "SUCCEEDED" | "FAILED" | "VOIDED";

/** One question of a play, as R77 and R78 send it (plays.item_entry): the run pack's definition fields when not withdrawn. */
export interface PlayItem {
  itemId: string;
  subject: string;
  topicId: string;
  activityId: string;
  activityVersion: string;
  status: ItemStatus;
  attempts: { n: number; answer: string; correct: boolean }[];
  withdrawn: boolean;
  clips: Record<string, string>;
  presentation?: { optionOrder?: string[]; tileOrder?: string[] };
  interactionType?: string;
  prompt?: { text?: string };
  activityPayload?: unknown;
  answerSpecification?: { accepted?: string[]; caseSensitive?: boolean };
  additionalSteps?: unknown[];
  /** Mission Flashcards: the card's box (1-3) as stored when read (MG3). */
  box?: number;
  /** Alien Match: what the item's answer card says (MG4; null when it cannot be a pair, e.g. withdrawn). */
  pair?: string | null;
}

export interface PlayScore {
  answered: number;
  succeeded: number;
  failed: number;
}

/** R77's and R78's `play` (plays.play_view); R79 answers with the same fields less `items`. */
export interface PlaySummary {
  playId: string;
  gameId: string;
  deckId: string;
  gamesVersion: string;
  status: "IN_PROGRESS" | "FINISHED";
  revision: number;
  score: PlayScore;
  finishedAt?: string;
  /** Rocket Countdown (MG5): the countdown pinned at the start, by the child's school year (D4). */
  countdownSeconds?: number;
}

export interface PlayView extends PlaySummary {
  items: PlayItem[];
  /** Colony Run (PG4): a guest's questions for their school year, judged here only and never sent (R79 refuses them). */
  guest?: { schoolYear: number; items: PlayItem[] };
}

/** One answer's result in R79 (plays.apply_answers). */
export interface AnswerResult {
  itemId: string;
  n: number;
  result: "APPLIED" | "ALREADY_APPLIED" | "REJECTED";
  correct?: boolean;
  itemStatus?: ItemStatus;
  outcome?: "VOIDED";
  code?: string;
}

/** Where a Flashcards card went at the finish (R79 `cards`, MG3). */
export interface CardView {
  activityId: string;
  box: number;
  dueAt: string;
}

export interface AnswersReply {
  results: AnswerResult[];
  play: PlaySummary;
  cards?: CardView[];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const isString = (v: unknown): v is string => typeof v === "string";

function need(ok: boolean, what: string): void {
  if (!ok) throw new ResponseShapeError(`unexpected response: ${what}`);
}

function checkSummary(p: Record<string, unknown>): void {
  need(isString(p.playId) && isString(p.gameId) && isString(p.deckId) && isString(p.status), "play fields");
  need(isObject(p.score) && isInt(p.score.succeeded) && isInt(p.score.answered), "play score");
  need(p.countdownSeconds === undefined || (isInt(p.countdownSeconds) && p.countdownSeconds > 0), "countdown");
}

export function parsePlayView(body: unknown): PlayView {
  need(isObject(body), "play");
  const p = body as Record<string, unknown>;
  checkSummary(p);
  need(Array.isArray(p.items), "play items");
  const guest = p.guest;
  need(guest === undefined || (isObject(guest) && isInt(guest.schoolYear) && Array.isArray(guest.items)), "guest");
  const guestItems = guest === undefined ? [] : ((guest as Record<string, unknown>).items as unknown[]);
  for (const item of [...(p.items as unknown[]), ...guestItems]) {
    need(isObject(item) && isString(item.itemId) && isString(item.activityId) && isString(item.status), "play item");
    const i = item as Record<string, unknown>;
    need(Array.isArray(i.attempts) && isObject(i.clips) && typeof i.withdrawn === "boolean", "play item fields");
    for (const a of i.attempts as unknown[]) need(isObject(a) && isInt(a.n) && isString(a.answer) && typeof a.correct === "boolean", "attempt");
    need(i.box === undefined || isInt(i.box), "card box");
    need(i.pair === undefined || i.pair === null || isString(i.pair), "pair label");
  }
  return body as unknown as PlayView;
}

/** R77: the play and the lease it claimed. */
export function parseStartPlay(body: unknown): { play: PlayView; session: LeaseView } {
  need(isObject(body), "start play");
  const b = body as Record<string, unknown>;
  return { play: parsePlayView(b.play), session: parseLease(b.session) };
}

export function parseAnswersReply(body: unknown): AnswersReply {
  need(isObject(body), "answers reply");
  const b = body as Record<string, unknown>;
  need(Array.isArray(b.results) && isObject(b.play), "answers reply fields");
  for (const r of b.results as unknown[]) need(isObject(r) && isString(r.itemId) && isInt(r.n) && isString(r.result), "answer result");
  checkSummary(b.play as Record<string, unknown>);
  if (b.cards !== undefined) {
    need(Array.isArray(b.cards), "cards");
    for (const c of b.cards as unknown[]) need(isObject(c) && isString(c.activityId) && isInt(c.box) && isString(c.dueAt), "card");
  }
  return body as unknown as AnswersReply;
}
