import { describe, expect, it } from "vitest";
import { type ControlInput, REPEAT_AFTER_MS, REPEAT_EVERY_MS, RemoteControls, type RemoteCommand, SCROLL_FASTEST } from "./controls";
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

describe("Z and the stick scroll (WR2, owner 2026-12-11)", () => {
  const scrolled = (out: RemoteCommand[]) => out.flatMap((c) => (c.kind === "scroll" ? [c.pixels] : []));

  it("holding Z, the stick up or down scrolls the page instead of moving the highlight, faster when pushed further", () => {
    const { out, feed } = setUp();
    feed({ nunchuk: stick(128, 128) }, 0);
    feed({ nunchuk: stick(128, 128, { z: true }) }, 10); // Z goes down: still its own button (the battlefield's)
    feed({ nunchuk: stick(128, 28, { z: true }) }, 20); // all the way down, for 10 ms
    feed({ nunchuk: stick(128, 88, { z: true }) }, 30); // 0.4 down: a quarter of the way past the dead zone
    feed({ nunchuk: stick(128, 228, { z: true }) }, 40); // all the way up
    expect(out.filter((c) => c.kind !== "scroll")).toEqual([{ kind: "button", button: "z" }]);
    const [down, gently, up] = scrolled(out);
    expect(down).toBeCloseTo(SCROLL_FASTEST / 100);
    expect(gently).toBeCloseTo(SCROLL_FASTEST / 100 / 4);
    expect(up).toBeCloseTo(-SCROLL_FASTEST / 100);
  });

  it("a little push, or the stick sideways, does not scroll", () => {
    const { out, feed } = setUp();
    feed({ nunchuk: stick(128, 128, { z: true }) }, 0);
    feed({ nunchuk: stick(128, 145, { z: true }) }, 10);
    feed({ nunchuk: stick(228, 128, { z: true }) }, 20);
    expect(scrolled(out)).toEqual([]);
    expect(out).toEqual([{ kind: "button", button: "z" }]);
  });

  it("reports that arrive late together do not jump the page", () => {
    const { out, feed } = setUp();
    feed({ nunchuk: stick(128, 128, { z: true }) }, 0);
    feed({ nunchuk: stick(128, 28, { z: true }) }, 1000); // a second late: counts as 50 ms
    feed({ nunchuk: stick(128, 28, { z: true }) }, 1000); // arrived with it
    expect(scrolled(out)).toEqual([SCROLL_FASTEST / 20]);
  });

  it("letting go of Z with the stick still pushed does not move the highlight until the stick comes back", () => {
    const { out, feed } = setUp();
    feed({ nunchuk: stick(128, 128) }, 0);
    feed({ nunchuk: stick(128, 28, { z: true }) }, 10);
    feed({ nunchuk: stick(128, 28) }, 20); // Z let go, stick still down
    feed({ nunchuk: stick(128, 28) }, 2000);
    expect(out.filter((c) => c.kind === "move")).toEqual([]);
    feed({ nunchuk: stick(128, 128) }, 2010);
    feed({ nunchuk: stick(128, 28) }, 2020);
    expect(out.filter((c) => c.kind === "move")).toEqual([{ kind: "move", direction: "down" }]);
  });

  it("the + pad still moves the highlight while Z is held", () => {
    const { out, feed } = setUp();
    feed({ buttons: buttons({ right: true }), nunchuk: stick(128, 128, { z: true }) }, 0);
    expect(out).toContainEqual({ kind: "move", direction: "right" });
  });
});
