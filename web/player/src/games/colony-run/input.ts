// Colony Run's controls (PG0, scope-platform-game.md §3.4) [PROPOSAL; settled with the remote in hand]: move and jump,
// for each player, from the keyboard or a Wii Remote. A remote without a Nunchuk is held sideways (the + pad on the
// left, 1 and 2 on the right), so its + pad turns a quarter: the arrow that points at the screen when it is held
// upright points left. With a Nunchuk, the stick moves and A jumps; 2 jumps either way.
//
// PG2A (scope §3.4, §3.5): sprint (Shift; 1 held sideways; C), spin (X; a shake of the remote or the Nunchuk) and zoom
// down (↓; the pad's down as held sideways, which is its left button; Z). A second jump press in the air is the
// double jump, in hero.ts.
import type { Moves } from "./hero";
import { type Accel, accelSize, type Buttons, type Nunchuk } from "../../wii/protocol";

export type PlayerNumber = 1 | 2;

/** Keyboard codes (`KeyboardEvent.code`) for each player. */
interface PlayerKeys {
  readonly left: readonly string[];
  readonly right: readonly string[];
  readonly jump: readonly string[];
  readonly sprint: readonly string[];
  readonly spin: readonly string[];
  readonly pound: readonly string[];
}

export const KEYS: Readonly<Record<PlayerNumber, PlayerKeys>> = {
  1: { left: ["ArrowLeft"], right: ["ArrowRight"], jump: ["Space", "ArrowUp"], sprint: ["ShiftLeft", "ShiftRight"], spin: ["KeyX"], pound: ["ArrowDown"] },
  // PG4: player 2's sprint and spin [PROPOSAL].
  2: { left: ["KeyA"], right: ["KeyD"], jump: ["KeyW"], sprint: ["KeyQ"], spin: ["KeyE"], pound: ["KeyS"] },
};

export function keyMoves(held: ReadonlySet<string>, player: PlayerNumber): Moves {
  const keys = KEYS[player];
  const any = (codes: readonly string[]) => codes.some((c) => held.has(c));
  return { left: any(keys.left), right: any(keys.right), jump: any(keys.jump), sprint: any(keys.sprint), spin: any(keys.spin), pound: any(keys.pound) };
}

/** A shake: the remote's or the Nunchuk's motion past this many g (1 at rest) [ASSUMPTION: to tune on the TV]. */
export const SHAKE_G = 2.2;

export function shaken(accel: Accel | null | undefined): boolean {
  return accel !== null && accel !== undefined && accelSize(accel) > SHAKE_G;
}

/** The Nunchuk's stick counts as pushed past this, either way. */
const STICK_DEAD = 0.35;

export function remoteMoves(state: { readonly buttons: Buttons; readonly nunchuk: Nunchuk | null; readonly accel?: Accel | null }): Moves {
  const { buttons: b, nunchuk } = state;
  const stick = nunchuk?.x ?? 0;
  return {
    left: b.up || stick < -STICK_DEAD,
    right: b.down || stick > STICK_DEAD,
    jump: b.two || (nunchuk !== null && b.a),
    sprint: nunchuk !== null ? nunchuk.c : b.one,
    spin: shaken(state.accel) || shaken(nunchuk?.accel),
    pound: nunchuk !== null ? nunchuk.z : b.left,
    grab: b.b,
  };
}

export function eitherMoves(a: Moves, b: Moves): Moves {
  return {
    left: a.left || b.left,
    right: a.right || b.right,
    jump: a.jump || b.jump,
    sprint: a.sprint === true || b.sprint === true,
    spin: a.spin === true || b.spin === true,
    pound: a.pound === true || b.pound === true,
    grab: a.grab === true || b.grab === true,
  };
}

/** Anything pressed: how player 2 comes back after leaving (PG4). */
export function anyMove(m: Moves): boolean {
  return m.left || m.right || m.jump;
}
