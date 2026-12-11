import { describe, expect, it } from "vitest";
import { decodeButtons, type Buttons, type Nunchuk } from "../../wii/protocol";
import { anyMove, eitherMoves, keyMoves, remoteMoves } from "./input";

const NO = decodeButtons(new Uint8Array(2));
const buttons = (pressed: Partial<Buttons> = {}): Buttons => ({ ...NO, ...pressed });
const nunchuk = (x: number, extra: Partial<Nunchuk> = {}): Nunchuk => ({ rawX: 128, rawY: 128, x, y: 0, c: false, z: false, ...extra });

describe("Colony Run's controls (PG0)", () => {
  it("held sideways, the + pad turns a quarter: the arrow towards the screen goes left; 2 jumps", () => {
    expect(remoteMoves({ buttons: buttons({ up: true }), nunchuk: null })).toEqual({ left: true, right: false, jump: false });
    expect(remoteMoves({ buttons: buttons({ down: true, two: true }), nunchuk: null })).toEqual({ left: false, right: true, jump: true });
    // A is not a jump held sideways (it sits under the hand), and the pad's own left and right do nothing.
    expect(anyMove(remoteMoves({ buttons: buttons({ a: true, left: true, right: true }), nunchuk: null }))).toBe(false);
  });

  it("with a Nunchuk, the stick moves (past a dead zone) and A jumps", () => {
    expect(remoteMoves({ buttons: NO, nunchuk: nunchuk(-0.6) })).toEqual({ left: true, right: false, jump: false });
    expect(remoteMoves({ buttons: buttons({ a: true }), nunchuk: nunchuk(0.2) })).toEqual({ left: false, right: false, jump: true });
  });

  it("two players share the keyboard: arrows and Space, then A, D and W", () => {
    const held = new Set(["ArrowRight", "KeyW"]);
    expect(keyMoves(held, 1)).toEqual({ left: false, right: true, jump: false });
    expect(keyMoves(held, 2)).toEqual({ left: false, right: false, jump: true });
    expect(eitherMoves(keyMoves(held, 1), keyMoves(held, 2))).toEqual({ left: false, right: true, jump: true });
  });
});
