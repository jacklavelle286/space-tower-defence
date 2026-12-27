// The worlds' levels (PG2, PG6, PG7; scope-platform-game.md §5): written in the repo as pictures in text (levels/*.json), each
// checked by levels.test.ts with the real jump. A play is one level.
import moon1 from "./levels/moon-1.json";
import moon2 from "./levels/moon-2.json";
import moon3 from "./levels/moon-3.json";
import moonBoss from "./levels/moon-boss.json";
import ice1 from "./levels/ice-1.json";
import ice2 from "./levels/ice-2.json";
import ice3 from "./levels/ice-3.json";
import iceBoss from "./levels/ice-boss.json";
import mars1 from "./levels/mars-1.json";
import mars2 from "./levels/mars-2.json";
import mars3 from "./levels/mars-3.json";
import marsBoss from "./levels/mars-boss.json";
import { type Place, PLACES } from "./art";
import { type BossKind, isBoss } from "./boss";
import { type Level, parseLevel } from "./level";
import { isPower, type PowerKind } from "./powers";

export interface LevelInfo {
  readonly id: string;
  readonly world: number;
  /** PG6, PG7: which world's place it is in (world 1 the Moon, 2 the ice moon, 3 Mars). */
  readonly place: Place;
  readonly title: string;
  readonly level: Level;
  /** What its supply pods hold, left to right (PG4A). */
  readonly pods: readonly PowerKind[];
  /** PG3: the boss in its arena (null: a level with gates). */
  readonly boss: BossKind | null;
}

function load(file: { id: string; world: number; title: string; rows: string[]; pods?: string[]; boss?: string }): LevelInfo {
  const pods = (file.pods ?? []).map((kind) => {
    if (!isPower(kind)) throw new Error(`level ${file.id}: no power-up called ${kind}`);
    return kind;
  });
  const boss = file.boss ?? null;
  if (boss !== null && !isBoss(boss)) throw new Error(`level ${file.id}: no boss called ${boss}`);
  const level = parseLevel(file.rows);
  if ((boss === null) !== (level.boss === null)) throw new Error(`level ${file.id}: a boss needs both its name and its X`);
  const place = PLACES[file.world - 1];
  if (place === undefined) throw new Error(`level ${file.id}: no world ${file.world}`);
  return { id: file.id, world: file.world, place, title: file.title, level, pods, boss };
}

/** The worlds in order, each three levels then its boss's arena: World 1, the Moon (PG2, PG3, Queen Bubbla); World 2,
 *  the ice moon (PG6, Clank); World 3, Mars (PG7, the Great Glorp). */
export const LEVELS: readonly LevelInfo[] = [moon1, moon2, moon3, moonBoss, ice1, ice2, ice3, iceBoss, mars1, mars2, mars3, marsBoss].map(load);
