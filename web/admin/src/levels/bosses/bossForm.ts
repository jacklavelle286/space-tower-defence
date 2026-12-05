// The boss maker's model (Stage AB, AB4; ADR-0057): a new boss's starting fields, the rules of LIMITS.bossMaker for the
// page (api/shared/bosses.py boss_problems is the authority; this says the same things earlier, in words), the
// ruleset entry the trial plays, and each phase in plain words.
import { LIMITS } from "@scd/shared";
import type { Boss } from "@scd/game-core";
import type { BossFields, BossPhase, BossRelease } from "../../api";

export const B = LIMITS.bossMaker;
export const BOSS_ID = new RegExp(B.idPattern, "u");

/** A two-phase boss in the middle of the ranges, meant for wave 30: a plain stroll, then a faster dash. */
export function newBossFields(name = ""): BossFields {
  return {
    name,
    wave: 30,
    hp: 1500,
    speed: 0.45,
    leak: 10,
    bounty: 80,
    phases: [
      { fromPct: 100, name: "Stroll", speedFactor: 1.0, armour: 0 },
      { fromPct: 50, name: "Dash", speedFactor: 1.2, armour: 0 },
    ],
    onDefeatRelease: [],
  };
}

/** A phase to add after `last`: halfway between its start and the lowest start allowed. */
export function nextPhase(last: BossPhase): BossPhase {
  const fromPct = Math.max(B.fromPct.min, Math.round((Math.min(last.fromPct, B.fromPct.max + 1) + B.fromPct.min) / 2));
  return { fromPct, name: `Phase ${fromPct}`, speedFactor: last.speedFactor, armour: 0 };
}

const onStep = (value: number, step: number): boolean => Math.abs(value / step - Math.round(value / step)) < 1e-9;
const within = (value: number, range: { min: number; max: number }): boolean => value >= range.min && value <= range.max;
const whole = (value: number): boolean => Number.isInteger(value);

/** How many aliens the boss releases in all (its phases and on defeat). */
export function releasedTotal(fields: BossFields): number {
  const lists = [...fields.phases.map((p) => p.onEnter?.release ?? []), fields.onDefeatRelease ?? []];
  return lists.flat().reduce((n, r) => n + r.count, 0);
}

/** What is wrong, in words (empty when the boss can be saved). `aliens`: the IDs it may release. */
export function bossProblems(fields: BossFields, aliens: readonly string[]): string[] {
  const out: string[] = [];
  const name = fields.name.trim();
  if (name === "" || name.length > B.nameMaxLength) out.push(`The name is 1 to ${B.nameMaxLength} letters.`);
  if (!within(fields.hp, B.hp) || !onStep(fields.hp, B.hpStep)) out.push(`Health is ${B.hp.min} to ${B.hp.max}, in steps of ${B.hpStep}.`);
  if (!within(fields.speed, B.speed) || !onStep(fields.speed, B.speedStep)) out.push(`Speed is ${B.speed.min} to ${B.speed.max}.`);
  if (!within(fields.leak, B.leak) || !whole(fields.leak)) out.push(`Leak is ${B.leak.min} to ${B.leak.max}.`);
  if (!within(fields.bounty, B.bounty) || !whole(fields.bounty)) out.push(`Bounty is ${B.bounty.min} to ${B.bounty.max}.`);
  if (!(B.waves as readonly number[]).includes(fields.wave)) out.push("Pick the boss wave it is for.");
  if (fields.phases.length < B.phases.min || fields.phases.length > B.phases.max) out.push(`A boss has ${B.phases.min} to ${B.phases.max} phases.`);
  fields.phases.forEach((phase, i) => {
    const n = i + 1;
    if (phase.name.trim() === "" || phase.name.length > B.phaseNameMaxLength) out.push(`Phase ${n} needs a name of up to ${B.phaseNameMaxLength} letters.`);
    if (i > 0) {
      const before = fields.phases[i - 1]!.fromPct;
      if (!within(phase.fromPct, B.fromPct) || !whole(phase.fromPct)) out.push(`Phase ${n} starts at ${B.fromPct.min}% to ${B.fromPct.max}% health.`);
      else if (phase.fromPct >= before) out.push(`Phase ${n} must start lower than phase ${i} (${before}%).`);
    }
    if (!within(phase.speedFactor, B.speedFactor) || !onStep(phase.speedFactor, B.speedFactorStep)) out.push(`Phase ${n}'s speed is ×${B.speedFactor.min} to ×${B.speedFactor.max}.`);
    if (!within(phase.armour, B.armour) || !whole(phase.armour)) out.push(`Phase ${n}'s armour is ${B.armour.min} to ${B.armour.max}.`);
    const on = phase.onEnter;
    if (on === undefined) return;
    if (i === 0 && (on.giveBubbles !== undefined || on.release !== undefined)) out.push("Phase 1 is the boss arriving: it can only start with bubbles.");
    if (on.selfBubbles !== undefined && (!within(on.selfBubbles, B.selfBubbles) || !whole(on.selfBubbles))) out.push(`Phase ${n}'s bubbles are ${B.selfBubbles.min} to ${B.selfBubbles.max}.`);
    if (on.giveBubbles !== undefined && (!within(on.giveBubbles.radius, B.giveBubbles.radius) || !onStep(on.giveBubbles.radius, B.giveBubbles.radiusStep))) out.push(`Phase ${n}'s bubble gift reaches ${B.giveBubbles.radius.min} to ${B.giveBubbles.radius.max} tiles.`);
    out.push(...releaseProblems(on.release, `Phase ${n}`, aliens));
  });
  out.push(...releaseProblems(fields.onDefeatRelease, "On defeat", aliens));
  if (releasedTotal(fields) > B.releaseTotalMax) out.push(`It releases at most ${B.releaseTotalMax} aliens in all (now ${releasedTotal(fields)}).`);
  return out;
}

