// The Lambda entry point (Node 24, `index.handler`). Invoked only by the game-data publisher (its role alone may
// invoke it, infrastructure/main/publisher.tf); the event is a CheckInput and the answer a CheckOutput. It has no
// AWS permissions beyond its own logs.
// `mode: "rebuild"` (AM1) builds a published document's bounds under a new ruleset instead; `mode: "bossTrial"` (AB4)
// runs the boss trial on a new ruleset with a made boss.
import {
  bossTrialCheck,
  check,
  rebuild,
  type BossTrialInput,
  type BossTrialOutput,
  type CheckInput,
  type CheckOutput,
  type RebuildInput,
  type RebuildOutput,
} from "./check";

export async function handler(event: RebuildInput): Promise<RebuildOutput>;
export async function handler(event: BossTrialInput): Promise<BossTrialOutput>;
export async function handler(event: CheckInput): Promise<CheckOutput>;
export async function handler(event: CheckInput | RebuildInput | BossTrialInput): Promise<CheckOutput | RebuildOutput | BossTrialOutput> {
  if ("mode" in event && event.mode === "rebuild") return rebuild(event);
  if ("mode" in event && event.mode === "bossTrial") return bossTrialCheck(event);
  return check(event as CheckInput);
}
