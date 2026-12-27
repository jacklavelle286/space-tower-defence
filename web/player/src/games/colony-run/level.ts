// A Colony Run level as rows of characters, a picture in text (scope-platform-game.md §5), so a level reads easily in
// review. PG0 knew the characters the feel check needs; PG2 adds the gates, crystals and beacons.
//
//   #  ground (solid)               -  a walkway you jump up through and stand on        .  nothing
//   S  where the astronaut starts   E  the level's end (the colony's airlock, standing on the ground)
//   a  an alien, patrolling         G  a question gate, standing on the ground: up to the sky, solid until answered
//   *  a star crystal (a bonus question), floating   B  a beacon: a fall into a crater comes back to the last one
//   2  3  a tougher alien, patrolling, that takes 2 or 3 hits (PG2A)
//
// PG2B's level pieces (scope §3.5):
//   ^  a bounce pad, standing on the ground: stepping on it throws the astronaut high
//   ~  low gravity: the astronaut floats (an open cell between two ~ in its row is low gravity too, so a crystal or an
//      alien can float inside a patch)
//   %  crumbly floor: solid until a zoom down lands on it, then that run of it crumbles away
//   o  a cracked rock: solid until a zoom down lands on it or a spin reaches it
//   =  a moving walkway (a run of them is one): slides to and fro along its row, turning at ground, the level's edge or
//      a |, which is otherwise open air
//   v  a falling walkway (a run of them is one): drops a moment after the astronaut lands on it, and comes back
//   O  an oxygen bubble, floating: touching it gives a heart back
//
// PG4A's power-ups (scope §3.6):
//   P  a supply pod, solid like ground: bumped from below or zoomed onto, it pops out a power-up (which one: the level
//      file's `pods` list, the pods taken left to right)
//
// PG4B's level pieces (scope §3.6):
//   t  a tunnel: rock with a low burrow through it, solid to an astronaut of its own size (and to aliens and shots), open
//      to one shrunk by the shrink ray
//   :  a secret room: open air drawn as rock until an astronaut first steps into it (the room is reached by a tunnel)
//   T  a ceiling rail: solid like ground, for gravity boots to run along upside down
//
// PG3's boss arena (scope §3.2):
//   X  where the boss starts, standing on the ground (the level file's `boss` says which)
//   k  a shield crystal's place, floating: one shows at a time, in turn, while the boss's shield is up; touched, it asks
//      a question, and the question's end weakens the shield
//
// PG6's and PG7's world pieces (the owner's choice, PD30):
//   i  slippery ice (the ice moon): solid like ground, but the astronaut slides on it, slow to start and to stop
//   y  an icicle (the ice moon), hanging under ground or a rail: an astronaut passing under it shakes it loose, and it
//      falls; it bumps whoever it lands on, then grows back
//   g  a lava geyser (Mars), standing on the ground: quiet, then a rumble, then it erupts, in turn, and an eruption
//      throws an astronaut standing on or over it high in the air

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

/** A run of walkway cells that moves (PG2B): its left cell, its length, and for a moving one how far it slides (the
 *  columns its left cell goes between). */
export interface PlatformRun {
  readonly kind: "mover" | "faller";
  readonly col: number;
  readonly row: number;
  readonly length: number;
  readonly from: number;
  readonly to: number;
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
  /** PG2B: the bounce pads, oxygen bubbles and moving or falling walkways; the low-gravity cells and the crumbly or
   *  cracked cells broken so far ("col,row"). */
  readonly pads: readonly Cell[];
  readonly bubbles: readonly Cell[];
  readonly platforms: readonly PlatformRun[];
  readonly lowGravity: ReadonlySet<string>;
  readonly broken: ReadonlySet<string>;
  /** PG4A: the supply pods, left to right. */
  readonly pods: readonly Cell[];
  /** PG4B: the secret rooms, each its cells ("col,row"), left to right. */
  readonly secrets: readonly ReadonlySet<string>[];
  /** PG3: where the boss starts (null: no boss), and the shield crystals' places, in the order they show. */
  readonly boss: Cell | null;
  readonly shields: readonly Cell[];
  /** PG6: the icicles; PG7: the lava geysers; left to right. */
  readonly icicles: readonly Cell[];
  readonly geysers: readonly Cell[];
}

const KNOWN = /^[#\-.SaEG*B23^~%o=|vOPt:TXkiyg]*$/u;
/** PG4B: a tunnel's cell, a secret room's, a ceiling rail's. */
export const TUNNEL = "t";
export const SECRET = ":";
export const CEILING = "T";
/** PG6: slippery ice, solid like ground. */
export const SLIPPERY = "i";
export const key = (col: number, row: number) => `${col},${row}`;

/** Ground a zoom down (or, for a rock, a spin) breaks. */
export const BREAKABLE = new Set(["%", "o"]);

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
  const pads: Cell[] = [];
  const bubbles: Cell[] = [];
  const platforms: PlatformRun[] = [];
  const lowGravity = new Set<string>();
  const pods: Cell[] = [];
  let boss: Cell | null = null;
  const shields: Cell[] = [];
  const icicles: Cell[] = [];
  const geysers: Cell[] = [];
  // A gate's column is a force field up to the sky: nothing slides through it.
  const gateCols = new Set(rows.flatMap((line) => [...line].flatMap((ch, col) => (ch === "G" ? [col] : []))));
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
      else if (ch === "^") pads.push({ col, row });
      else if (ch === "O") bubbles.push({ col, row });
      else if (ch === "P") pods.push({ col, row });
      else if (ch === "X") {
        if (boss !== null) throw new Error("level: more than one boss");
        boss = { col, row };
      } else if (ch === "k") shields.push({ col, row });
      else if (ch === "y") icicles.push({ col, row });
      else if (ch === "g") geysers.push({ col, row });
      if (ch === "~" || (line[col - 1] === "~" && line[col + 1] === "~" && !"#%o".includes(ch))) lowGravity.add(key(col, row));
      if ((ch === "=" || ch === "v") && line[col - 1] !== ch) platforms.push(platformRun(line, col, row, gateCols));
    });
  });
  if (start === null) throw new Error("level: no start (S)");
  gates.sort((a, b) => a.col - b.col);
  pods.sort((a, b) => a.col - b.col || a.row - b.row);
  const closed = new Set<string>();
  for (const gate of gates) {
    for (const cell of gateCells(gate)) {
      if ("#%oPtT".includes(rows[cell.row]?.[cell.col] ?? ".")) throw new Error(`level: the gate at column ${gate.col} has ground above it`);
      closed.add(key(cell.col, cell.row));
    }
  }
  const secrets = secretRooms(rows);
  if (boss !== null && shields.length === 0) throw new Error("level: a boss with no shield crystals (k)");
  shields.sort((a, b) => a.col - b.col);
  return { width, height: rows.length, rows, start, aliens, end, gates, crystals, beacons, closed, pads, bubbles, platforms, lowGravity, broken: new Set(), pods, secrets, boss, shields, icicles, geysers };
}

