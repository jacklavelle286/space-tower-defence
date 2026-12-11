import { describe, expect, it } from "vitest";
import { WiiRemote, type RemoteState } from "./remote";
import type { HidDevice, HidInputReportEvent } from "./webhid";

/** A fake remote that answers as WiiBrew describes: an acknowledgement for every register write, a status report on
 *  request (with or without a Nunchuk), and the extension's ID when it is read. */
class FakeRemote implements HidDevice {
  opened = false;
  readonly vendorId = 0x057e;
  readonly productId = 0x0306;
  readonly productName = "Nintendo RVL-CNT-01";
  readonly sent: { id: number; data: number[] }[] = [];
  /** Errors to answer the next register writes with, in order (then 0). */
  writeErrors: number[] = [];
  private listeners: ((e: HidInputReportEvent) => void)[] = [];
  constructor(
    public nunchuk: boolean,
    private readonly answer = true,
  ) {}
  async open() {
    this.opened = true;
  }
  async close() {
    this.opened = false;
  }
  async sendReport(id: number, data: BufferSource) {
    const bytes = Array.from(new Uint8Array(data as ArrayBuffer));
    this.sent.push({ id, data: bytes });
    if (!this.answer) return;
    if (id === 0x16) this.emit(0x22, [0, 0, 0x16, this.writeErrors.shift() ?? 0]);
    if (id === 0x15) this.emit(0x20, [0, 0, this.nunchuk ? 0x0a : 0x08, 0, 0, 0xc0]);
    if (id === 0x17) this.emit(0x21, [0, 0, 0x50, 0x00, 0xfa, 0x00, 0x00, 0xa4, 0x20, 0x00, 0x00, ...new Array(10).fill(0)]);
  }
  addEventListener(_type: "inputreport", l: (e: HidInputReportEvent) => void) {
    this.listeners.push(l);
  }
  removeEventListener(_type: "inputreport", l: (e: HidInputReportEvent) => void) {
    this.listeners = this.listeners.filter((x) => x !== l);
  }
  emit(reportId: number, bytes: number[]) {
    const data = new DataView(Uint8Array.from(bytes).buffer);
    queueMicrotask(() => {
      for (const l of this.listeners) l({ device: this, reportId, data });
    });
  }
}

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
