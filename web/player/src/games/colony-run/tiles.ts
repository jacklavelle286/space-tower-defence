// Which Moon tile each ground and walkway cell of a level is drawn with (PG2): kept apart from the scene so it is tested
// without Phaser.
import type { ArtAsset } from "@scd/shared/map";
import { MOON } from "./art";
import type { Level } from "./level";

/** Which tile a ground or walkway cell is drawn with: the ground's top where open air is above it, its ends where the
 *  ground stops, and one of two variants by the column, so no grid shows; a walkway's ends and middle. */
export function tileFor(level: Level, col: number, row: number): ArtAsset | null {
  const at = (c: number, r: number) => (r < 0 || r >= level.height ? "." : c < 0 || c >= level.width ? "#" : (level.rows[r]?.[c] ?? "."));
  const here = at(col, row);
  const odd = (col * 7 + row * 3) % 5 === 0;
  if (here === "-") return at(col - 1, row) !== "-" ? MOON.walkwayLeft : at(col + 1, row) !== "-" ? MOON.walkwayRight : MOON.walkwayMid;
  if (here !== "#") return null;
  const open = (c: number, r: number) => at(c, r) !== "#";
  if (open(col, row - 1)) return open(col - 1, row) ? MOON.groundTopLeft : open(col + 1, row) ? MOON.groundTopRight : odd ? MOON.groundTop2 : MOON.groundTop;
  return open(col - 1, row) ? MOON.groundFillLeft : open(col + 1, row) ? MOON.groundFillRight : odd ? MOON.groundFill2 : MOON.groundFill;
}
