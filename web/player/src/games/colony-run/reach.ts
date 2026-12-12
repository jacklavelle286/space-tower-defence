// Where the astronaut can get to in a level, with the real jump (scope-platform-game.md §5): the finishability test's
// engine. From every place it can stand, the astronaut is run through the movement's own rules (hero.ts, the feel as
// tuned) with a handful of ordinary inputs: walk off either way, and jump either way from standing or running, a tap or
// held, steering all the way or letting go part way. A place counts as reached only from the middle of a tile, never
// by a pixel-perfect run-up, so a level that passes is one a child can finish.
import { DEFAULT_FEEL, type Feel } from "./feel";
import { type Hero, HERO_H, HERO_W, heroAt, JumpTiming, type Moves, stepHero } from "./hero";
import { type Cell, type Level, openGate, solidAt, standable } from "./level";

const DT = 1 / 120;
/** No jump or fall takes longer than this (s). */
const LONGEST = 3;
/** How long jump is held: a tap, and all the way. */
const HOLDS = [0.05, 1] as const;
/** Steering let go after this long (s), or never. */
const LET_GO = [0.15, 0.3, Number.POSITIVE_INFINITY] as const;

export const cellKey = (c: Cell) => `${c.col},${c.row}`;

/** Somewhere the astronaut can stand: open, with something to stand on below. */
export function standsAt(level: Level, col: number, row: number): boolean {
  return row >= 0 && row < level.height && !solidAt(level, col, row) && standable(level, col, row + 1);
}

export interface Reach {
  /** Every place the astronaut can stand ("col,row"). */
  readonly stands: ReadonlySet<string>;
  /** Every tile the astronaut's box passes through on the way (for crystals). */
  readonly touched: ReadonlySet<string>;
  /** The columns where the astronaut can fall out of the level (craters). */
  readonly fallsAt: ReadonlySet<number>;
}

interface Move {
  readonly lands: Cell | null;
  readonly touched: readonly string[];
  /** The column it fell out of the level at, or null. */
  readonly fell: number | null;
}

/** The tile the astronaut is standing in. */
function standing(hero: Hero): Cell {
  return { col: Math.floor(hero.x + HERO_W / 2), row: Math.round(hero.y + HERO_H) - 1 };
}

function boxTiles(hero: Hero, into: Set<string>): void {
  for (let col = Math.floor(hero.x); col <= Math.floor(hero.x + HERO_W); col += 1) {
    for (let row = Math.floor(hero.y); row <= Math.floor(hero.y + HERO_H); row += 1) into.add(`${col},${row}`);
  }
}

/** One go from standing at `from`: holding `dir` (until `letGo` s), jump held for `hold` s (or no jump), starting at
 *  `speed` (a share of the top speed). */
function tryMove(level: Level, feel: Feel, from: Cell, dir: 1 | -1, speed: number, hold: number | null, letGo: number): Move {
  const hero = heroAt(from.col, from.row);
  hero.onGround = true;
  hero.vx = dir * speed * feel.runSpeed;
  hero.facing = dir;
  const timing = new JumpTiming();
  const touched = new Set<string>();
  const x0 = hero.x;
  let left = false;
  let column = from.col;
  for (let t = 0, now = 0; t < LONGEST; t += DT, now += DT * 1000) {
    const moves: Moves = { left: dir < 0 && t < letGo, right: dir > 0 && t < letGo, jump: hold !== null && t < hold };
    const e = stepHero(hero, moves, DT, now, level, feel, timing);
    if (e.fellBack) return { lands: null, touched: [...touched], fell: column };
    column = Math.floor(hero.x + HERO_W / 2);
    boxTiles(hero, touched);
    if (!hero.onGround) left = true;
    else if (left) return { lands: standing(hero), touched: [...touched], fell: null };
    // Walking that has not left the ground within a tile and a half is walking along it (found tile by tile).
    if (hold === null && !left && Math.abs(hero.x - x0) > 1.5) break;
  }
  return { lands: null, touched: [...touched], fell: null };
}

