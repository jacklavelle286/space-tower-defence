// The local battlefield's dev waves (development builds only): /play/local?aliens=... (Phase 26) plays one extra wave
// made here, so every alien of the ruleset can be watched without waiting for the campaign wave it first appears in;
// /play/local?boss=... (Phase 27) plays a boss wave, or one for each boss. They are never game data: they exist only
// in the copy of the planet document LocalSlice builds. /play/local?powers=... (Phase 28) starts the local run with
// test charges of the meteor powers (devPowers, below), which in the real game only the server's meteor grant gives.
import { grantPowerCharge, routeCells, type AuthoredWave, type PlanetDocument, type Ruleset, type Snapshot } from "@scd/game-core";
import { DECORATIONS } from "@scd/shared/map";

/**
 * The ?aliens= dev wave: one group per alien type, 3 s apart, its aliens 0.6 s apart, at the health and speed the data
 * gives (hpMult 1). Aliens that are only ever released (Slimelets) are refused here, as parsePlanet refuses them in a
 * real wave: they come out of Split Slimes.
 */
export function devWave(ruleset: Ruleset, spec: string, wave: number): AuthoredWave {
  const entries: [string, number][] =
    spec === "all"
      ? Object.entries(ruleset.aliens)
          .filter(([, a]) => !a.descendantOnly)
          .map(([id]) => [id, 2])
      : spec.split(",").map((part) => {
          const [id = "", n = "1"] = part.split(":");
          return [id, Number.parseInt(n, 10)];
        });
  for (const [id, count] of entries) {
    const alien = ruleset.aliens[id];
    if (alien === undefined) throw new Error(`?aliens=: ruleset ${ruleset.version} has no alien "${id}"`);
    if (alien.descendantOnly) throw new Error(`?aliens=: "${id}" is only ever released by another alien`);
    if (!Number.isInteger(count) || count < 1 || count > 20) throw new Error(`?aliens=: count for "${id}" must be 1 to 20`);
  }
  return { wave, groups: entries.map(([type, count], i) => ({ type, count, at: i * 3, gap: 0.6 })), hpMult: 1, speedMult: 1 };
}

/**
 * The ?boss= dev waves: one wave per boss ("all": every boss in the ruleset, in ID order; or one boss ID such as
 * "boss3"). Each is four Moon Blobs, the boss 3 s in, then four more Moon Blobs walking just behind it, so Queen
 * Bubbla's gift has aliens to land on. hpMult 1: the boss has its own absolute health anyway (C7), and the blobs stay
 * easy. A wave holds one boss, as parsePlanet requires of real waves (C7).
 */
export function devBossWaves(ruleset: Ruleset, spec: string, firstWave: number): AuthoredWave[] {
  const ids = spec === "all" ? Object.keys(ruleset.bosses) : [spec];
  if (ids.length === 0) throw new Error(`?boss=: ruleset ${ruleset.version} has no bosses (try ?ruleset=r3)`);
  return ids.map((id, i) => {
    if (!Object.hasOwn(ruleset.bosses, id)) throw new Error(`?boss=: ruleset ${ruleset.version} has no boss "${id}" (try ?ruleset=r3)`);
    return {
      wave: firstWave + i,
      groups: [
        { type: "blob", count: 4, at: 0, gap: 1.5 },
        { type: id, count: 1, at: 3, gap: 0 },
        { type: "blob", count: 4, at: 6, gap: 1.5 },
      ],
      hpMult: 1,
      speedMult: 1,
    };
  });
}

/** The ID of the ?boss=made test boss. */
export const DEV_MADE_BOSS = "dev-made-boss";

/**
 * The ?boss=made test boss (Stage AB, AB3): a copy of the Great Glorp (or of the ruleset's first boss) under an ID with
 * no art of its own, so the scene draws it as a made boss: its phase walks from the manifest, Wobble's walk where the
 * manifest has none. Only in the local slice's copy of the ruleset; real made bosses come from the boss maker (AB4).
 */
