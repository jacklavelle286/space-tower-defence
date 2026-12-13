import { describe, expect, it } from "vitest";
import { WiiRemote, type RemoteState } from "./remote";
import { FakeRemote } from "./testing";

const settle = () => new Promise((r) => setTimeout(r, 0));
const NONE = [0xff, 0xff, 0xff, 0xff, 0xff];

function started(device: FakeRemote, timeoutMs = 50) {
  const states: RemoteState[] = [];
  const log: string[] = [];
  const remote = new WiiRemote(device, { onState: (s) => states.push(s), onLog: (l) => log.push(l), timeoutMs, pause: async () => {} });
  return { remote, states, log };
}

describe("WiiRemote", () => {
  it("opens the remote, sets up the camera and the Nunchuk, then asks for report 0x37", async () => {
    const device = new FakeRemote(true);
    const { remote, log } = started(device);
    await remote.start();
    expect(device.opened).toBe(true);
    const ids = device.sent.map((s) => s.id);
    // Light 1, the camera's two switches and five register writes, the status request, the Nunchuk's two writes and
    // its ID read, then the reporting mode.
    expect(ids).toEqual([0x11, 0x13, 0x1a, 0x16, 0x16, 0x16, 0x16, 0x16, 0x15, 0x16, 0x16, 0x17, 0x12]);
    expect(device.sent.at(-1)?.data).toEqual([0x04, 0x37]);
    expect(remote.current.extension).toBe("Nunchuk");
    expect(remote.current.battery).toBe(0xc0);
    expect(log).toContain("camera (sensitivity 1): done");
  });

  it("lights its player's number: light 1 unless told (Colony Run's second player has light 2)", async () => {
    const one = new FakeRemote(true);
    await started(one).remote.start();
    expect(one.sent[0]).toEqual({ id: 0x11, data: [0x10] });
    const two = new FakeRemote(true);
    await new WiiRemote(two, { onState: () => {}, timeoutMs: 50, pause: async () => {}, player: 2 }).start();
    expect(two.sent[0]).toEqual({ id: 0x11, data: [0x20] });
  });

  it("says there is no extension when none is plugged in", async () => {
    const device = new FakeRemote(false);
    const { remote } = started(device);
    await remote.start();
    expect(device.sent.map((s) => s.id)).not.toContain(0x17);
    expect(remote.current.extension).toBe("none");
  });

  it("turns report 0x37 into buttons, the Nunchuk and the light spots, and counts reports per second", async () => {
    const device = new FakeRemote(true);
    const { remote } = started(device);
    await remote.start();
    device.emit(0x37, [0x00, 0x08, 0x80, 0x80, 0x80, 0x10, 0x20, 0x0f, 0xff, 0xff, ...NONE, 228, 128, 0, 0, 0, 0x01]);
    await settle();
    const s = remote.current;
    expect(s.buttons.a).toBe(true);
    expect(s.spots).toEqual([{ x: 0x10, y: 0x20 }]);
    expect(s.nunchuk).toMatchObject({ x: 1, y: 0, c: true, z: false });
    expect(s.reportsPerSecond).toBe(1);
    expect(s.lastDataAt).not.toBeNull();
    expect(remote.recording().at(-1)?.id).toBe(0x37);
  });

  it("sets up a Nunchuk plugged in later, and asks for report 0x37 again after the status report", async () => {
    const device = new FakeRemote(false);
    const { remote } = started(device);
    await remote.start();
    device.sent.length = 0;
    device.nunchuk = true;
    device.emit(0x20, [0, 0, 0x0a, 0, 0, 0xc0]);
    await settle();
    await settle();
    expect(remote.current.extension).toBe("Nunchuk");
    expect(device.sent.map((s) => s.id)).toEqual([0x16, 0x16, 0x17, 0x12]);
  });

  it("forgets the Nunchuk when it is pulled out", async () => {
    const device = new FakeRemote(true);
    const { remote, log } = started(device);
    await remote.start();
    device.emit(0x20, [0, 0, 0x08, 0, 0, 0xc0]);
    await settle();
    expect(remote.current.extension).toBe("none");
    expect(remote.current.nunchuk).toBeNull();
    expect(log).toContain("extension: unplugged");
  });

  it("keeps going when the remote does not answer the set-up, so the buttons still work", async () => {
    const device = new FakeRemote(true, false);
    const { remote, log } = started(device, 5);
    await remote.start();
    expect(log.some((l) => l.startsWith("camera (sensitivity 1): failed: no answer"))).toBe(true);
    expect(log.some((l) => l.startsWith("status: failed"))).toBe(true);
    expect(device.sent.at(-1)).toEqual({ id: 0x12, data: [0x04, 0x37] });
  });

  it("tries a refused register write again, as the owner's remote needed (error 7)", async () => {
    const device = new FakeRemote(true);
    device.writeErrors = [7];
    const { remote, log } = started(device);
    await remote.start();
    expect(log).toContain("writing 0xb00030 gave error 7; trying again");
    expect(log).toContain("camera (sensitivity 1): done");
    expect(device.sent.filter((s) => s.id === 0x16 && s.data[1] === 0xb0 && s.data[3] === 0x30)).toHaveLength(3);
  });

  it("gives up on the camera after three refusals of one write, and the rest still starts", async () => {
    const device = new FakeRemote(true);
    device.writeErrors = [7, 7, 7];
    const { remote, log } = started(device);
    await remote.start();
    expect(log).toContain("camera (sensitivity 1): failed: writing 0xb00030 gave error 7 (3 tries)");
    expect(remote.current.extension).toBe("Nunchuk");
    expect(device.sent.at(-1)).toEqual({ id: 0x12, data: [0x04, 0x37] });
  });

  it("sets the camera up again on request, then asks for the status (which asks for report 0x37 again)", async () => {
    const device = new FakeRemote(false);
    const { remote, log } = started(device);
    await remote.start();
    device.sent.length = 0;
    await remote.setUpCamera();
    await settle();
    expect(device.sent.map((s) => s.id)).toEqual([0x13, 0x1a, 0x16, 0x16, 0x16, 0x16, 0x16, 0x15, 0x12]);
    expect(log.filter((l) => l === "camera (sensitivity 1): done")).toHaveLength(2);
  });

  it("writes the sensitivity asked for", async () => {
    const device = new FakeRemote(false);
    const { remote, log } = started(device);
    await remote.start();
    device.sent.length = 0;
    await remote.setUpCamera("max");
    const block1 = device.sent.find((s) => s.id === 0x16 && s.data[1] === 0xb0 && s.data[2] === 0x00 && s.data[3] === 0x00);
    expect(block1?.data.slice(5, 14)).toEqual([0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x90, 0x00, 0xc0]);
    expect(log).toContain("camera (sensitivity max): done");
  });

  it("rumbles for a while (PG2A): on, every other report keeps the rumble bit set, then off", async () => {
    const device = new FakeRemote(false);
    const { remote } = started(device);
    await remote.start();
    device.sent.length = 0;
    remote.rumble(30);
    await remote.poke();
    expect(device.sent[0]).toEqual({ id: 0x10, data: [0x01] });
    expect(device.sent.find((r) => r.id === 0x15)).toEqual({ id: 0x15, data: [0x01] });
    await new Promise((r) => setTimeout(r, 60));
    expect(device.sent.at(-1)).toEqual({ id: 0x10, data: [0x00] });
    await remote.poke();
    expect(device.sent.filter((r) => r.id === 0x15).at(-1)).toEqual({ id: 0x15, data: [0x00] });
  });

  it("reads the remote's motion from report 0x37", async () => {
    const device = new FakeRemote(false);
    const { remote } = started(device);
    await remote.start();
    device.emit(0x37, [0, 0, 0x80, 0x80, 0x80 + 26, ...new Array(16).fill(0xff)]);
    await settle();
    expect(remote.current.accel).toEqual({ x: 0, y: 0, z: 1 });
  });

  it("closes the remote and stops listening on stop", async () => {
    const device = new FakeRemote(false);
    const { remote, states } = started(device);
    await remote.start();
    await remote.stop();
    const before = states.length;
    device.emit(0x37, new Array(21).fill(0));
    await settle();
    expect(device.opened).toBe(false);
    expect(states.length).toBe(before);
  });
});

