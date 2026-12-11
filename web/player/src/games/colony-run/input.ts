// Colony Run's controls (PG0, scope-platform-game.md §3.4) [PROPOSAL; settled with the remote in hand]: move and jump,
// for each player, from the keyboard or a Wii Remote. A remote without a Nunchuk is held sideways (the + pad on the
// left, 1 and 2 on the right), so its + pad turns a quarter: the arrow that points at the screen when it is held
// upright points left. With a Nunchuk, the stick moves and A jumps; 2 jumps either way.
import type { Moves } from "./hero";
import type { Buttons, Nunchuk } from "../../wii/protocol";

export type PlayerNumber = 1 | 2;

/** Keyboard codes (`KeyboardEvent.code`) for each player. */
export const KEYS: Readonly<Record<PlayerNumber, { readonly left: readonly string[]; readonly right: readonly string[]; readonly jump: readonly string[] }>> = {
  1: { left: ["ArrowLeft"], right: ["ArrowRight"], jump: ["Space", "ArrowUp"] },
  2: { left: ["KeyA"], right: ["KeyD"], jump: ["KeyW"] },
};

export function keyMoves(held: ReadonlySet<string>, player: PlayerNumber): Moves {
  const keys = KEYS[player];
  const any = (codes: readonly string[]) => codes.some((c) => held.has(c));
  return { left: any(keys.left), right: any(keys.right), jump: any(keys.jump) };
}

/** The Nunchuk's stick counts as pushed past this, either way. */
const STICK_DEAD = 0.35;

export function remoteMoves(state: { readonly buttons: Buttons; readonly nunchuk: Nunchuk | null }): Moves {
  const { buttons: b, nunchuk } = state;
  const stick = nunchuk?.x ?? 0;
  return {
    left: b.up || stick < -STICK_DEAD,
    right: b.down || stick > STICK_DEAD,
    jump: b.two || (nunchuk !== null && b.a),
  };
}

export function eitherMoves(a: Moves, b: Moves): Moves {
  return { left: a.left || b.left, right: a.right || b.right, jump: a.jump || b.jump };
}

/** Anything pressed: how player 2 joins. */
export function anyMove(m: Moves): boolean {
  return m.left || m.right || m.jump;
}