export function withDevMadeBoss(ruleset: Ruleset): Ruleset {
  const model = ruleset.bosses["boss5"] ?? Object.values(ruleset.bosses)[0];
  if (model === undefined) throw new Error(`?boss=made: ruleset ${ruleset.version} has no boss to copy (try ?ruleset=r4)`);
  return { ...ruleset, bosses: { ...ruleset.bosses, [DEV_MADE_BOSS]: { ...model, name: "Made Boss" } } };
}

export const DEV_MADE_ASTRONAUT = "dev-made-astronaut";

/**
 * The ?astronaut=made test astronaut (Stage AS, AS2): a copy of Juno named Gizmo under an ID with no art of its own, so
 * the scene draws it as a made astronaut (its level frames from the manifest, Nova's where the manifest has none),
 * sounds like its twin (Juno) and the shop shows its card (Nova's until it has one). Only in the local slice's copy of
 * the ruleset; real made astronauts come from the astronaut maker (AS3).
 */
export function withDevMadeAstronaut(ruleset: Ruleset): Ruleset {
  const model = ruleset.classes["juno"] ?? ruleset.classes["nova"];
  if (model === undefined) throw new Error(`?astronaut=made: ruleset ${ruleset.version} has no Juno or Nova to copy`);
  return { ...ruleset, classes: { ...ruleset.classes, [DEV_MADE_ASTRONAUT]: { ...model, name: "Gizmo", role: "Test Astronaut", unlockAfterWave: 0 } } };
}

/**
 * The ?powers= dev charges (Phase 28): "all" (every power of the ruleset, as many as the cap allows) or a list of
 * power IDs with counts, e.g. "frost-pulse:2,comet-burst:2,colony-shield:1" (count 1 when left out). Each charge is
 * added with game-core's grantPowerCharge, the one place the inventory cap is enforced (C10), so asking for more than
 * the cap gives the cap. The real game never does this: charges come only from the server's meteor grant.
 */
export function devPowers(ruleset: Ruleset, spec: string): Snapshot["powers"] {
  const cap = ruleset.powerRules.inventoryCapPerPower;
  const entries: [string, number][] =
    spec === "all"
      ? Object.keys(ruleset.powers).map((id) => [id, cap])
      : spec.split(",").map((part) => {
          const [id = "", n = "1"] = part.split(":");
          return [id, Number.parseInt(n, 10)];
        });
  if (entries.length === 0) throw new Error(`?powers=: ruleset ${ruleset.version} has no meteor powers (try ?ruleset=r3)`);
  let powers: Snapshot["powers"] = {};
  for (const [id, count] of entries) {
    if (!Object.hasOwn(ruleset.powers, id)) throw new Error(`?powers=: ruleset ${ruleset.version} has no power "${id}" (try ?ruleset=r3)`);
    if (!Number.isInteger(count) || count < 1 || count > 9) throw new Error(`?powers=: count for "${id}" must be 1 to 9`);
    for (let i = 0; i < count; i += 1) powers = grantPowerCharge(powers, id, cap);
  }
  return powers;
}

// ---- Phase 34: the AC-42 performance scenarios (C14) --------------------------------------------------------------

/** One wave of the simulator's campaign (tools/sim/game_data.json), as the ?simWave= option reads it. */
export interface SimWave {
  readonly wave: number;
  readonly groups: AuthoredWave["groups"];
  readonly hpMult: number;
  readonly speedMult: number;
}

/**
 * The ?simWave= dev waves: the simulator's authored campaign waves by number ("37", or "37,31"), renumbered after the
 * planet's own so they are new waves of the local copy. C14 scenario (a) is wave 37 at 2x with a weak board: the most
 * aliens on the field at once in any campaign scenario.
 */
