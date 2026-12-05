// The boss trial in the browser (Stage AB, AB4): the page's Check button runs game-core's bossTrial in a Web Worker,
// on the live ruleset with the boss added and the live planet, so the owner sees the result before publishing. The
// publisher runs the same trial again (game-data-check) and is the one that decides.
import { bossTrial, parsePlanet, parseRuleset, type Boss, type BossTrialResult, type BossTrialVariant } from "@scd/game-core";

export type TrialRequest = {
  /** The live ruleset as R46 sent it, and the live planet document. */
  readonly ruleset: unknown;
  readonly planet: unknown;
  readonly bossId: string;
  readonly boss: Boss;
  readonly wave: number;
};
export type TrialReply =
  | { readonly type: "variant"; readonly variant: BossTrialVariant }
  | { readonly type: "done"; readonly result: BossTrialResult }
  | { readonly type: "error"; readonly message: string };

/** Runs one trial, telling `post` about each variant as it finishes (the worker's body; tests call it directly). */
export function runTrial(request: TrialRequest, post: (reply: TrialReply) => void): void {
  try {
    const raw = request.ruleset as { bosses?: Record<string, unknown> };
    const ruleset = parseRuleset({ ...raw, bosses: { ...(raw.bosses ?? {}), [request.bossId]: request.boss } });
    const planet = parsePlanet(request.planet, ruleset);
    const result = bossTrial(ruleset, planet, request.bossId, { wave: request.wave, onVariant: (variant) => post({ type: "variant", variant }) });
    post({ type: "done", result });
  } catch (error) {
    post({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
}

/** What the page needs from a worker; tests pass one that runs on the main thread. */
export interface TrialWorker {
  postMessage(message: TrialRequest): void;
  onmessage: ((event: MessageEvent<TrialReply>) => void) | null;
  terminate(): void;
}

export function browserTrialWorker(): TrialWorker {
  return new Worker(new URL("./trial.worker.ts", import.meta.url), { type: "module" }) as unknown as TrialWorker;
}

/** A worker that runs the trial on the main thread, for tests. */
export function inlineTrialWorker(): TrialWorker {
  const worker: TrialWorker = {
    onmessage: null,
    postMessage(message) {
      queueMicrotask(() => runTrial(message, (reply) => worker.onmessage?.({ data: reply } as MessageEvent<TrialReply>)));
    },
    terminate() {
      worker.onmessage = null;
    },
  };
  return worker;
}
