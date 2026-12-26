// World 1's levels (PG2, scope-platform-game.md §5): written in the repo as pictures in text (levels/*.json), each
// checked by levels.test.ts with the real jump. A play is one level.
import moon1 from "./levels/moon-1.json";
import moon2 from "./levels/moon-2.json";
import moon3 from "./levels/moon-3.json";
import moonBoss from "./levels/moon-boss.json";
import { type BossKind, isBoss } from "./boss";
import { type Level, parseLevel } from "./level";
import { isPower, type PowerKind } from "./powers";

export interface LevelInfo {
  readonly id: string;
  readonly world: number;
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
  return { id: file.id, world: file.world, title: file.title, level, pods, boss };
}

/** World 1, the Moon, in order: three levels, then the boss's arena (PG3). */
export const LEVELS: readonly LevelInfo[] = [load(moon1), load(moon2), load(moon3), load(moonBoss)];
