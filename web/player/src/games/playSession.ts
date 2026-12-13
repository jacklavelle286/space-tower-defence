// One go at a game outside a run (scope-more-games.md §3.2; MG1 server, MG3 player).
//
// Starting: R77 with a playId made here and kept until a definite answer, so a lost response and a retry make one play
// (as R8 does for a run). It claims the account's one lease; the lease is then renewed and released as a run's is.
// A stale games version (CONTENT_VERSION_UNSUPPORTED) reads the registry again and tries once more with a new playId.
//
// Answering: the browser judges at once and the answers go to R79 in batches through the account's serial queue (so
// they never overtake a lease request). An answer not yet acknowledged is sent again with the next batch; the server
// answers ALREADY_APPLIED for one it has. The finish (`finish: true`) is sent once everything else is in.
import { LIMITS, type ApiResult } from "@scd/shared";
import type { PlayerApi } from "../api/playerApi";
import { claimRefusal, type PlayLease } from "../run/lease";
import type { SyncQueue } from "../sync/queue";
import { findDeck, type GamesRegistry } from "./registry";
import { parseAnswersReply, parseStartPlay, type AnswersReply, type PlayAnswer, type PlayView } from "./types";

export type StartOutcome =
  | { kind: "ok"; play: PlayView }
  | { kind: "takeover-confirm"; playId: string; deviceLabel: string }
  | { kind: "elsewhere"; deviceLabel: string; retryAfterSeconds: number }
  /** BANK_NOT_READY, AGE_OUT_OF_RANGE, or NO_DECK (the deck or its game is no longer on). */
  | { kind: "unavailable"; reason: string }
  | { kind: "upgrade" }
  | { kind: "auth-required" }
  /** `retryPlayId`: no definite answer, so the next try sends the same playId. */
  | { kind: "failed"; retryPlayId?: string };

export interface StartDeps {
  api: Pick<PlayerApi, "startPlay">;
  queue: Pick<SyncQueue, "control">;
  lease: Pick<PlayLease, "sessionId" | "deviceLabel" | "adopt">;
  loadGames: () => Promise<GamesRegistry | null>;
  newId?: () => string;
}

function indefinite(result: ApiResult<unknown>): boolean {
  if (result.kind === "network") return true;
  if (result.kind !== "error") return false;
  return result.status >= 500 || result.status === 429 || result.code === "THROTTLED";
}

function reason(result: ApiResult<unknown>): string {
  if (result.kind !== "error" || typeof result.body !== "object" || result.body === null) return "";
  const details = (result.body as { error?: { details?: { reason?: unknown } } }).error?.details;
  return typeof details?.reason === "string" ? details.reason : "";
}

export async function startPlay(
  deps: StartDeps,
  choice: { gameId: string; deckId: string },
  options: { playId?: string; takeover?: boolean; guest?: { schoolYear: number } } = {},
): Promise<StartOutcome> {
  const newId = deps.newId ?? (() => crypto.randomUUID());
  let playId = options.playId ?? newId();
  const keep = options.playId !== undefined ? { retryPlayId: options.playId } : {};
  for (let round = 0; round < 2; round += 1) {
    let registry: GamesRegistry | null;
    try {
      registry = await deps.loadGames();
    } catch {
      return { kind: "failed", ...keep };
    }
    if (registry === null || findDeck(registry, choice.gameId, choice.deckId) === null) return { kind: "unavailable", reason: "NO_DECK" };
    const result = await deps.queue.control(() =>
      deps.api.startPlay({
        playId,
        gameId: choice.gameId,
        deckId: choice.deckId,
        gamesVersion: registry.version,
        sessionId: deps.lease.sessionId,
        deviceLabel: deps.lease.deviceLabel,
        ...(options.takeover ? { takeover: true } : {}),
        ...(options.guest !== undefined ? { guest: options.guest } : {}),
      }),
    );
    if (result.kind === "ok") {
      try {
        const started = parseStartPlay(result.body);
        deps.lease.adopt(started.play.playId, started.session);
        return { kind: "ok", play: started.play };
      } catch {
        return { kind: "failed" };
      }
    }
    const code = result.kind === "error" ? result.code : null;
    if (code === "CONTENT_VERSION_UNSUPPORTED") {
      if (round === 1) return { kind: "upgrade" };
      playId = newId();
      continue;
    }
    if (code === "CONTENT_UNAVAILABLE") return { kind: "unavailable", reason: reason(result) };
    if (code === "VALIDATION_FAILED") return { kind: "unavailable", reason: "NO_DECK" };
    const refusal = claimRefusal(result);
    if (refusal.kind === "takeover-confirm") return { kind: "takeover-confirm", playId, deviceLabel: refusal.deviceLabel };
    if (refusal.kind === "elsewhere") return refusal;
    if (refusal.kind === "auth-required") return { kind: "auth-required" };
    return indefinite(result) ? { kind: "failed", retryPlayId: playId } : { kind: "failed" };
  }
  return { kind: "failed" };
}