export function simWaves(sim: readonly SimWave[], spec: string, firstWave: number): AuthoredWave[] {
  return spec.split(",").map((part, i) => {
    const n = Number.parseInt(part, 10);
    const found = sim.find((w) => w.wave === n);
    if (found === undefined) throw new Error(`?simWave=: the simulator has no wave "${part}" (1 to 50)`);
    return { wave: firstWave + i, groups: found.groups, hpMult: found.hpMult, speedMult: found.speedMult };
  });
}

/**
 * The ?stress=1 wave, C14 scenario (b): 60 Moon Blobs close together and tough (hpMult 8), so the field holds the C6.4
 * soft cap of 60 aliens while 16 level-3 astronauts (stressPlacements) fire into them and every effect pool fills.
 */
export function stressWave(wave: number): AuthoredWave {
  return { wave, groups: [{ type: "blob", count: 60, at: 0, gap: 0.25 }], hpMult: 8, speedMult: 1 };
}

/**
 * Sixteen level-3 astronauts, one per pad (every pad must be open), keeping each class's deploy cap: Juno 4, Orion 3,
 * Pip 3, Sol 2, Mira 2 and Novas for the rest. Targeting is each class's default.
 */
export function stressPlacements(ruleset: Ruleset, padIds: readonly string[]): Snapshot["placements"] {
  const order: [string, number][] = [
    ["juno", 4],
    ["orion", 3],
    ["pip", 3],
    ["sol", 2],
    ["mira", 2],
  ];
  const classes: string[] = [];
  for (const [id, count] of order) {
    const cls = ruleset.classes[id];
    if (cls === undefined) continue;
    for (let i = 0; i < Math.min(count, cls.deployCap ?? count); i += 1) classes.push(id);
  }
  return padIds.map((padId, i) => {
    const classId = classes[i] ?? "nova";
    return { padId, classId, level: 3, targeting: ruleset.classes[classId]?.defaultTargeting ?? "FRONT" };
  });
}

/**
 * The ?decorations=all dev map art (Phase 65a): every repo decoration placed on the local planet's maps, so the
 * decorations (and the lit lamp's blink, D10.2) can be watched on the battlefield. Each goes on a free cell: not on or
 * beside the route, not on a pad, and clear of the portal and colony ends.
 */
export function withDevDecorations(planet: PlanetDocument): PlanetDocument {
  const maps = Object.fromEntries(
    Object.entries(planet.maps).map(([id, map]) => {
      const near = new Set<string>();
      for (const c of routeCells(map.route)) for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) near.add(`${c.x + dx},${c.y + dy}`);
      for (const p of map.pads) near.add(`${p.x},${p.y}`);
      const free: [number, number][] = [];
      for (let y = map.grid.rows - 1; y >= 0; y -= 1) {
        for (let x = 2; x < map.grid.cols - 3; x += 1) if (!near.has(`${x},${y}`)) free.push([x, y]);
      }
      const decorations = Object.keys(DECORATIONS)
        .map((art, i) => ({ art, at: free[i] }))
        .filter((d): d is { art: string; at: [number, number] } => d.at !== undefined)
        .map(({ art, at: [x, y] }) => ({ art, x, y }));
      return [id, { ...map, art: { ...map.art, decorations } }];
    }),
  );
  return { ...planet, maps };
}

/**
 * The ?placed=<1..3> dev board (Phase 65b): every pad holds an astronaut at that level, the classes in turn (unlock
 * order), so how each class and level stands on a pad can be looked at side by side. Caps are ignored: a dev board.
 */
export function levelPlacements(ruleset: Ruleset, padIds: readonly string[], level: number): Snapshot["placements"] {
  const classes = Object.entries(ruleset.classes)
    .sort(([, a], [, b]) => a.unlockAfterWave - b.unlockAfterWave)
    .map(([id]) => id);
  return padIds.map((padId, i) => {
    const classId = classes[i % classes.length] ?? "nova";
    return { padId, classId, level, targeting: ruleset.classes[classId]?.defaultTargeting ?? "FRONT" };
  });
}