function releaseProblems(list: readonly BossRelease[] | undefined, where: string, aliens: readonly string[]): string[] {
  if (list === undefined || list.length === 0) return [];
  const out: string[] = [];
  if (list.length > B.releaseKindsMax) out.push(`${where} releases at most ${B.releaseKindsMax} kinds of alien.`);
  if (new Set(list.map((r) => r.type)).size !== list.length) out.push(`${where} names the same alien twice.`);
  if (list.some((r) => !aliens.includes(r.type))) out.push(`${where} names an alien the game does not have.`);
  if (list.some((r) => !whole(r.count) || r.count < 1)) out.push(`${where}: each count is a whole number of at least 1.`);
  return out;
}

/** The boss as the ruleset's `bosses.<id>` (api/shared/bosses.py ruleset_entry): what the trial plays. */
export function rulesetBoss(fields: BossFields): Boss {
  return {
    name: fields.name.trim(),
    hp: fields.hp,
    speed: fields.speed,
    leak: fields.leak,
    bounty: fields.bounty,
    slowFactorPct: B.slowFactorPct,
    // An empty onEnter is left out, as the publisher writes it.
    phases: fields.phases.map(({ onEnter, ...rest }) => (onEnter !== undefined && Object.keys(onEnter).length > 0 ? { ...rest, onEnter: { ...onEnter } } : rest)),
    ...((fields.onDefeatRelease ?? []).length > 0 ? { onDefeatRelease: fields.onDefeatRelease } : {}),
  };
}

const releaseWords = (list: readonly BossRelease[], nameOf: (id: string) => string): string =>
  list.map((r) => `${r.count} ${nameOf(r.type)}`).join(" and ");

/** Each phase in words, as the owner checks it (the new-alien card keeps its one boss line for children). */
export function describePhase(phase: BossPhase, i: number, nameOf: (id: string) => string): string {
  const parts = [i === 0 ? "arrives" : `at ${phase.fromPct}% health`, phase.speedFactor === 1 ? "walks at its own speed" : `walks ×${phase.speedFactor} faster`];
  if (phase.armour > 0) parts.push(`armour ${phase.armour}`);
  const on = phase.onEnter;
  if (on?.selfBubbles !== undefined && on.selfBubbles > 0) parts.push(`hides in ${on.selfBubbles} bubbles`);
  if (on?.giveBubbles !== undefined) parts.push(`gives a bubble to aliens within ${on.giveBubbles.radius} tiles`);
  if (on?.release !== undefined && on.release.length > 0) parts.push(`releases ${releaseWords(on.release, nameOf)}`);
  return `Phase ${i + 1}, ${phase.name}: ${parts.join(", ")}.`;
}

/** A trial margin in words: how much tougher the wave could be (+) or easier it would need to be (−) on the board as
 *  built before it, against the bar. */
export function marginWords(margin: number | null, needed: number): string {
  if (margin === null) return "the test player lost before reaching this wave";
  const signed = (m: number): string => {
    const pct = Math.round((m - 1) * 100);
    return pct >= 0 ? `+${pct}%` : `−${-pct}%`;
  };
  return `room ${signed(margin)} (needs ${signed(needed)} or more)`;
}

/** The fields as R67/R68 take them: no empty actions (an empty `onEnter` or release list is refused). */
export function cleanFields(fields: BossFields): BossFields {
  const phases = fields.phases.map(({ onEnter, ...rest }): BossPhase => {
    if (onEnter === undefined) return rest;
    const actions: NonNullable<BossPhase["onEnter"]> = {};
    if (onEnter.selfBubbles !== undefined) actions.selfBubbles = onEnter.selfBubbles;
    if (onEnter.giveBubbles !== undefined) actions.giveBubbles = onEnter.giveBubbles;
    if (onEnter.release !== undefined && onEnter.release.length > 0) actions.release = onEnter.release;
    return Object.keys(actions).length > 0 ? { ...rest, onEnter: actions } : rest;
  });
  return { ...fields, name: fields.name.trim(), phases, onDefeatRelease: fields.onDefeatRelease ?? [] };
}
