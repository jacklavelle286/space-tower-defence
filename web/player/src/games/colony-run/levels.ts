// World 1's levels (PG2, scope-platform-game.md §5): written in the repo as pictures in text (levels/*.json), each
// checked by levels.test.ts with the real jump. A play is one level.
import moon1 from "./levels/moon-1.json";
import moon2 from "./levels/moon-2.json";
import moon3 from "./levels/moon-3.json";
import { type Level, parseLevel } from "./level";

export interface LevelInfo {
  readonly id: string;
  readonly world: number;
  readonly title: string;
  readonly level: Level;
}

function load(file: { id: string; world: number; title: string; rows: string[] }): LevelInfo {
  return { id: file.id, world: file.world, title: file.title, level: parseLevel(file.rows) };
}

/** World 1, the Moon, in order. */
export const LEVELS: readonly LevelInfo[] = [load(moon1), load(moon2), load(moon3)];