describe("WiiRemote, after it sleeps (WR1)", () => {
  function clocked(device: FakeRemote) {
    let clock = 0;
    const log: string[] = [];
    const remote = new WiiRemote(device, { onState: () => {}, onLog: (l) => log.push(l), now: () => clock, timeoutMs: 20, pause: async () => {} });
    return { remote, log, later: (ms: number) => (clock += ms) };
  }

  it("a data report in its first mode (0x30, buttons only) means it started afresh: all of the set-up again", async () => {
    const device = new FakeRemote(false);
    const { remote, log, later } = clocked(device);
    await remote.start();
    later(10_000);
    const before = device.sent.length;
    device.emit(0x30, [0x00, 0x08]);
    await settle();
    await settle();
    const again = device.sent.slice(before).map((s) => s.id);
    expect(again[0]).toBe(0x11);
    expect(again.at(-1)).toBe(0x12);
    expect(log).toContain("setting up again: report 0x30");
  });

  it("not more than once in five seconds, so a camera that will not start is not set up over and over", async () => {
    const device = new FakeRemote(false);
    device.irOn = false;
    const { remote, later } = clocked(device);
    await remote.start();
    later(1000);
    const before = device.sent.length;
    await remote.poke();
    await settle();
    expect(device.sent.slice(before).map((s) => s.id)).toEqual([0x15, 0x12]); // asked, then only the mode again
  });
});
