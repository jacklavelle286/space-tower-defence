// A Colony Run level as rows of characters, a picture in text (scope-platform-game.md §5), so a level reads easily in
// review. PG0 knew the characters the feel check needs; PG2 adds the gates, crystals and beacons.
//
//   #  ground (solid)               -  a walkway you jump up through and stand on        .  nothing
//   S  where the astronaut starts   E  the level's end (the colony's airlock, standing on the ground)
//   a  an alien, patrolling         G  a question gate, standing on the ground: up to the sky, solid until answered
//   *  a star crystal (a bonus question), floating   B  a beacon: a fall into a crater comes back to the last one
//   2  3  a tougher alien, patrolling, that takes 2 or 3 hits (PG2A)

export interface Cell {
  readonly col: number;
  readonly row: number;
}

/** A gate's picture is this many tiles tall, from the G up (PG1's art). The gate itself is a force field from the G to
 *  the top of the level (PG2A, PD18), so no jump, double jump or sprint gets over it. */
export const GATE_HEIGHT = 4;

/** An alien's place, and how many hits it takes (1, or 2 and 3 for the tougher ones; PG2A). */
export interface AlienCell extends Cell {
  readonly hits: number;
}

export interface Level {
  readonly width: number;
  readonly height: number;
  readonly rows: readonly string[];
  readonly start: Cell;
  readonly aliens: readonly AlienCell[];
  readonly end: Cell | null;
  /** The gates, left to right (their G cells). */
  readonly gates: readonly Cell[];
  readonly crystals: readonly Cell[];
  readonly beacons: readonly Cell[];
  /** The cells a closed gate fills ("col,row"): solid until the gate opens. */
  readonly closed: ReadonlySet<string>;
}

const KNOWN = /^[#\-.SaEG*B23]*$/u;
const key = (col: number, row: number) => `${col},${row}`;

/** The cells a gate fills, from its G up to the top row. */
export function gateCells(gate: Cell): Cell[] {
  return Array.from({ length: gate.row + 1 }, (_, i) => ({ col: gate.col, row: gate.row - i }));
}

export function parseLevel(rows: readonly string[]): Level {
  const width = rows[0]?.length ?? 0;
  if (rows.length === 0 || width === 0) throw new Error("level: no rows");
  let start: Cell | null = null;
  let end: Cell | null = null;
  const aliens: AlienCell[] = [];
  const gates: Cell[] = [];
  const crystals: Cell[] = [];
  const beacons: Cell[] = [];
  rows.forEach((line, row) => {
    if (line.length !== width) throw new Error(`level: row ${row} is ${line.length} wide, not ${width}`);
    if (!KNOWN.test(line)) throw new Error(`level: row ${row} has a character the level does not know`);
    [...line].forEach((ch, col) => {
      if (ch === "S") {
        if (start !== null) throw new Error("level: more than one start");
        start = { col, row };
      } else if (ch === "E") {
        if (end !== null) throw new Error("level: more than one end");
        end = { col, row };
      } else if (ch === "a") aliens.push({ col, row, hits: 1 });
      else if (ch === "2" || ch === "3") aliens.push({ col, row, hits: Number(ch) });
      else if (ch === "G") gates.push({ col, row });
      else if (ch === "*") crystals.push({ col, row });
      else if (ch === "B") beacons.push({ col, row });
    });
  });
  if (start === null) throw new Error("level: no start (S)");
  gates.sort((a, b) => a.col - b.col);
  const closed = new Set<string>();
  for (const gate of gates) {
    for (const cell of gateCells(gate)) {
      if (rows[cell.row]?.[cell.col] === "#") throw new Error(`level: the gate at column ${gate.col} has ground above it`);
      closed.add(key(cell.col, cell.row));
    }
  }
  return { width, height: rows.length, rows, start, aliens, end, gates, crystals, beacons, closed };
}

/** The level with one gate opened: its cells are open air now. */
export function openGate(level: Level, gate: Cell): Level {
  const closed = new Set(level.closed);
  for (const cell of gateCells(gate)) closed.delete(key(cell.col, cell.row));
  return { ...level, closed };
}

/** Solid ground, or a closed gate. Outside the level's left and right edges counts as a wall; above and below are
 *  open (below is a fall), except that a closed gate goes on up above the top row (PG2A: a double jump cannot go over
 *  it). */
export function solidAt(level: Level, col: number, row: number): boolean {
  if (col < 0 || col >= level.width) return true;
  if (row < 0) return level.closed.has(key(col, 0));
  if (row >= level.height) return false;
  return level.rows[row]?.[col] === "#" || level.closed.has(key(col, row));
}

/** A platform the astronaut lands on from above and jumps up through from below. */
export function oneWayAt(level: Level, col: number, row: number): boolean {
  if (col < 0 || col >= level.width || row < 0 || row >= level.height) return false;
  return level.rows[row]?.[col] === "-";
}

/** Anything that holds up something standing on it. */
export function standable(level: Level, col: number, row: number): boolean {
  return solidAt(level, col, row) || oneWayAt(level, col, row);
}
