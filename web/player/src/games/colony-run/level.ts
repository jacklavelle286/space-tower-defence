// A Colony Run level as rows of characters, a picture in text (scope-platform-game.md §5), so a level reads easily in
// review. PG0 knows the characters the feel check needs; PG2 adds gates, crystals, beacons and the end's details.
//
//   #  ground (solid)          -  a platform you can jump up through and stand on
//   S  where the astronaut starts   a  an alien, patrolling      E  the level's end      .  nothing

export interface Cell {
  readonly col: number;
  readonly row: number;
}

export interface Level {
  readonly width: number;
  readonly height: number;
  readonly rows: readonly string[];
  readonly start: Cell;
  readonly aliens: readonly Cell[];
  readonly end: Cell | null;
}

const KNOWN = /^[#\-.SaE]*$/u;

export function parseLevel(rows: readonly string[]): Level {
  const width = rows[0]?.length ?? 0;
  if (rows.length === 0 || width === 0) throw new Error("level: no rows");
  let start: Cell | null = null;
  let end: Cell | null = null;
  const aliens: Cell[] = [];
  rows.forEach((line, row) => {
    if (line.length !== width) throw new Error(`level: row ${row} is ${line.length} wide, not ${width}`);
    if (!KNOWN.test(line)) throw new Error(`level: row ${row} has a character the level does not know`);
    [...line].forEach((ch, col) => {
      if (ch === "S") {
        if (start !== null) throw new Error("level: more than one start");
        start = { col, row };
      } else if (ch === "E") end = { col, row };
      else if (ch === "a") aliens.push({ col, row });
    });
  });
  if (start === null) throw new Error("level: no start (S)");
  return { width, height: rows.length, rows, start, aliens, end };
}

/** Solid ground. Outside the level's left and right edges counts as a wall; above and below are open (below is a
 *  fall). */
export function solidAt(level: Level, col: number, row: number): boolean {
  if (col < 0 || col >= level.width) return true;
  if (row < 0 || row >= level.height) return false;
  return level.rows[row]?.[col] === "#";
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
