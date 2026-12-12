// How Colony Run's astronaut moves (PG0, scope-platform-game.md §3.1): the numbers the owner tunes on the television
// in the feel check (/platform-test.html). Everything is in tiles and seconds, so the same numbers hold at any screen
// size. Kind to small hands: a grace period to jump just after running off an edge (coyote time), a jump pressed just
// before landing still counts (the buffer), and letting go of jump early makes a lower hop.

/** One tile's size on the screen, before the camera's zoom. */
export const TILE = 64;

export interface Feel {
  /** Top running speed, tiles a second. */
  readonly runSpeed: number;
  /** How quickly the astronaut gets up to speed on the ground, tiles a second per second. */
  readonly runAccel: number;
  /** The share of that the astronaut has in the air (0 to 1). */
  readonly airControl: number;
  /** How high a held jump goes, in tiles. */
  readonly jumpHeight: number;
  /** Gravity on the way up, tiles a second per second. */
  readonly gravity: number;
  /** Gravity is this many times stronger on the way down (a snappier landing). */
  readonly fallMultiplier: number;
  /** The fastest fall, tiles a second. */
  readonly maxFall: number;
  /** Letting go of jump while rising keeps this share of the upward speed (a tap is a small hop). */
  readonly tapCut: number;
  /** After running off an edge, jump still works for this long (ms). */
  readonly coyoteMs: number;
  /** A jump pressed this long before landing still happens on landing (ms). */
  readonly bufferMs: number;
}

/** The game's starting feel [CONFIRMED at PG0's gate, 2026-12-12: the owner kept these numbers, "felt great"]. */
export const DEFAULT_FEEL: Feel = {
  runSpeed: 5.5,
  runAccel: 40,
  airControl: 0.65,
  jumpHeight: 3.2,
  gravity: 34,
  fallMultiplier: 1.3,
  maxFall: 16,
  tapCut: 0.45,
  coyoteMs: 110,
  bufferMs: 130,
};

/** The upward speed that reaches `jumpHeight` under `gravity` (v² = 2gh). */
export function jumpSpeed(feel: Feel): number {
  return Math.sqrt(2 * feel.gravity * feel.jumpHeight);
}

/** The bounds the feel check's sliders keep each number in, and their step. */
export const FEEL_RANGES: Readonly<Record<keyof Feel, readonly [min: number, max: number, step: number]>> = {
  runSpeed: [2, 10, 0.25],
  runAccel: [10, 120, 5],
  airControl: [0.1, 1, 0.05],
  jumpHeight: [1.5, 5, 0.1],
  gravity: [15, 80, 1],
  fallMultiplier: [1, 2.5, 0.05],
  maxFall: [8, 30, 1],
  tapCut: [0.2, 1, 0.05],
  coyoteMs: [0, 250, 10],
  bufferMs: [0, 250, 10],
};

/** A feel read back from storage or pasted in: each number kept inside its range, anything else the default. */
export function parseFeel(value: unknown): Feel {
  const given = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  const feel: Record<string, number> = {};
  for (const [key, [min, max]] of Object.entries(FEEL_RANGES)) {
    const n = given[key];
    feel[key] = typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : DEFAULT_FEEL[key as keyof Feel];
  }
  return feel as unknown as Feel;
}
