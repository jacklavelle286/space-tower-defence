// The remote's buttons and the Nunchuk's stick as commands (WR1): a button counts once when it goes down; the D-pad
// and the stick move the highlight once at once, then again while held (after REPEAT_AFTER_MS, every REPEAT_EVERY_MS),
// like a key held down. Pure apart from the clock it is given, so the tests drive it with recorded states.
import type { Buttons, Nunchuk } from "./protocol";

export type Direction = "up" | "down" | "left" | "right";

/** The buttons that are not directions. `c` and `z` are the Nunchuk's. */
export type RemoteButton = "a" | "b" | "one" | "two" | "plus" | "minus" | "home" | "c" | "z";

export type RemoteCommand = { readonly kind: "move"; readonly direction: Direction } | { readonly kind: "button"; readonly button: RemoteButton };

/** The window event a remote button that is not A, B or a direction is sent as, for the screen that uses it (the
 *  battlefield; WR3's mini games). Its detail is the RemoteButton. */
export const REMOTE_BUTTON_EVENT = "scd-remote-button";

export const REPEAT_AFTER_MS = 450;
export const REPEAT_EVERY_MS = 200;
/** Reports come every 10 ms or so. A longer gap means the page was too busy to read them (a game loading), and the
 *  ones waiting arrive together, all read at the same moment: a press would look held for the whole gap and repeat.
 *  So a gap starts the wait for a repeat again. */
export const REPORT_GAP_MS = 200;
/** The stick counts as pushed past this (of its reach, -1..1 from its centre), and let go below RELEASE. */
export const STICK_PUSH = 0.5;
export const STICK_RELEASE = 0.3;
/** A first reading this far from 128 is a stick being pushed, not its resting place, so 128 is kept as the centre. */
const CENTRE_LIMIT = 25;
/** The stick's raw reach either side of its centre (as `decodeNunchuk`'s scale). */
const STICK_REACH = 100;

const CORE: readonly (readonly [keyof Buttons, RemoteButton])[] = [
  ["a", "a"],
  ["b", "b"],
  ["one", "one"],
  ["two", "two"],
  ["plus", "plus"],
  ["minus", "minus"],
  ["home", "home"],
];

export interface ControlInput {
  readonly buttons: Buttons;
  readonly nunchuk: Nunchuk | null;
}

export class RemoteControls {
  private held = new Set<RemoteButton>();
  private direction: Direction | null = null;
  private nextRepeat = 0;
  private lastFeed = Number.NEGATIVE_INFINITY;
  /** The stick's resting raw values, taken from its first reading (the owner's rests at about 130, 123: WR0). */
  private centre: { readonly x: number; readonly y: number } | null = null;

  constructor(private readonly emit: (command: RemoteCommand) => void) {}

  /** The latest state; call on every report. */
  feed(input: ControlInput, now: number): void {
    if (now - this.lastFeed > REPORT_GAP_MS) this.nextRepeat = Math.max(this.nextRepeat, now + REPEAT_EVERY_MS);
    this.lastFeed = now;
    const down = new Set<RemoteButton>();
    for (const [bit, name] of CORE) if (input.buttons[bit]) down.add(name);
    if (input.nunchuk?.c === true) down.add("c");
    if (input.nunchuk?.z === true) down.add("z");
    for (const name of down) if (!this.held.has(name)) this.emit({ kind: "button", button: name });
    this.held = down;

    const direction = padDirection(input.buttons) ?? this.stickDirection(input.nunchuk);
    if (direction === null) {
      this.direction = null;
    } else if (direction !== this.direction) {
      this.direction = direction;
      this.nextRepeat = now + REPEAT_AFTER_MS;
      this.emit({ kind: "move", direction });
    } else if (now >= this.nextRepeat) {
      this.nextRepeat = now + REPEAT_EVERY_MS;
      this.emit({ kind: "move", direction });
    }
  }

  /** Forget what is held (the remote went to sleep, or was swapped), so nothing repeats or counts twice. Keeps the
   *  stick's centre unless `recentre`. */
  reset(recentre = false): void {
    this.held.clear();
    this.direction = null;
    if (recentre) this.centre = null;
  }

  private stickDirection(nunchuk: Nunchuk | null): Direction | null {
    if (nunchuk === null) return null;
    if (this.centre === null) {
      const rests = Math.abs(nunchuk.rawX - 128) <= CENTRE_LIMIT && Math.abs(nunchuk.rawY - 128) <= CENTRE_LIMIT;
      this.centre = rests ? { x: nunchuk.rawX, y: nunchuk.rawY } : { x: 128, y: 128 };
    }
    const x = (nunchuk.rawX - this.centre.x) / STICK_REACH;
    const y = (nunchuk.rawY - this.centre.y) / STICK_REACH;
    // Held in one direction, the stick keeps it until it comes back under RELEASE (no flicker at the edge).
    if (this.direction !== null && along(this.direction, x, y) >= STICK_RELEASE) return this.direction;
    if (Math.max(Math.abs(x), Math.abs(y)) < STICK_PUSH) return null;
    if (Math.abs(x) >= Math.abs(y)) return x > 0 ? "right" : "left";
    return y > 0 ? "up" : "down";
  }
}

/** How far the stick is pushed in a direction (negative: the other way). */
function along(direction: Direction, x: number, y: number): number {
  if (direction === "left") return -x;
  if (direction === "right") return x;
  return direction === "up" ? y : -y;
}

/** The D-pad, held pointing at the screen. Two arrows at once (a diagonal) count as neither. */
function padDirection(buttons: Buttons): Direction | null {
  const pressed = (["up", "down", "left", "right"] as const).filter((d) => buttons[d]);
  return pressed.length === 1 ? (pressed[0] ?? null) : null;
}