export type SendOutcome =
  /** `reply` is null when there was nothing to send. */
  | { kind: "ok"; reply: AnswersReply | null }
  /** Another browser holds the lease now: nothing more can be saved from here. */
  | { kind: "stale" }
  | { kind: "auth-required" }
  | { kind: "failed" };

/** The answers of one play on their way to R79. */
export class PlayAnswers {
  readonly playId: string;
  #pending: PlayAnswer[] = [];
  readonly #api: Pick<PlayerApi, "postPlayAnswers">;
  readonly #queue: Pick<SyncQueue, "control">;
  readonly #lease: Pick<PlayLease, "sessionId" | "held">;
  readonly #now: () => string;

  constructor(options: {
    playId: string;
    api: Pick<PlayerApi, "postPlayAnswers">;
    queue: Pick<SyncQueue, "control">;
    lease: Pick<PlayLease, "sessionId" | "held">;
    now?: () => string;
  }) {
    this.playId = options.playId;
    this.#api = options.api;
    this.#queue = options.queue;
    this.#lease = options.lease;
    this.#now = options.now ?? (() => new Date().toISOString().replace(/\.\d{3}Z$/u, "Z"));
  }

  /** Answers judged here and not yet acknowledged by the server. */
  get pending(): number {
    return this.#pending.length;
  }

  /** One answer, kept until the server has it. */
  add(itemId: string, n: number, answer: string): void {
    this.#pending.push({ itemId, n, answer, clientTime: this.#now() });
  }

  /** Send what is pending (at most a batch at a time); with `finish`, close the play once all of it is in. */
  async send(finish = false): Promise<SendOutcome> {
    for (;;) {
      const held = this.#lease.held;
      if (held === null || held.runId !== this.playId) return { kind: "stale" };
      const batch = this.#pending.slice(0, LIMITS.games.answersPerBatch);
      const last = batch.length === this.#pending.length;
      if (batch.length === 0 && !finish) return { kind: "ok", reply: null };
      const body = { sessionId: this.#lease.sessionId, generation: held.generation, answers: batch, ...(finish && last ? { finish: true } : {}) };
      const result = await this.#queue.control(() => this.#api.postPlayAnswers(this.playId, body));
      if (result.kind !== "ok") {
        if (result.kind === "error" && result.code === "STALE_SESSION") return { kind: "stale" };
        if (result.kind === "auth-required" || result.kind === "identity-changed") return { kind: "auth-required" };
        return { kind: "failed" };
      }
      let reply: AnswersReply;
      try {
        reply = parseAnswersReply(result.body);
      } catch {
        return { kind: "failed" };
      }
      // Every answer of the batch has a definite result (a refusal is final too): it leaves the outbox.
      this.#pending = this.#pending.slice(batch.length);
      if (last) return { kind: "ok", reply };
    }
  }
}
