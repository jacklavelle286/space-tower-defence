// DEVELOPMENT AND TESTS ONLY. A stand-in for player-api's run routes (R7-R11, R13-R15) that keeps runs in memory
// (or in whatever the caller persists) and applies ops with game-core's reducer, the same rules the server mirrors.
// Used by the development backend (devServices.ts, `npm run dev` only, never in dist) and by the run screen tests.
//
// It is deliberately small: one wave set, one multiple-choice activity (the M1 seed, C25.5 Example B), one clip.
// A caller may pass a rotation of activities instead (slot 1 gets the first, slot 2 the second, …), which is how the
// Phase 37 picture and number activities are played locally (DEV_ACTIVITIES; devServices.ts `?devActivities=phase37`),
// and the Phase 38 types (PHASE38_ACTIVITIES; `?devActivities=phase38`).
// No selection, no bounds, no fencing beyond "the generation must match".
import { compileBattleConfig, initialRunState, reduce, type RunState } from "@scd/game-core";
import { sha256Hex } from "@scd/shared/audio";
import type { GameData } from "../game/gameData";
import { applyAnswers, emptyPlays, newPlay, playView, progress, type FakePlayState } from "./fakePlays";

export interface FakeClip {
  readonly clipKey: string;
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

export interface FakeReply {
  status: number;
  body: unknown;
}

interface StoredRun {
  runId: string;
  planetId: string;
  waveSetId: string;
  rulesetVersion: string;
  campaignVersion: string;
  createdAt: string;
  lastPlayedAt: string;
  state: RunState;
  recentOpIds: string[];
}

interface Lease {
  sessionId: string;
  generation: number;
  runId: string;
}

export interface FakeServerState {
  runs: StoredRun[];
  lease: Lease | null;
  /** MG3: plays, games and cards (absent from a state saved before MG3). */
  plays?: FakePlayState;
}

/** The M1 seed activity (content/seed/activities/ph-0102.json), as the pack would carry it. */
export const SEED_ACTIVITY = {
  activityId: "ph-0102",
  activityVersion: "20261115T120000Z",
  interactionType: "MULTIPLE_CHOICE",
  prompt: { text: "Listen. Which letters make this sound?" },
  activityPayload: {
    optionStyle: "GRAPHEME",
    options: [
      { id: "a", text: "s" },
      { id: "b", text: "sh" },
      { id: "c", text: "ch" },
      { id: "d", text: "th" },
    ],
  },
  answerSpecification: { accepted: ["b"] },
  presentation: { optionOrder: ["c", "a", "d", "b"] },
} as const;

/** One activity as the pack carries it (the allow-listed version fields plus the slot's presentation). */
export interface FakeActivity {
  readonly activityId: string;
  readonly activityVersion: string;
  readonly interactionType: string;
  readonly prompt: { readonly text: string };
  readonly activityPayload: unknown;
  readonly answerSpecification: { readonly accepted: readonly string[]; readonly caseSensitive?: boolean };
  readonly additionalSteps?: readonly unknown[];
  readonly presentation?: { readonly optionOrder?: readonly string[]; readonly tileOrder?: readonly string[] };
}

/** An activity in the rotation, and whether its slot has the prompt clip (phonics) or no sound. */
export interface FakeActivityEntry {
  readonly activity: FakeActivity;
  readonly promptClip: boolean;
}

const SEED_ENTRY: FakeActivityEntry = { activity: SEED_ACTIVITY, promptClip: true };

/**
 * Made-up local activities of the Phase 37 types, using existing art only (pic-*, dice-*). Not content: they are
 * never seeded or published, and exist so the run screen can be played with each type in `npm run dev`.
 */
export const DEV_ACTIVITIES: readonly FakeActivityEntry[] = [
  {
    activity: {
      activityId: "dev-picture-1",
      activityVersion: "20261115T120000Z",
      interactionType: "PICTURE_SELECT",
      prompt: { text: "Which one begins with s?" },
      activityPayload: {
        layout: "GRID",
        options: [
          { id: "a", assetId: "pic-cat", alt: "a cat" },
          { id: "b", assetId: "pic-sun", alt: "the sun" },
          { id: "c", assetId: "pic-pig", alt: "a pig" },
          { id: "d", assetId: "pic-dog", alt: "a dog" },
        ],
      },
      answerSpecification: { accepted: ["b"] },
      presentation: { optionOrder: ["c", "b", "d", "a"] },
    },
    promptClip: false,
  },
  {
    activity: {
      activityId: "dev-number-1",
      activityVersion: "20261115T120000Z",
      interactionType: "NUMBER_SELECT",
      prompt: { text: "How many dots?" },
      activityPayload: {
        numberSet: { kind: "RANGE", min: 0, max: 10, step: 1 },
        display: "TRACK",
        stimulus: { assetId: "dice-5", alt: "a dice with five dots" },
      },
      answerSpecification: { accepted: ["5"] },
    },
    promptClip: false,
  },
  {
    activity: {
      activityId: "dev-number-2",
      activityVersion: "20261115T120000Z",
      interactionType: "NUMBER_SELECT",
      prompt: { text: "Which number comes after 47?" },
      activityPayload: { numberSet: { kind: "RANGE", min: 1, max: 100, step: 1 }, display: "GRID" },
      answerSpecification: { accepted: ["48"] },
    },
    promptClip: false,
  },
  SEED_ENTRY,
];

const local = (activity: Omit<FakeActivity, "activityVersion">): FakeActivityEntry => ({
  activity: { ...activity, activityVersion: "20261115T120000Z" },
  promptClip: false,
});

/**
 * Made-up local activities of the Phase 38 types (C16.2 examples), using existing art only (obj-star, pic-cat,
 * pic-rain). Not content: never seeded or published. `?devActivities=phase38` plays them on the run screen.
 */
export const PHASE38_ACTIVITIES: readonly FakeActivityEntry[] = [
  local({
    activityId: "dev-share-1",
    interactionType: "OBJECT_MOVE",
    prompt: { text: "Share the stars fairly." },
    activityPayload: {
      mode: "DISTRIBUTE",
      objectAssetId: "obj-star",
      objectAlt: "a star",
      sourceCount: 6,
      requireAllPlaced: true,
      zones: [
        { id: "z1", label: "Nova" },
        { id: "z2", label: "Pip" },
      ],
    },
    answerSpecification: { accepted: ["z1=3;z2=3"] },
  }),
  local({
    activityId: "dev-sort-1",
    interactionType: "OBJECT_MOVE",
    prompt: { text: "Sort the words by the sound of ea." },
    activityPayload: {
      mode: "SORT",
      objects: ["sea", "head", "dream", "bread", "meat", "instead"].map((word, i) => ({ id: `o${i + 1}`, text: word, alt: word })),
      bins: [
        { id: "ee", label: "like tree" },
        { id: "e", label: "like bed" },
      ],
    },
    answerSpecification: { accepted: ["o1=ee;o2=e;o3=ee;o4=e;o5=ee;o6=e"] },
  }),
  local({
    activityId: "dev-letters-1",
    interactionType: "ARRANGE",
    prompt: { text: "Build the word." },
    activityPayload: {
      mode: "LETTERS",
      slots: 3,
      cue: { assetId: "pic-cat", alt: "a cat" },
      tiles: ["t", "o", "c", "a", "n"].map((value, i) => ({ id: `t${i + 1}`, value })),
    },
    answerSpecification: { accepted: ["cat"] },
  }),
  local({
    activityId: "dev-letters-2",
    interactionType: "ARRANGE",
    prompt: { text: "Build the word." },
    activityPayload: {
      mode: "LETTERS",
      slots: 3,
      cue: { assetId: "pic-rain", alt: "rain" },
      tiles: ["n", "ay", "r", "a", "ai"].map((value, i) => ({ id: `t${i + 1}`, value })),
    },
    answerSpecification: { accepted: ["rain"] },
  }),
  local({
    activityId: "dev-order-1",
    interactionType: "ARRANGE",
    prompt: { text: "Put the numbers in order." },
    activityPayload: {
      mode: "SEQUENCE",
      slots: 4,
      orderLabel: "smallest first",
      tiles: ["38", "83", "30", "80"].map((value, i) => ({ id: "abcd"[i] ?? "x", value })),
    },
    answerSpecification: { accepted: ["30,38,80,83"] },
  }),
  local({
    activityId: "dev-typed-1",
    interactionType: "TYPED",
    prompt: { text: "7 = ? − 9" },
    activityPayload: { mode: "NUMERIC", maxLength: 2 },
    answerSpecification: { accepted: ["16"] },
  }),
  local({
    activityId: "dev-typed-2",
    interactionType: "TYPED",
    prompt: { text: "Add the ending. Type the new word." },
    activityPayload: { mode: "WORD", maxLength: 12, cue: { text: "hop + ing" } },
    answerSpecification: { accepted: ["hopping"] },
  }),
  local({
    activityId: "dev-two-step-1",
    interactionType: "MULTIPLE_CHOICE",
    prompt: { text: "Two parts. Do both, then press Check." },
    activityPayload: {
      partPrompt: "Which number is in the 5 times table?",
      optionStyle: "NUMERAL",
      options: [
        { id: "a", text: "12" },
        { id: "b", text: "18" },
        { id: "c", text: "25" },
        { id: "d", text: "32" },
      ],
    },
    additionalSteps: [
      { interactionType: "TYPED", prompt: { text: "5 × 6 = ?" }, activityPayload: { mode: "NUMERIC", maxLength: 2 }, answerSpecification: { accepted: ["30"] } },
    ],
    answerSpecification: { accepted: ["c|30"] },
    presentation: { optionOrder: ["a", "b", "c", "d"] },
  }),
]

const err = (status: number, code: string, details?: unknown): FakeReply => ({
  status,
  body: { error: { code, message: code, ...(details === undefined ? {} : { details }) } },
});

export class FakeRunServer {
  readonly #data: GameData;
  readonly #clip: FakeClip;
  readonly #urlFor: (clip: FakeClip) => string;
  readonly #now: () => string;
  readonly #seen: (state: FakeServerState) => void;
  readonly #activities: readonly FakeActivityEntry[];
  #state: FakeServerState;
  /** Every request, for tests: "METHOD path". */
  readonly log: string[] = [];

