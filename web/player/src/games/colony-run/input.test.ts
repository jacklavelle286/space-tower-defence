import { describe, expect, it } from "vitest";
import { decodeButtons, type Buttons, type Nunchuk } from "../../wii/protocol";
import { anyMove, eitherMoves, keyMoves, remoteMoves, SHAKE_G } from "./input";

const NO = decodeButtons(new Uint8Array(2));
const buttons = (pressed: Partial<Buttons> = {}): Buttons => ({ ...NO, ...pressed });
const nunchuk = (x: number, extra: Partial<Nunchuk> = {}): Nunchuk => ({ rawX: 128, rawY: 128, x, y: 0, c: false, z: false, ...extra });

describe("Colony Run's controls (PG0)", () => {
  it("held sideways, the + pad turns a quarter: the arrow towards the screen goes left; 2 jumps", () => {
    expect(remoteMoves({ buttons: buttons({ up: true }), nunchuk: null })).toMatchObject({ left: true, right: false, jump: false });
    expect(remoteMoves({ buttons: buttons({ down: true, two: true }), nunchuk: null })).toMatchObject({ left: false, right: true, jump: true });
    // A is not a jump held sideways (it sits under the hand), and the pad's own left and right do nothing.
    expect(anyMove(remoteMoves({ buttons: buttons({ a: true, left: true, right: true }), nunchuk: null }))).toBe(false);
  });

  it("with a Nunchuk, the stick moves (past a dead zone) and A jumps", () => {
    expect(remoteMoves({ buttons: NO, nunchuk: nunchuk(-0.6) })).toMatchObject({ left: true, right: false, jump: false });
    expect(remoteMoves({ buttons: buttons({ a: true }), nunchuk: nunchuk(0.2) })).toMatchObject({ left: false, right: false, jump: true });
  });

  it("two players share the keyboard: arrows and Space, then A, D and W", () => {
    const held = new Set(["ArrowRight", "KeyW"]);
    expect(keyMoves(held, 1)).toMatchObject({ left: false, right: true, jump: false });
    expect(keyMoves(held, 2)).toMatchObject({ left: false, right: false, jump: true });
    expect(eitherMoves(keyMoves(held, 1), keyMoves(held, 2))).toMatchObject({ left: false, right: true, jump: true });
  });

  it("PG2A: sprint, spin and zoom down by keys: Shift, X and ↓ (S for player 2)", () => {
    expect(keyMoves(new Set(["ShiftLeft", "KeyX", "ArrowDown"]), 1)).toMatchObject({ sprint: true, spin: true, pound: true });
    expect(keyMoves(new Set(["KeyS"]), 2)).toMatchObject({ pound: true, sprint: false });
  });

  it("PG2A: held sideways, 1 sprints and the pad's down (its left button) zooms down; with a Nunchuk, C and Z", () => {
    expect(remoteMoves({ buttons: buttons({ one: true, left: true }), nunchuk: null })).toMatchObject({ sprint: true, pound: true });
    expect(remoteMoves({ buttons: buttons({ one: true }), nunchuk: nunchuk(0, { c: true, z: true }) })).toMatchObject({ sprint: true, pound: true });
    expect(remoteMoves({ buttons: buttons({ one: true }), nunchuk: nunchuk(0) })).toMatchObject({ sprint: false });
  });

  it("PG2A: a shake of the remote or the Nunchuk spins; resting does not", () => {
    const rest = { x: 0, y: 0, z: 1 };
    const shake = { x: SHAKE_G, y: 1, z: 1 };
    expect(remoteMoves({ buttons: NO, nunchuk: null, accel: rest }).spin).toBe(false);
    expect(remoteMoves({ buttons: NO, nunchuk: null, accel: shake }).spin).toBe(true);
    expect(remoteMoves({ buttons: NO, nunchuk: nunchuk(0, { accel: shake }), accel: rest }).spin).toBe(true);
  });

  it("PG2B: B grabs (the crystal pointed at), with or without a Nunchuk", () => {
    expect(remoteMoves({ buttons: buttons({ b: true }), nunchuk: null }).grab).toBe(true);
    expect(remoteMoves({ buttons: buttons({ b: true }), nunchuk: nunchuk(0) }).grab).toBe(true);
    expect(eitherMoves(keyMoves(new Set(), 1), remoteMoves({ buttons: buttons({ b: true }), nunchuk: null })).grab).toBe(true);
  });
});
