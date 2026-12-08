// Starting a play (R77) and sending its answers (R79): the refusals in words, one retry with a new playId for a stale
// games version, the same playId kept after no definite answer, batches of at most 20, and a lease lost to another
// browser.
import type { ApiResult } from "@scd/shared";
import { describe, expect, it, vi } from "vitest";
import { DEV_REGISTRY } from "../dev/fakePlays";
import { PlayAnswers, startPlay, type StartDeps } from "./playSession";
import { parseRegistry } from "./registry";

const LEASE_VIEW = { sessionId: "s", generation: 2, leaseExpiresAt: "x", leaseSeconds: 180, renewAfterSeconds: 60 };
const PLAY = { playId: "p1", gameId: "flashcards", deckId: "adding", gamesVersion: "g1", status: "IN_PROGRESS", revision: 0, score: { answered: 0, succeeded: 0, failed: 0 }, items: [] };
const error = (status: number, code: string, details?: unknown): ApiResult<unknown> => ({ kind: "error", status, code, body: { error: { code, details } } });

function deps(answers: ApiResult<unknown>[]): StartDeps & { bodies: unknown[]; adopt: ReturnType<typeof vi.fn> } {
  const bodies: unknown[] = [];
  const adopt = vi.fn();
  const ids = ["id-1", "id-2", "id-3"];
  return {
    bodies,
    adopt,
    api: {
      startPlay: async (body) => {
        bodies.push(body);
        return answers.shift() ?? { kind: "network", reason: "failed" };
      },
    },
    queue: { control: (send) => send() } as StartDeps["queue"],
    lease: { sessionId: "s", deviceLabel: "Chrome on Linux", adopt },
    loadGames: async () => parseRegistry(DEV_REGISTRY, "g1"),
    newId: () => ids.shift() ?? "id-x",
  };
}

describe("startPlay", () => {
  it("starts a play and adopts the lease it claimed", async () => {
    const d = deps([{ kind: "ok", status: 201, body: { play: PLAY, session: LEASE_VIEW } }]);
    const outcome = await startPlay(d, { gameId: "flashcards", deckId: "adding" });
    expect(outcome.kind).toBe("ok");
    expect(d.bodies).toEqual([
      { playId: "id-1", gameId: "flashcards", deckId: "adding", gamesVersion: "g1", sessionId: "s", deviceLabel: "Chrome on Linux" },
    ]);
    expect(d.adopt).toHaveBeenCalledWith("p1", LEASE_VIEW);
  });

  it("tries once more with a new playId when the games version moved, then asks for a reload", async () => {
    const d = deps([error(409, "CONTENT_VERSION_UNSUPPORTED"), error(409, "CONTENT_VERSION_UNSUPPORTED")]);
    expect(await startPlay(d, { gameId: "flashcards", deckId: "adding" })).toEqual({ kind: "upgrade" });
    expect(d.bodies.map((b) => (b as { playId: string }).playId)).toEqual(["id-1", "id-2"]);
  });

  it("says why it cannot start", async () => {
    const cases: [ApiResult<unknown>, unknown][] = [
      [error(409, "CONTENT_UNAVAILABLE", { reason: "BANK_NOT_READY" }), { kind: "unavailable", reason: "BANK_NOT_READY" }],
      [error(409, "TAKEOVER_CONFIRM_REQUIRED", { deviceLabel: "Edge on Windows" }), { kind: "takeover-confirm", playId: "id-1", deviceLabel: "Edge on Windows" }],
      [error(409, "ACTIVE_SESSION_ELSEWHERE", { deviceLabel: "an iPad", retryAfterSeconds: 90 }), { kind: "elsewhere", deviceLabel: "an iPad", retryAfterSeconds: 90 }],
      [{ kind: "network", reason: "failed" }, { kind: "failed", retryPlayId: "id-1" }], // no definite answer: keep the playId
      [error(400, "VALIDATION_FAILED"), { kind: "unavailable", reason: "NO_DECK" }],
    ];
    for (const [answer, expected] of cases) expect(await startPlay(deps([answer]), { gameId: "flashcards", deckId: "adding" })).toEqual(expected);
    expect(await startPlay(deps([]), { gameId: "flashcards", deckId: "gone" })).toEqual({ kind: "unavailable", reason: "NO_DECK" });
  });
});

describe("PlayAnswers", () => {
  const reply = (finish: boolean) => ({
    kind: "ok" as const,
    status: 200,
    body: { results: [], play: { ...PLAY, status: finish ? "FINISHED" : "IN_PROGRESS" } },
  });

  it("sends in batches of 20 through the queue, the finish with the last", async () => {
    const sent: { answers: unknown[]; finish?: boolean }[] = [];
    const answers = new PlayAnswers({
      playId: "p1",
      api: { postPlayAnswers: async (_id, body) => (sent.push(body), reply(body.finish === true)) },
      queue: { control: (send: () => Promise<ApiResult<unknown>>) => send() } as never,
      lease: { sessionId: "s", held: { runId: "p1", generation: 2 } },
      now: () => "2026-12-08T10:00:00Z",
    });
    for (let i = 1; i <= 25; i += 1) answers.add(`i-${String(i).padStart(2, "0")}`, 1, "a");
    const outcome = await answers.send(true);
    expect(outcome.kind).toBe("ok");
    expect(sent.map((b) => [b.answers.length, b.finish])).toEqual([
      [20, undefined],
      [5, true],
    ]);
    expect(answers.pending).toBe(0);
    expect(await answers.send()).toEqual({ kind: "ok", reply: null }); // nothing left
  });

  it("keeps an answer the server did not get, and stops when another browser holds the lease", async () => {
    let fail = true;
    const answers = new PlayAnswers({
      playId: "p1",
      api: { postPlayAnswers: async () => (fail ? { kind: "network", reason: "failed" } : error(409, "STALE_SESSION")) },
      queue: { control: (send: () => Promise<ApiResult<unknown>>) => send() } as never,
      lease: { sessionId: "s", held: { runId: "p1", generation: 2 } },
    });
    answers.add("i-01", 1, "a");
    expect((await answers.send()).kind).toBe("failed");
    expect(answers.pending).toBe(1);
    fail = false;
    expect(await answers.send()).toEqual({ kind: "stale" });
  });
});