  constructor(options: {
    data: GameData;
    clip: FakeClip;
    urlFor: (clip: FakeClip) => string;
    now?: () => string;
    initial?: FakeServerState;
    onChange?: (state: FakeServerState) => void;
    /** The activity rotation (default: the M1 seed in every slot). */
    activities?: readonly FakeActivityEntry[];
  }) {
    this.#data = options.data;
    this.#clip = options.clip;
    this.#urlFor = options.urlFor;
    this.#now = options.now ?? (() => new Date().toISOString());
    this.#seen = options.onChange ?? (() => undefined);
    this.#activities = options.activities !== undefined && options.activities.length > 0 ? options.activities : [SEED_ENTRY];
    this.#state = options.initial ?? { runs: [], lease: null };
  }

  get state(): FakeServerState {
    return this.#state;
  }

  #save(): void {
    this.#seen(this.#state);
  }

  /** The activity in slot `index` (0-based, in slot order). */
  #entry(index: number): FakeActivityEntry {
    return this.#activities[index % this.#activities.length] ?? SEED_ENTRY;
  }

  #run(runId: string): StoredRun | undefined {
    return this.#state.runs.find((r) => r.runId === runId);
  }

  #leaseView(lease: Lease) {
    return {
      sessionId: lease.sessionId,
      generation: lease.generation,
      leaseExpiresAt: new Date(Date.parse(this.#now()) + 180_000).toISOString(),
      leaseSeconds: 180,
      renewAfterSeconds: 60,
    };
  }

  #claim(runId: string, sessionId: string): Lease {
    const held = this.#state.lease;
    const lease = held !== null && held.sessionId === sessionId ? { ...held, runId } : { sessionId, generation: (held?.generation ?? 0) + 1, runId };
    this.#state.lease = lease;
    return lease;
  }

  /** Withdraw the activity pinned by one slot (an operator's R-withdraw, for tests): the run view and pack say so. */
  withdraw(runId: string, slotId: string): void {
    const run = this.#run(runId);
    if (run === undefined) return;
    run.state = { ...run.state, slots: run.state.slots.map((s) => (s.slotId === slotId ? { ...s, withdrawn: true } : s)) };
    this.#save();
  }

  summary(run: StoredRun) {
    const s = run.state;
    return {
      runId: run.runId,
      planetId: run.planetId,
      waveSetId: run.waveSetId,
      mode: s.mode,
      status: s.status,
      stage: s.stage,
      ...(s.phase === undefined ? {} : { phase: s.phase }),
      wave: s.wave,
      finalWave: s.finalWave,
      highestCompletedWave: s.highestCompletedWave,
      lastPlayedAt: run.lastPlayedAt,
      createdAt: run.createdAt,
      revision: s.revision,
      playable: true,
    };
  }

  #view(run: StoredRun) {
    const s = run.state;
    const currentId = s.phase === "ACTIVITY" ? `N-${String(s.wave - 1).padStart(3, "0")}` : null;
    const current = s.slots.find((slot) => slot.slotId === currentId);
    return {
      ...this.summary(run),
      plannedThrough: s.plannedThrough,
      ...(s.snapshot === undefined ? {} : { snapshot: s.snapshot }),
      seed: `seed-${run.runId.slice(0, 8)}`,
      pins: { ageBand: 6, rulesetVersion: run.rulesetVersion, campaignVersion: run.campaignVersion, assetManifestVersion: null, protocolVersion: 1 },
      currentSlot:
        current === undefined
          ? null
          : {
              slotId: current.slotId,
              kind: current.kind,
              status: current.status,
              attempts: current.attempts.map((a) => ({ n: a.n, answer: a.answer, correct: a.correct })),
              withdrawn: current.withdrawn,
            },
      recentOpIds: run.recentOpIds.slice(-32),
    };
  }

  /** Runs for GET /api/me. */
  runs() {
    return this.#state.runs.map((r) => this.summary(r));
  }

  async createRun(body: Record<string, unknown>): Promise<FakeReply> {
    this.log.push("POST /api/runs");
    const runId = String(body.runId);
    const existing = this.#run(runId);
    const sessionId = String(body.sessionId);
    if (existing !== undefined) {
      if (existing.state.status !== "IN_PROGRESS") return err(409, "RUN_TERMINAL");
      return { status: 200, body: { run: this.#view(existing), session: this.#leaseView(this.#claim(runId, sessionId)) } };
    }
    const waveSetId = String(body.waveSetId);
    const config = compileBattleConfig(this.#data.ruleset, this.#data.planet, waveSetId);
    const now = this.#now();
    const run: StoredRun = {
      runId,
      planetId: String(body.planetId),
      waveSetId,
      rulesetVersion: String(body.rulesetVersion),
      campaignVersion: String(body.campaignVersion),
      createdAt: now,
      lastPlayedAt: now,
      state: this.#initialState(config),
      recentOpIds: [],
    };
    this.#state.runs.push(run);
    const lease = this.#claim(runId, sessionId);
    this.#save();
    return { status: 201, body: { run: this.#view(run), session: this.#leaseView(lease) } };
  }

  #initialState(config: ReturnType<typeof compileBattleConfig>): RunState {
    const state = initialRunState(this.#data.ruleset, config, [...SEED_ACTIVITY.answerSpecification.accepted]);
    return { ...state, slots: state.slots.map((slot, i) => ({ ...slot, accepted: [...this.#entry(i).activity.answerSpecification.accepted] })) };
  }

  async getRun(runId: string): Promise<FakeReply> {
    this.log.push(`GET /api/runs/${runId}`);
    const run = this.#run(runId);
    if (run === undefined) return err(404, "NOT_FOUND");
    const slots = run.state.slots.map((s) => ({ slotId: s.slotId, kind: s.kind, status: s.status, attemptsUsed: s.attempts.length }));
    return { status: 200, body: { ...this.#view(run), slots } };
  }

  async getPack(runId: string): Promise<FakeReply> {
    this.log.push(`GET /api/runs/${runId}/pack`);
    const run = this.#run(runId);
    if (run === undefined) return err(404, "NOT_FOUND");
    const slots = run.state.slots
      .map((s, i) => ({ s, entry: this.#entry(i) }))
      .filter(({ s }) => s.status === "UNRESOLVED")
      .map(({ s, entry }) => ({
        slotId: s.slotId,
        kind: s.kind,
        subject: "phonics",
        topicId: "phonics-gpc-consonant-digraphs",
        ...entry.activity,
        intro: null,
        clips: entry.promptClip ? { prompt: this.#clip.clipKey } : {},
        reward: s.reward,
        withdrawn: s.withdrawn,
      }));
    return {
      status: 200,
      body: {
        protocolVersion: 1,
        runId,
        revision: run.state.revision,
        plannedThrough: run.state.plannedThrough,
        packHash: "0".repeat(64),
        gameData: { rulesetVersion: run.rulesetVersion, campaignVersion: run.campaignVersion, assetManifestVersion: null },
        slots,
        packStatus: { state: "COMPLETE", missing: [] },
      },
    };
  }

  async session(body: Record<string, unknown>): Promise<FakeReply> {
    this.log.push(`PUT /api/session ${String(body.mode)}`);
    const runId = String(body.runId);
    const run = this.#run(runId);
    if (body.mode === "renew") {
      const held = this.#state.lease;
      if (held === null || held.sessionId !== body.sessionId || held.generation !== body.generation) return err(409, "STALE_SESSION");
      return { status: 200, body: { ...this.#leaseView(held), runId } };
    }
    const play = this.#plays().plays.find((p) => p.playId === runId);
    if (run === undefined && play?.status === "IN_PROGRESS") {
      const lease = this.#claim(runId, String(body.sessionId));
      this.#save();
      return { status: 200, body: { ...this.#leaseView(lease), runId } };
    }
    if (run === undefined) return err(404, "NOT_FOUND");
    if (run.state.status !== "IN_PROGRESS") return err(409, "RUN_TERMINAL");
    const lease = this.#claim(runId, String(body.sessionId));
    this.#save();
    return { status: 200, body: { ...this.#leaseView(lease), runId } };
  }

  async release(body: Record<string, unknown>): Promise<FakeReply> {
    this.log.push("DELETE /api/session");
    const held = this.#state.lease;
    if (held !== null && held.sessionId === body.sessionId && held.generation === body.generation) {
      this.#state.lease = null;
      this.#save();
    }
    return { status: 204, body: null };
  }

  async ops(runId: string, body: { sessionId: string; generation: number; ops: Record<string, unknown>[] }): Promise<FakeReply> {
    this.log.push(`POST /api/runs/${runId}/ops`);
    const run = this.#run(runId);
    if (run === undefined) return err(404, "NOT_FOUND");
    const held = this.#state.lease;
    const results: Record<string, unknown>[] = [];
    let stopped = false;
    for (const op of body.ops) {
      const opId = String(op.opId);
      if (stopped) {
        results.push({ opId, result: "NOT_PROCESSED" });
        continue;
      }
      if (run.recentOpIds.includes(opId)) {
        results.push({ opId, result: "ALREADY_APPLIED", appliedRevision: run.state.revision });
        continue;
      }
      if (held === null || held.sessionId !== body.sessionId || held.generation !== body.generation) {
        results.push({ opId, result: "STALE_SESSION" });
        stopped = true;
        continue;
      }
      const outcome = reduce(run.state, op);
      if (outcome.result !== "APPLIED") {
        results.push({ opId, result: "REJECTED", code: outcome.code });
        stopped = true;
        continue;
      }
      run.state = outcome.state;
      run.recentOpIds.push(opId);
      run.lastPlayedAt = this.#now();
      results.push({
        opId,
        result: "APPLIED",
        appliedRevision: run.state.revision,
        ...(outcome.outcome === undefined ? {} : { outcome: outcome.outcome }),
        ...(outcome.attempt === undefined ? {} : { attempt: outcome.attempt }),
      });
    }
    this.#save();
    return { status: 200, body: { results, run: this.#view(run) } };
  }

  #plays(): FakePlayState {
    this.#state.plays ??= emptyPlays();
    return this.#state.plays;
  }

  /** R77: a new play (or the same playId again), claiming the lease for it. `schoolYear` is the profile's (the
   * development backend keeps profiles apart from this server), for Rocket Countdown's countdown. */
  async startPlay(body: Record<string, unknown>, schoolYear?: number): Promise<FakeReply> {
    this.log.push("POST /api/plays");
    const plays = this.#plays();
    let play = plays.plays.find((p) => p.playId === body.playId);
    if (play !== undefined && play.status !== "IN_PROGRESS") return err(409, "PLAY_FINISHED");
    const created = play === undefined;
    if (play === undefined) {
      play = newPlay(body, plays, this.#now(), schoolYear);
      plays.plays.push(play);
    }
    const lease = this.#claim(play.playId, String(body.sessionId));
    this.#save();
    return { status: created ? 201 : 200, body: { play: playView(play, plays), session: this.#leaseView(lease) } };
  }

  async getPlay(playId: string): Promise<FakeReply> {
    this.log.push(`GET /api/plays/${playId}`);
    const play = this.#plays().plays.find((p) => p.playId === playId);
    return play === undefined ? err(404, "NOT_FOUND") : { status: 200, body: { play: playView(play, this.#plays()) } };
  }

  /** R79: fenced by the lease as ops are. */
  async playAnswers(playId: string, body: { sessionId: string; generation: number; answers: Record<string, unknown>[]; finish?: boolean }): Promise<FakeReply> {
    this.log.push(`POST /api/plays/${playId}/answers${body.finish === true ? " finish" : ""}`);
    const plays = this.#plays();
    const play = plays.plays.find((p) => p.playId === playId);
    if (play === undefined) return err(404, "NOT_FOUND");
    const held = this.#state.lease;
    if (held === null || held.sessionId !== body.sessionId || held.generation !== body.generation) return err(409, "STALE_SESSION");
    const reply = applyAnswers(play, plays, body, this.#now().replace(/\.\d{3}Z$/u, "Z"));
    this.#save();
    return { status: 200, body: reply };
  }

  /** R2 for the plays (the runs' learning is not counted here). */
  async progress(): Promise<FakeReply> {
    return { status: 200, body: progress(this.#plays()) };
  }

  async speech(body: Record<string, unknown>): Promise<FakeReply> {
    this.log.push("POST /api/speech");
    const run = this.#run(String(body.runId));
    const slot = run?.state.slots.find((s) => s.slotId === body.slotId);
    if (slot === undefined || body.variant !== "prompt") return err(404, "NOT_FOUND");
    const bytes = this.#clip.bytes.slice();
    return {
      status: 200,
      body: {
        clipKey: this.#clip.clipKey,
        sha256: await sha256Hex(bytes.buffer),
        url: this.#urlFor(this.#clip),
        expiresInSeconds: 300,
        contentType: this.#clip.contentType,
        bytes: bytes.byteLength,
      },
    };
  }
}