/** The secret rooms (PG4B): each run of : cells joined side by side or up and down (an oxygen bubble among them is in
 *  the room too), left to right. */
function secretRooms(rows: readonly string[]): Set<string>[] {
  const seen = new Set<string>();
  const rooms: { col: number; cells: Set<string> }[] = [];
  rows.forEach((line, row) => {
    [...line].forEach((ch, col) => {
      if (ch !== SECRET || seen.has(key(col, row))) return;
      const cells = new Set<string>();
      const todo: Cell[] = [{ col, row }];
      while (todo.length > 0) {
        const c = todo.pop() as Cell;
        const k = key(c.col, c.row);
        const here = rows[c.row]?.[c.col];
        if (seen.has(k) || (here !== SECRET && here !== "O")) continue;
        seen.add(k);
        cells.add(k);
        todo.push({ col: c.col + 1, row: c.row }, { col: c.col - 1, row: c.row }, { col: c.col, row: c.row + 1 }, { col: c.col, row: c.row - 1 });
      }
      rooms.push({ col, cells });
    });
  });
  return rooms.sort((a, b) => a.col - b.col).map((r) => r.cells);
}

/** The run of walkway cells starting at `col`, and for a moving one, how far it can slide each way. */
function platformRun(line: string, col: number, row: number, gateCols: ReadonlySet<number>): PlatformRun {
  const ch = line[col] as "=" | "v";
  let length = 0;
  while (line[col + length] === ch) length += 1;
  if (ch === "v") return { kind: "faller", col, row, length, from: col, to: col };
  // It slides through open air: ground, the edge, a gate's column or a | stops it.
  const free = (c: number) => c >= 0 && c < line.length && !"#%oP|tT".includes(line[c] ?? "#") && !gateCols.has(c);
  let from = col;
  while (free(from - 1)) from -= 1;
  let to = col;
  while (free(to + length)) to += 1;
  return { kind: "mover", col, row, length, from, to };
}

/** The level with one gate opened: its cells are open air now. */
export function openGate(level: Level, gate: Cell): Level {
  const closed = new Set(level.closed);
  for (const cell of gateCells(gate)) closed.delete(key(cell.col, cell.row));
  return { ...level, closed };
}

/** The level with these crumbly or cracked cells broken: open air now (PG2B). */
export function breakCells(level: Level, cells: readonly Cell[]): Level {
  const broken = new Set(level.broken);
  for (const cell of cells) broken.add(key(cell.col, cell.row));
  return { ...level, broken };
}

/** The level with every crumbly and cracked cell broken (the finishability test: breaking never strands anyone). */
export function allBroken(level: Level): Level {
  const cells: Cell[] = [];
  level.rows.forEach((line, row) => [...line].forEach((ch, col) => BREAKABLE.has(ch) && cells.push({ col, row })));
  return breakCells(level, cells);
}

/** Crumbly floor or a cracked rock, not yet broken. */
export function breakableAt(level: Level, col: number, row: number): boolean {
  return BREAKABLE.has(level.rows[row]?.[col] ?? ".") && !level.broken.has(key(col, row));
}

/** Low gravity here (PG2B). */
export function lowGravityAt(level: Level, col: number, row: number): boolean {
  return level.lowGravity.has(key(col, row));
}

/** A bounce pad here (PG2B). */
export function padAt(level: Level, col: number, row: number): boolean {
  return level.rows[row]?.[col] === "^";
}

/** A supply pod here (PG4A). */
export function podAt(level: Level, col: number, row: number): boolean {
  return level.rows[row]?.[col] === "P";
}

/** Solid ground (a supply pod, a tunnel's rock and a ceiling rail too), or a closed gate. Outside the level's left and right edges counts as a wall; above and below are
 *  open (below is a fall), except that a closed gate goes on up above the top row (PG2A: a double jump cannot go over
 *  it). */
export function solidAt(level: Level, col: number, row: number): boolean {
  if (col < 0 || col >= level.width) return true;
  if (row < 0) return level.closed.has(key(col, 0));
  if (row >= level.height) return false;
  const ch = level.rows[row]?.[col];
  return ch === "#" || ch === SLIPPERY || ch === "P" || ch === TUNNEL || ch === CEILING || (ch !== undefined && BREAKABLE.has(ch) && !level.broken.has(key(col, row))) || level.closed.has(key(col, row));
}

/** PG6: slippery ice here. */
export function slipperyAt(level: Level, col: number, row: number): boolean {
  return level.rows[row]?.[col] === SLIPPERY;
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
