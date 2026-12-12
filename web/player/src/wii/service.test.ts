import { describe, expect, it } from "vitest";
import type { RemoteCommand } from "./controls";
import { type ScreenPoint, spotsFor } from "./pointer";
import { WiiRemote } from "./remote";
import { ASLEEP_AFTER_MS, RemoteService, TRY_AGAIN_MS } from "./service";
import { FakeRemote } from "./testing";
import type { Hid, HidConnectionEvent, HidDevice } from "./webhid";

/** navigator.hid with the given devices already allowed. */
class FakeHid implements Hid {
  private listeners: Record<string, ((e: HidConnectionEvent) => void)[]> = { connect: [], disconnect: [] };
  constructor(public devices: HidDevice[]) {}
  async getDevices() {
    return this.devices;
  }
  async requestDevice() {
    return this.devices.slice(0, 1);
  }
  addEventListener(type: "connect" | "disconnect", l: (e: HidConnectionEvent) => void) {
    this.listeners[type]?.push(l);
  }
  removeEventListener() {}
  fire(type: "connect" | "disconnect", device: HidDevice) {
    for (const l of this.listeners[type] ?? []) l({ device });
  }
}

class MemoryStorage {
  values = new Map<string, string>();
  getItem(k: string) {
    return this.values.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.values.set(k, v);
  }
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
const NONE = [0xff, 0xff, 0xff, 0xff, 0xff];
/** Report 0x37 with these two core-button bytes and the Nunchuk at rest. */
const report = (b0 = 0, b1 = 0) => [b0, b1, 0x80, 0x80, 0x80, ...NONE, ...NONE, 130, 123, 0, 0, 0, 0x03];
const SCREEN = { width: 1920, height: 1080 };
/** Report 0x37 with the camera seeing the bar's two lights where the remote points at `point` (bar below). */
function pointing(point: ScreenPoint): number[] {
  const [a, b] = spotsFor(point, SCREEN, "below");
  const ir = [a!.x & 0xff, a!.y & 0xff, ((a!.y >> 8) << 6) | ((a!.x >> 8) << 4) | ((b!.y >> 8) << 2) | (b!.x >> 8), b!.x & 0xff, b!.y & 0xff];
  return [0, 0, 0x80, 0x80, 0x80, ...ir, ...NONE, 130, 123, 0, 0, 0, 0x03];
}

function setUp(devices: HidDevice[], enabled = true) {
  let clock = 0;
  let tick: (() => void) | null = null;
  const storage = new MemoryStorage();
  if (enabled) storage.setItem("scd-wii", JSON.stringify({ enabled: true }));
  const hid = new FakeHid(devices);
  const commands: RemoteCommand[] = [];
  const points: (ScreenPoint | null)[] = [];
  const service = new RemoteService({
    hid,
    storage,
    now: () => clock,
    every: (run) => {
      tick = run;
      return () => (tick = null);
    },
    makeRemote: (d, o) => new WiiRemote(d, { ...o, now: () => clock, timeoutMs: 20, pause: async () => {} }),
    onCommand: (c) => commands.push(c),
    onPointer: (p) => points.push(p),
    screen: () => SCREEN,
  });
  return {
    service,
    hid,
    storage,
    commands,
    points,
    advance: async (ms: number) => {
      clock += ms;
      tick?.();
      await settle();
    },
  };
}

describe("RemoteService (WR1)", () => {
  it("off unless switched on on this computer; unsupported without WebHID", () => {
    expect(setUp([], false).service.status).toEqual({ kind: "off" });
    expect(new RemoteService({ hid: null }).status).toEqual({ kind: "unsupported" });
  });

  it("switched on, opens the remote allowed before and is connected once data reports come", async () => {
    const remote = new FakeRemote(true);
    const { service } = setUp([remote]);
    await service.resume();
    expect(service.status.kind).toBe("connecting");
    remote.emit(0x37, report());
    await settle();
    expect(service.status).toEqual({ kind: "connected", batteryLow: false, nunchuk: true });
  });

  it("skips the DolphinBar's empty slots and uses the one with the remote", async () => {
    const empty = new FakeRemote(false);
    empty.present = false;
    const remote = new FakeRemote(false);
    const { service } = setUp([empty, empty, remote]);
    await service.resume();
    remote.emit(0x37, report());
    await settle();
    expect(service.status.kind).toBe("connected");
    expect(empty.opened).toBe(false);
  });

  it("a press goes to the page as a command", async () => {
    const remote = new FakeRemote(false);
    const { service, commands } = setUp([remote]);
    await service.resume();
    remote.emit(0x37, report(0, 0x08)); // A
    remote.emit(0x37, report(0, 0));
    remote.emit(0x37, report(0x02, 0)); // right
    await settle();
    expect(commands).toEqual([
      { kind: "button", button: "a" },
      { kind: "move", direction: "right" },
    ]);
  });

  it("a game can read every report and drop or turn the commands while it is open (Colony Run, PG2)", async () => {
    const remote = new FakeRemote(false);
    const { service, commands } = setUp([remote]);
    await service.resume();
    const states: boolean[] = [];
    const off = service.onState((state) => states.push(state.buttons.two));
    service.setCommandMap(() => null); // running and jumping: the game reads the buttons itself
    remote.emit(0x37, report(0, 0x01)); // 2 held
    remote.emit(0x37, report(0, 0));
    await settle();
    expect(states).toEqual([true, false]);
    expect(commands).toEqual([]);
    // At a question, held sideways: the pad's up is the child's left, and 2 presses.
    service.setCommandMap((c) => (c.kind === "move" && c.direction === "up" ? { kind: "move", direction: "left" } : c.kind === "button" && c.button === "two" ? { kind: "button", button: "a" } : c));
    remote.emit(0x37, report(0x08, 0)); // up
    remote.emit(0x37, report(0, 0));
    remote.emit(0x37, report(0, 0x01)); // 2
    await settle();
    expect(commands).toEqual([
      { kind: "move", direction: "left" },
      { kind: "button", button: "a" },
    ]);
    service.setCommandMap(null);
    off();
    const heard = states.length;
    remote.emit(0x37, report(0, 0));
    remote.emit(0x37, report(0, 0x08)); // A
    await settle();
    expect(commands.at(-1)).toEqual({ kind: "button", button: "a" });
    expect(states).toHaveLength(heard); // no longer listening
  });

  it("with no remote yet, tries the allowed devices again until one answers", async () => {
    const remote = new FakeRemote(false);
    remote.present = false;
    const { service, advance } = setUp([remote]);
    await service.resume();
    expect(service.status.kind).toBe("waiting");
    remote.present = true; // synced to the bar
    await advance(TRY_AGAIN_MS);
    remote.emit(0x37, report());
    await settle();
    expect(service.status.kind).toBe("connected");
  });

  it("asleep when the data reports stop; asks for a status, and sets the remote up again when it wakes", async () => {
    const remote = new FakeRemote(false);
    const { service, advance } = setUp([remote]);
    await service.resume();
    remote.emit(0x37, report());
    await settle();
    await advance(ASLEEP_AFTER_MS + 1);
    expect(service.status.kind).toBe("asleep");
    const before = remote.sent.length;
    remote.irOn = false; // it woke up afresh: the camera is off
    await advance(10_000);
    const sent = remote.sent.slice(before).map((s) => s.id);
    expect(sent[0]).toBe(0x15); // the status request
    expect(sent).toContain(0x13); // the camera set up again
    expect(sent.at(-1)).toBe(0x12); // and report 0x37 asked for again
    remote.emit(0x37, report());
    await settle();
    expect(service.status.kind).toBe("connected");
  });

  it("a page too busy to read the reports looks asleep, but a direction held through it moves once (WR1)", async () => {
    const remote = new FakeRemote(false);
    const { service, commands, advance } = setUp([remote]);
    await service.resume();
    remote.emit(0x37, report(0x08, 0)); // up, held
    await settle();
    await advance(ASLEEP_AFTER_MS + 1); // the reports held up (a game loading)
    expect(service.status.kind).toBe("asleep");
    remote.emit(0x37, report(0x08, 0)); // still held when they catch up
    remote.emit(0x37, report());
    await settle();
    expect(commands).toEqual([{ kind: "move", direction: "up" }]);
  });

  it("over Bluetooth: a remote that disconnects is dropped, and opened again when it connects", async () => {
    const remote = new FakeRemote(false);
    const { service, hid } = setUp([remote]);
    await service.resume();
    hid.fire("disconnect", remote);
    await settle();
    expect(service.status.kind).toBe("waiting");
    expect(remote.opened).toBe(false);
    hid.fire("connect", remote);
    await settle();
    expect(remote.opened).toBe(true);
  });

  it("the switch is remembered on this computer, and off closes the remote", async () => {
    const remote = new FakeRemote(false);
    const { service, storage } = setUp([remote], false);
    await service.setEnabled(true);
    expect(storage.getItem("scd-wii")).toBe('{"enabled":true,"bar":"below"}');
    expect(remote.opened).toBe(true);
    await service.setEnabled(false);
    expect(service.status).toEqual({ kind: "off" });
    expect(remote.opened).toBe(false);
  });
});

describe("RemoteService: pointing (WR2)", () => {
  it("passes on where the remote points, and nothing more while it points away", async () => {
    const remote = new FakeRemote(false);
    const { service, points } = setUp([remote]);
    await service.resume();
    remote.emit(0x37, report()); // no lights in view
    remote.emit(0x37, pointing({ x: 600, y: 400 }));
    await settle();
    expect(points).toHaveLength(1);
    expect(points[0]?.x).toBeCloseTo(600, -1);
    expect(points[0]?.y).toBeCloseTo(400, -1);
  });

  it("the cursor goes when the remote sleeps or the switch goes off", async () => {
    const remote = new FakeRemote(false);
    const { service, points, advance } = setUp([remote]);
    await service.resume();
    remote.emit(0x37, pointing({ x: 600, y: 400 }));
    await settle();
    await advance(ASLEEP_AFTER_MS + 1);
    expect(points.at(-1)).toBeNull();
    remote.emit(0x37, pointing({ x: 600, y: 400 }));
    await settle();
    expect(points.at(-1)).not.toBeNull();
    await service.setEnabled(false);
    expect(points.at(-1)).toBeNull();
  });

  it("where the sensor bar is: below unless chosen, and remembered", async () => {
    const remote = new FakeRemote(false);
    const { service, storage } = setUp([remote]);
    expect(service.bar).toBe("below");
    service.setBar("above");
    expect(service.bar).toBe("above");
    expect(JSON.parse(storage.getItem("scd-wii") ?? "{}")).toEqual({ enabled: true, bar: "above" });
  });
});