/** Everywhere reachable from `start` in this level as it is (its closed gates are walls). */
export function reach(level: Level, start: Cell, feel: Feel = DEFAULT_FEEL): Reach {
  const stands = new Set<string>([cellKey(start)]);
  const touched = new Set<string>();
  const fallsAt = new Set<number>();
  const queue: Cell[] = [start];
  while (queue.length > 0) {
    const from = queue.shift() as Cell;
    const found: Cell[] = [];
    for (const dir of [1, -1] as const) {
      // Walking along the same ground.
      const next = { col: from.col + dir, row: from.row };
      if (standsAt(level, next.col, next.row)) found.push(next);
      // Walking off an edge, and jumping: from standing, and running (when there is room behind to run).
      const runUp = standsAt(level, from.col - dir, from.row);
      const moves: Move[] = [tryMove(level, feel, from, dir, 0, null, Number.POSITIVE_INFINITY)];
      for (const speed of runUp ? [0, 1] : [0]) for (const hold of HOLDS) for (const letGo of LET_GO) moves.push(tryMove(level, feel, from, dir, speed, hold, letGo));
      for (const move of moves) {
        for (const t of move.touched) touched.add(t);
        if (move.fell !== null) fallsAt.add(move.fell);
        if (move.lands !== null && standsAt(level, move.lands.col, move.lands.row)) found.push(move.lands);
      }
    }
    for (const cell of found) {
      const k = cellKey(cell);
      if (stands.has(k)) continue;
      stands.add(k);
      queue.push(cell);
    }
  }
  for (const k of stands) touched.add(k);
  return { stands, touched, fallsAt };
}

/** A fall comes back to a beacon (or the start) at most this many columns before the crater [PROPOSAL until the PG2
 *  gate]: a small child loses little. */
export const BEACON_BEFORE_CRATER = 16;

/** Everything that keeps a level from being finished (scope §5), empty when it is fine: the end, each gate and each
 *  beacon reachable; no gate skippable (nothing past it reachable while it is closed); every crystal reachable; a
 *  beacon (or the start) shortly before every crater. */
export function levelProblems(level: Level, feel: Feel = DEFAULT_FEEL): string[] {
  const problems: string[] = [];
  if (level.end === null) problems.push("the level has no end (E)");
  let current = level;
  let all: Reach | null = null;
  for (let k = 0; k <= level.gates.length; k += 1) {
    const r = reach(current, level.start, feel);
    const gate = level.gates[k];
    if (gate !== undefined) {
      if (!r.stands.has(cellKey({ col: gate.col - 1, row: gate.row }))) problems.push(`gate ${k + 1} (column ${gate.col}) cannot be reached`);
      if ([...r.stands].some((s) => Number(s.split(",")[0]) > gate.col)) problems.push(`gate ${k + 1} (column ${gate.col}) can be got past while it is closed`);
      current = openGate(current, gate);
    } else {
      all = r;
      if (level.end !== null && !r.stands.has(cellKey(level.end))) problems.push(`the end (column ${level.end.col}) cannot be reached`);
    }
  }
  if (all === null) return problems;
  level.beacons.forEach((b, i) => {
    if (!all.stands.has(cellKey(b))) problems.push(`beacon ${i + 1} (column ${b.col}) cannot be reached`);
  });
  level.crystals.forEach((c, i) => {
    if (!all.touched.has(cellKey(c))) problems.push(`crystal ${i + 1} (column ${c.col}) cannot be reached`);
  });
  const backTo = [level.start, ...level.beacons];
  // A crater is its run of columns a fall goes out at; its first column is where it starts.
  const cols = [...all.fallsAt].sort((a, b) => a - b);
  for (const col of cols.filter((c) => !all.fallsAt.has(c - 1))) {
    const before = backTo.filter((b) => b.col <= col).map((b) => col - b.col);
    if (before.length === 0 || Math.min(...before) > BEACON_BEFORE_CRATER) problems.push(`the crater at column ${col} has no beacon in the ${BEACON_BEFORE_CRATER} columns before it`);
  }
  return [...new Set(problems)];
}
