// The remote's buttons and the Nunchuk's stick as commands (WR1): a button counts once when it goes down; the D-pad
// and the stick move the highlight once at once, then again while held (after REPEAT_AFTER_MS, every REPEAT_EVERY_MS),
// like a key held down. Holding the Nunchuk's Z turns the stick's up and down into scrolling the page instead (WR2,
// owner 2026-12-11): the further it is pushed, the faster. Pure apart from the clock it is given, so the tests drive
// it with recorded states.
import type { Buttons, Nunchuk } from "./protocol";

export type Direction = "up" | "down" | "left" | "right";

/** The buttons that are not directions. `c` and `z` are the Nunchuk's. */
export type RemoteButton = "a" | "b" | "one" | "two" | "plus" | "minus" | "home" | "c" | "z";

/** `pixels`: how far to scroll the page, down when positive. */
export type RemoteCommand =
  | { readonly kind: "move"; readonly direction: Direction }
  | { readonly kind: "button"; readonly button: RemoteButton }
  | { readonly kind: "scroll"; readonly pixels: number };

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
/** With Z held, the stick scrolls at up to this many pixels a second, pushed all the way [ASSUMPTION; tuned on the
 *  television]; under SCROLL_DEAD of its reach it does not scroll. One report's step counts at most SCROLL_STEP_MOST_MS,
 *  so reports that arrive late together do not jump the page. */
export const SCROLL_FASTEST = 1500;
const SCROLL_DEAD = 0.2;
const SCROLL_STEP_MOST_MS = 50;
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
  /** After scrolling with Z, the stick moves the highlight again only once it has come back to the middle, so letting
   *  go of Z with the stick still pushed does not move the highlight. */
  private waitForCentre = false;

  constructor(private readonly emit: (command: RemoteCommand) => void) {}

  /** The latest state; call on every report. */
  feed(input: ControlInput, now: number): void {
    const step = Math.min(Math.max(now - this.lastFeed, 0), SCROLL_STEP_MOST_MS);
    if (now - this.lastFeed > REPORT_GAP_MS) this.nextRepeat = Math.max(this.nextRepeat, now + REPEAT_EVERY_MS);
    this.lastFeed = now;
    const down = new Set<RemoteButton>();
    for (const [bit, name] of CORE) if (input.buttons[bit]) down.add(name);
    if (input.nunchuk?.c === true) down.add("c");
    if (input.nunchuk?.z === true) down.add("z");
    for (const name of down) if (!this.held.has(name)) this.emit({ kind: "button", button: name });
    this.held = down;

    const scrolling = down.has("z") && input.nunchuk !== null;
    if (scrolling && input.nunchuk !== null) this.scroll(input.nunchuk, step);
    const direction = padDirection(input.buttons) ?? (scrolling ? null : this.stickDirection(input.nunchuk));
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
    this.waitForCentre = false;
    if (recentre) this.centre = null;
  }

  /** The stick's push from where it rests, -1..1 of its reach either way (up and right positive). */
  private stick(nunchuk: Nunchuk): { readonly x: number; readonly y: number } {
    if (this.centre === null) {
      const rests = Math.abs(nunchuk.rawX - 128) <= CENTRE_LIMIT && Math.abs(nunchuk.rawY - 128) <= CENTRE_LIMIT;
      this.centre = rests ? { x: nunchuk.rawX, y: nunchuk.rawY } : { x: 128, y: 128 };
    }
    return { x: (nunchuk.rawX - this.centre.x) / STICK_REACH, y: (nunchuk.rawY - this.centre.y) / STICK_REACH };
  }

  private scroll(nunchuk: Nunchuk, step: number): void {
    const { x, y } = this.stick(nunchuk);
    if (Math.max(Math.abs(x), Math.abs(y)) >= STICK_RELEASE) this.waitForCentre = true;
    const push = Math.min((Math.abs(y) - SCROLL_DEAD) / (1 - SCROLL_DEAD), 1);
    if (push <= 0 || step <= 0) return;
    // Up the stick, up the page.
    this.emit({ kind: "scroll", pixels: -Math.sign(y) * push * SCROLL_FASTEST * (step / 1000) });
  }

  private stickDirection(nunchuk: Nunchuk | null): Direction | null {
    if (nunchuk === null) return null;
    const { x, y } = this.stick(nunchuk);
    if (this.waitForCentre) {
      if (Math.max(Math.abs(x), Math.abs(y)) >= STICK_RELEASE) return null;
      this.waitForCentre = false;
    }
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
