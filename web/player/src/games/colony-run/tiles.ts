// Which tile (the Moon's, or PG6's and PG7's worlds') each ground and walkway cell of a level is drawn with (PG2): kept apart from the scene so it is tested
// without Phaser.
import type { ArtAsset } from "@scd/shared/map";
import { MOON, PIECES, type WorldArt } from "./art";
import type { Level } from "./level";

/** Which tile a ground or walkway cell is drawn with: the ground's top where open air is above it, its ends where the
 *  ground stops, and one of two variants by the column, so no grid shows; a walkway's ends and middle; crumbly floor
 *  and a cracked rock (PG2B); a tunnel and a ceiling rail (PG4B). Moving and falling walkways are drawn by the scene, as they move. */
export function tileFor(level: Level, col: number, row: number, art: WorldArt = MOON): ArtAsset | null {
  const at = (c: number, r: number) => (r < 0 || r >= level.height ? "." : c < 0 || c >= level.width ? "#" : (level.rows[r]?.[c] ?? "."));
  const here = at(col, row);
  const odd = (col * 7 + row * 3) % 5 === 0;
  if (here === "-") return at(col - 1, row) !== "-" ? art.walkwayLeft : at(col + 1, row) !== "-" ? art.walkwayRight : art.walkwayMid;
  if (here === "%") return art.crumble;
  if (here === "o") return art.rock;
  if (here === "t") return art.tunnel;
  if (here === "T") return art.rail;
  if (here === "i") return PIECES.slippery;
  if (here !== "#") return null;
  // Crumbly floor and rock count as open beside the ground, so the ground shows its edge against them; a tunnel and a
  // secret room (PG4B) count as ground, so nothing gives them away.
  const open = (c: number, r: number) => !"#t:i".includes(at(c, r));
  if (open(col, row - 1)) return open(col - 1, row) ? art.groundTopLeft : open(col + 1, row) ? art.groundTopRight : odd ? art.groundTop2 : art.groundTop;
  return open(col - 1, row) ? art.groundFillLeft : open(col + 1, row) ? art.groundFillRight : odd ? art.groundFill2 : art.groundFill;
}

/** The tiles a moving or falling walkway of `length` is drawn with, left to right (PG2B). */
export function walkwayTiles(kind: "mover" | "faller", length: number): ArtAsset[] {
  const [left, mid, right] = kind === "mover" ? [MOON.moverLeft, MOON.moverMid, MOON.moverRight] : [MOON.fallerLeft, MOON.fallerMid, MOON.fallerRight];
  return Array.from({ length }, (_, i) => (i === 0 ? left : i === length - 1 ? right : mid));
}
