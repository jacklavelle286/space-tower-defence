// A Colony Run level as rows of characters, a picture in text (scope-platform-game.md §5), so a level reads easily in
// review. PG0 knew the characters the feel check needs; PG2 adds the gates, crystals and beacons.
//
//   #  ground (solid)               -  a walkway you jump up through and stand on        .  nothing
//   S  where the astronaut starts   E  the level's end (the colony's airlock, standing on the ground)
//   a  an alien, patrolling         G  a question gate, standing on the ground: four tiles tall, solid until answered
//   *  a star crystal (a bonus question), floating   B  a beacon: a fall into a crater comes back to the last one

export interface Cell {
  readonly col: number;
  readonly row: number;
}

/** A gate is this many tiles tall, from the G up: higher than a jump (3.2 tiles), so it cannot be jumped. */
export const GATE_HEIGHT = 4;

export interface Level {
  readonly width: number;
  readonly height: number;
  readonly rows: readonly string[];
  readonly start: Cell;
  readonly aliens: readonly Cell[];
  readonly end: Cell | null;
  /** The gates, left to right (their G cells). */
  readonly gates: readonly Cell[];
  readonly crystals: readonly Cell[];
  readonly beacons: readonly Cell[];
  /** The cells a closed gate fills ("col,row"): solid until the gate opens. */
  readonly closed: ReadonlySet<string>;
}

const KNOWN = /^[#\-.SaEG*B]*$/u;
const key = (col: number, row: number) => `${col},${row}`;

/** The cells a gate fills, from its G up. */
export function gateCells(gate: Cell): Cell[] {
  return Array.from({ length: GATE_HEIGHT }, (_, i) => ({ col: gate.col, row: gate.row - i }));
}

export function parseLevel(rows: readonly string[]): Level {
  const width = rows[0]?.length ?? 0;
  if (rows.length === 0 || width === 0) throw new Error("level: no rows");
  let start: Cell | null = null;
  let end: Cell | null = null;
  const aliens: Cell[] = [];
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
      } else if (ch === "a") aliens.push({ col, row });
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
      if (cell.row < 0 || rows[cell.row]?.[cell.col] === "#") throw new Error(`level: the gate at column ${gate.col} has no room`);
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
 *  open (below is a fall). */
export function solidAt(level: Level, col: number, row: number): boolean {
  if (col < 0 || col >= level.width) return true;
  if (row < 0 || row >= level.height) return false;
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
