// The recorded batches of each op protocol (Phase 62, G §9, spine S5.1: "CI replays a recorded previous-release
// batch"). This plays the start of the Milestone 1 game (luna-1, first-contact) through the same code the run screen
// uses (SyncedRun -> SyncQueue -> the wire), against the fake run server, and keeps every request body the queue
// sends. contracts/fixtures/protocol/v<N>.json holds them as a release sent them; the API replays them
// (api/tests/unit/test_protocol_versions.py) and must still apply every op while version N is supported.
//
// This test fails when what the client sends changes. Then either the change is a mistake, or it is a new protocol:
// raise PROTOCOL_VERSION (here and in api/shared/runs.py), keep v<N>.json, and record v<N+1>.json with
//   RECORD_PROTOCOL=1 npx vitest run player/src/sync/protocolRecord.test.ts
// Recorded files are never edited (supported versions only grow; contracts/fixtures/README.md).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { OpsBatchBody } from "@scd/shared";
import { describe, expect, it } from "vitest";
import { loadRun } from "../run/loadRun";
import { SyncedRun } from "../run/syncedRun";
import { FakeRunServer } from "../dev/fakeRunServer";
import { apiFor, CLIP, RUN_ID, SESSION_ID, testGameData } from "../run/testing";
import { PROTOCOL_VERSION } from "./protocol";
import { SyncQueue } from "./queue";

const FILE = join(import.meta.dirname, "..", "..", "..", "..", "contracts", "fixtures", "protocol", `v${PROTOCOL_VERSION}.json`);

interface Recorded {
  readonly protocolVersion: number;
  /** The release whose client code sent these bodies (its player code is the code that recorded them). */
  readonly release: string;
  readonly description: string;
  readonly batches: readonly { readonly runId: string; readonly body: OpsBatchBody }[];
}

const NOVA_P04 = { padId: "p04", classId: "nova", level: 1, targeting: "FRONT" } as const;
const NOVA_P05 = { padId: "p05", classId: "nova", level: 1, targeting: "FRONT" } as const;

async function record(): Promise<Recorded["batches"]> {
  const server = new FakeRunServer({ data: testGameData(), clip: CLIP, urlFor: () => "https://audio.example.test/x", now: () => "2026-11-15T10:00:00Z" });
  const created = await server.createRun({
    runId: RUN_ID,
    planetId: "luna-1",
    waveSetId: "first-contact",
    rulesetVersion: "r1",
    campaignVersion: "luna-1-c1",
    sessionId: SESSION_ID,
    deviceLabel: "Chrome on Linux",
  });
  const session = (created.body as { session: { sessionId: string; generation: number } }).session;
  const api = apiFor(server);
  const loaded = await loadRun(api, RUN_ID, async () => testGameData());
  if (loaded.kind !== "ready") throw new Error(`the run did not load: ${loaded.kind}`);

  const batches: { runId: string; body: OpsBatchBody }[] = [];
  const queue = new SyncQueue({
    protocolVersion: PROTOCOL_VERSION,
    transport: {
      sendOps: async (runId, body) => {
        batches.push({ runId, body: structuredClone(body) });
        return api.sendOps(runId, body);
      },
    },
  });
  queue.setSession({ sessionId: session.sessionId, generation: session.generation });
  let n = 0;
  const run = new SyncedRun({
    runId: RUN_ID,
    initial: loaded.run.state,
    enqueue: (op) => queue.enqueue(op),
    newId: () => `0f000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
    now: () => "2026-11-15T10:01:00Z",
    onLocalRefusal: (type, code) => {
      throw new Error(`${type} refused locally: ${code}`);
    },
  });
  // As the run screen does: buy a Nova and save, buy another and start wave 1, clear it, answer once wrong, once right.
  expect(run.savePrep(100, [NOVA_P04])).toBe(true);
  run.startWave(50, [NOVA_P04, NOVA_P05]);
  run.completeWave({ credits: 74, placements: [NOVA_P04, NOVA_P05], colony: { health: 20, shield: 0 }, powers: {} });
  expect(run.submitAttempt("a")).not.toBeNull();
  expect(run.submitAttempt("b")).not.toBeNull();
  await queue.settled();
  while (queue.getSnapshot().status !== "SYNCED") await queue.settled();
  return batches;
}

describe("the recorded protocol batches", () => {
  it(`the client still sends what v${PROTOCOL_VERSION}.json recorded`, async () => {
    const batches = await record();
    expect(batches.flatMap((b) => b.body.ops.map((op) => op.type))).toEqual(["SAVE_PREP", "START_WAVE", "COMPLETE_WAVE", "SUBMIT_ATTEMPT", "SUBMIT_ATTEMPT"]);
    expect(batches.every((b) => b.body.protocolVersion === PROTOCOL_VERSION)).toBe(true);
    if (process.env.RECORD_PROTOCOL === "1") {
      const recorded: Recorded = {
        protocolVersion: PROTOCOL_VERSION,
        release: process.env.RECORD_RELEASE ?? "unreleased",
        description:
          "The request bodies the player's sync queue sent for the start of the Milestone 1 game (luna-1, first-contact, r1, luna-1-c1): SAVE_PREP, START_WAVE 1, COMPLETE_WAVE 1, then SUBMIT_ATTEMPT on N-001 twice ('a', then 'b'). Recorded by web/player/src/sync/protocolRecord.test.ts; replayed by api/tests/unit/test_protocol_versions.py with the replaying test's own lease. Never edit: record a new version's file instead.",
        batches,
      };
      writeFileSync(FILE, `${JSON.stringify(recorded, null, 2)}\n`);
    }
    const recorded = JSON.parse(readFileSync(FILE, "utf8")) as Recorded;
    expect(recorded.protocolVersion).toBe(PROTOCOL_VERSION);
    expect(batches).toEqual(recorded.batches);
  });
});
