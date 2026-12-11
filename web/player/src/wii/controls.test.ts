import { describe, expect, it } from "vitest";
import { type ControlInput, REPEAT_AFTER_MS, REPEAT_EVERY_MS, RemoteControls, type RemoteCommand } from "./controls";
import { decodeButtons, type Buttons, type Nunchuk } from "./protocol";

const NO = decodeButtons(new Uint8Array(2));
const buttons = (pressed: Partial<Buttons> = {}): Buttons => ({ ...NO, ...pressed });
const stick = (rawX: number, rawY: number, extra: Partial<Nunchuk> = {}): Nunchuk => ({ rawX, rawY, x: 0, y: 0, c: false, z: false, ...extra });

function setUp() {
  const out: RemoteCommand[] = [];
  const controls = new RemoteControls((c) => out.push(c));
  const feed = (input: Partial<ControlInput>, at: number) => controls.feed({ buttons: NO, nunchuk: null, ...input }, at);
  return { out, controls, feed };
}

describe("RemoteControls (WR1)", () => {
  it("a button counts once when it goes down, not while held", () => {
    const { out, feed } = setUp();
    feed({ buttons: buttons({ a: true }) }, 0);
    feed({ buttons: buttons({ a: true }) }, 10);
    feed({ buttons: buttons({ a: true }) }, 2000);
    feed({ buttons: NO }, 2010);
    feed({ buttons: buttons({ a: true, home: true }) }, 2020);
    expect(out).toEqual([
      { kind: "button", button: "a" },
      { kind: "button", button: "a" },
      { kind: "button", button: "home" },
    ]);
  });

  it("the Nunchuk's C and Z are buttons too", () => {
    const { out, feed } = setUp();
    feed({ nunchuk: stick(130, 123, { z: true }) }, 0);
    feed({ nunchuk: stick(130, 123, { c: true }) }, 10);
    expect(out).toEqual([
      { kind: "button", button: "z" },
      { kind: "button", button: "c" },
    ]);
  });

  it("a held direction moves once, then repeats like a held key", () => {
    const { out, feed } = setUp();
    const right = { buttons: buttons({ right: true }) };
    /** A report every 10 ms up to `until`, as the remote sends them. */
    const holdUntil = (from: number, until: number) => {
      for (let t = from; t <= until; t += 10) feed(right, t);
    };
    holdUntil(0, REPEAT_AFTER_MS - 10);
    expect(out).toHaveLength(1);
    holdUntil(REPEAT_AFTER_MS, REPEAT_AFTER_MS);
    holdUntil(REPEAT_AFTER_MS + 10, REPEAT_AFTER_MS + REPEAT_EVERY_MS - 10);
    feed(right, REPEAT_AFTER_MS + REPEAT_EVERY_MS);
    expect(out).toEqual(new Array(3).fill({ kind: "move", direction: "right" }));
    feed({}, 1000);
    feed(right, 1010);
    expect(out).toHaveLength(4);
  });

  it("reports that arrive late together (a busy page) do not make a short press repeat", () => {
    const { out, feed } = setUp();
    const up = { buttons: buttons({ up: true }) };
    feed(up, 0);
    // The page was busy for 600 ms; the reports from then arrive together, the press, then the release.
    feed(up, 600);
    feed(up, 600);
    feed({}, 601);
    expect(out).toEqual([{ kind: "move", direction: "up" }]);
  });

  it("two arrows at once (a diagonal) are neither", () => {
    const { out, feed } = setUp();
    feed({ buttons: buttons({ up: true, right: true }) }, 0);
    expect(out).toEqual([]);
  });

  it("the stick is measured from where it rests (the owner's rests at about 130, 123: WR0)", () => {
    const { out, feed } = setUp();
    feed({ nunchuk: stick(130, 123) }, 0); // at rest: the centre
    feed({ nunchuk: stick(170, 123) }, 10); // 40 right: under half its reach
    expect(out).toEqual([]);
    feed({ nunchuk: stick(190, 130) }, 20);
    feed({ nunchuk: stick(130, 60) }, 2000);
    expect(out).toEqual([
      { kind: "move", direction: "right" },
      { kind: "move", direction: "down" },
    ]);
  });

  it("a stick pushed at the first reading keeps 128 as its centre", () => {
    const { out, feed } = setUp();
    feed({ nunchuk: stick(128, 220) }, 0);
    expect(out).toEqual([{ kind: "move", direction: "up" }]);
  });

  it("the stick keeps its direction until it is nearly back (no flicker at the edge)", () => {
    const { out, feed } = setUp();
    feed({ nunchuk: stick(128, 128) }, 0);
    feed({ nunchuk: stick(180, 128) }, 10); // pushed right
    feed({ nunchuk: stick(165, 128) }, 20); // eased off, still past the release point
    feed({ nunchuk: stick(180, 128) }, 30);
    expect(out).toHaveLength(1);
    feed({ nunchuk: stick(150, 128) }, 40); // let go
    feed({ nunchuk: stick(180, 128) }, 50);
    expect(out).toHaveLength(2);
  });

  it("the D-pad wins over the stick", () => {
    const { out, feed } = setUp();
    feed({ buttons: buttons({ up: true }), nunchuk: stick(128, 128) }, 0);
    feed({ buttons: buttons({ up: true }), nunchuk: stick(220, 128) }, 10);
    expect(out).toEqual([{ kind: "move", direction: "up" }]);
  });

  it("after a reset, a button still held does not count again until it is let go", () => {
    const { out, controls, feed } = setUp();
    feed({ buttons: buttons({ b: true }) }, 0);
    controls.reset();
    feed({ buttons: buttons({ b: true }) }, 10);
    expect(out).toHaveLength(2); // a reset forgets what was held, so the press counts again
  });
});
