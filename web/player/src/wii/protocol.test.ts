import { describe, expect, it } from "vitest";
import {
  decodeAck,
  decodeButtons,
  decodeIrBasic,
  decodeNunchuk,
  decodeReadData,
  decodeReport37,
  decodeStatus,
  accelSize,
  extensionName,
  ledsReport,
  readReport,
  reportModeReport,
  writeReport,
} from "./protocol";

const bytes = (...b: number[]) => Uint8Array.from(b);

describe("the Wii Remote's reports (WiiBrew layouts)", () => {
  it("reads each core button from its bit", () => {
    expect(decodeButtons(bytes(0, 0))).toEqual({
      left: false, right: false, down: false, up: false, plus: false, two: false, one: false, b: false, a: false, minus: false, home: false,
    });
    const pressed = (b0: number, b1: number) => Object.entries(decodeButtons(bytes(b0, b1))).filter(([, v]) => v).map(([k]) => k);
    expect(pressed(0x01, 0)).toEqual(["left"]);
    expect(pressed(0x02, 0)).toEqual(["right"]);
    expect(pressed(0x04, 0)).toEqual(["down"]);
    expect(pressed(0x08, 0)).toEqual(["up"]);
    expect(pressed(0x10, 0)).toEqual(["plus"]);
    expect(pressed(0, 0x01)).toEqual(["two"]);
    expect(pressed(0, 0x02)).toEqual(["one"]);
    expect(pressed(0, 0x04)).toEqual(["b"]);
    expect(pressed(0, 0x08)).toEqual(["a"]);
    expect(pressed(0, 0x10)).toEqual(["minus"]);
    expect(pressed(0, 0x80)).toEqual(["home"]);
    // Bits 5-6 belong to the accelerometer, not to a button.
    expect(pressed(0x60, 0x60)).toEqual([]);
  });

  it("reads the status report's flags and battery", () => {
    const s = decodeStatus(bytes(0x00, 0x08, 0x02 | 0x08 | 0x10, 0, 0, 0xc0));
    expect(s.buttons.a).toBe(true);
    expect(s.extension).toBe(true);
    expect(s.irOn).toBe(true);
    expect(s.batteryLow).toBe(false);
    expect(s.battery).toBe(0xc0);
    expect(decodeStatus(bytes(0, 0, 0x01, 0, 0, 0x10)).batteryLow).toBe(true);
  });

  it("reads a memory read's size, error, address and bytes", () => {
    const r = decodeReadData(bytes(0, 0, 0x50, 0x00, 0xfa, 0x00, 0x00, 0xa4, 0x20, 0x00, 0x00, 0xff, 0xff));
    expect(r).toEqual({ size: 6, error: 0, address: 0x00fa, bytes: bytes(0x00, 0x00, 0xa4, 0x20, 0x00, 0x00) });
    expect(extensionName(r.bytes)).toBe("Nunchuk");
    expect(decodeReadData(bytes(0, 0, 0x08, 0, 0)).error).toBe(8);
  });

  it("reads an acknowledgement", () => {
    expect(decodeAck(bytes(0, 0, 0x16, 0x00))).toEqual({ report: 0x16, error: 0 });
    expect(decodeAck(bytes(0, 0, 0x16, 0x03))).toEqual({ report: 0x16, error: 3 });
  });

  it("names extensions by their ID, and says when there is none", () => {
    expect(extensionName(bytes(0, 0, 0xa4, 0x20, 0x01, 0x01))).toBe("Classic Controller");
    expect(extensionName(bytes(0xff, 0xff, 0xff, 0xff, 0xff, 0xff))).toBe("none");
    expect(extensionName(bytes(1, 2, 3, 4, 5, 6))).toBe("unknown (010203040506)");
  });

  it("reads the Nunchuk's stick and its C and Z, which read 0 when pressed", () => {
    const rest = decodeNunchuk(bytes(128, 128, 0, 0, 0, 0x03));
    expect(rest).toMatchObject({ rawX: 128, rawY: 128, x: 0, y: 0, c: false, z: false });
    const pushed = decodeNunchuk(bytes(228, 28, 0, 0, 0, 0x00));
    expect(pushed).toMatchObject({ x: 1, y: -1, c: true, z: true });
    expect(decodeNunchuk(bytes(255, 0, 0, 0, 0, 0x02))).toMatchObject({ x: 1, y: -1, c: false, z: true });
    expect(decodeNunchuk(bytes(0xff, 0xff, 0xff, 0xff, 0xff, 0xff))).toBeNull();
  });

  it("reads the remote's and the Nunchuk's motion in g, roughly: 1 at rest, more in a shake (PG2A)", () => {
    const still = new Uint8Array(21);
    still.set([0, 0, 0x80, 0x80, 0x80 + 26]);
    const remote = decodeReport37(still).accel;
    expect(remote).toEqual({ x: 0, y: 0, z: 1 });
    expect(accelSize(remote)).toBe(1);
    const shaken = new Uint8Array(21);
    shaken.set([0, 0, 0x80 + 80, 0x80, 0x80 + 26]);
    expect(accelSize(decodeReport37(shaken).accel)).toBeGreaterThan(3);
    const nunchuk = decodeNunchuk(bytes(128, 128, 0x80, 0x80 + 50, 0x80, 0x03));
    expect(nunchuk?.accel).toEqual({ x: 0, y: 1, z: 0 });
  });

  it("reads basic IR: the top two bits of each value from the shared byte, and skips spots it cannot see", () => {
    // Spot 1 at (0x123, 0x2bc): X1 low 0x23, Y1 low 0xbc, X1 hi 01, Y1 hi 10. Spot 2 at (1000, 700): 0x3e8, 0x2bc.
    const hi = (0b10 << 6) | (0b01 << 4) | (0b10 << 2) | 0b11;
    const pair1 = [0x23, 0xbc, hi, 0xe8, 0xbc];
    const none = [0xff, 0xff, 0xff, 0xff, 0xff];
    expect(decodeIrBasic(bytes(...pair1, ...none))).toEqual([
      { x: 0x123, y: 0x2bc },
      { x: 1000, y: 700 },
    ]);
    expect(decodeIrBasic(bytes(...none, ...none))).toEqual([]);
  });

  it("splits report 0x37 into buttons, IR and the extension's bytes", () => {
    const none = [0xff, 0xff, 0xff, 0xff, 0xff];
    const data = bytes(0x00, 0x08, 0x80, 0x80, 0x80, 0x10, 0x20, 0x0f, 0xff, 0xff, ...none, 128, 130, 1, 2, 3, 0x01);
    const r = decodeReport37(data);
    expect(r.buttons.a).toBe(true);
    expect(r.spots).toEqual([{ x: 0x10, y: 0x20 }]);
    expect(Array.from(r.extension)).toEqual([128, 130, 1, 2, 3, 0x01]);
  });

  it("builds the output reports: lights, reporting mode, register write and read", () => {
    expect(Array.from(ledsReport(1))).toEqual([0x10]);
    expect(Array.from(ledsReport(4))).toEqual([0x80]);
    expect(Array.from(reportModeReport(0x37))).toEqual([0x04, 0x37]);
    expect(Array.from(reportModeReport(0x30, false))).toEqual([0x00, 0x30]);
    const w = writeReport(0xb00000, [0x02, 0x00, 0x00, 0x71]);
    expect(w.length).toBe(21);
    expect(Array.from(w.slice(0, 9))).toEqual([0x04, 0xb0, 0x00, 0x00, 4, 0x02, 0x00, 0x00, 0x71]);
    expect(Array.from(w.slice(9))).toEqual(new Array(12).fill(0));
    expect(() => writeReport(0xb00000, [])).toThrow();
    expect(Array.from(readReport(0xa400fa, 6))).toEqual([0x04, 0xa4, 0x00, 0xfa, 0x00, 0x06]);
  });

  it("never sets the rumble bit (bit 0 of an output report's first byte)", () => {
    for (const r of [ledsReport(1), reportModeReport(0x37), writeReport(0xa400f0, [0x55]), readReport(0xa400fa, 6)]) {
      expect((r[0] ?? 0) & 0x01).toBe(0);
    }
  });

  // Reports recorded from the owner's remote on 2026-12-11 (WR0, docs/validation/wr0-wii-hardware.md): the bytes after
  // the report ID, as the test page copied them. Button presses, motion and light positions only.
  const hex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (b) => parseInt(b, 16));

  it("reads a real report: two DolphinBar spots, no button, the Nunchuk at rest", () => {
    const r = decodeReport37(hex("60207f7a9a9e7757019bffffffffff827b787a4d77"));
    expect(Object.values(r.buttons).some(Boolean)).toBe(false);
    expect(r.spots).toEqual([
      { x: 414, y: 375 },
      { x: 769, y: 411 },
    ]);
    expect(decodeNunchuk(r.extension)).toMatchObject({ rawX: 0x82, rawY: 0x7b, c: false, z: false });
  });

  it("reads a real report with one spot out of view, and one with none", () => {
    expect(decodeReport37(hex("4040787196fffff22106ffffffffff827b8971ac3f")).spots).toHaveLength(1);
    expect(decodeReport37(hex("4020867698ffffffffffffffffffff827b9786b14f")).spots).toEqual([]);
  });

  it("reads a real status report: light 1, camera on, a Nunchuk, battery 111", () => {
    const s = decodeStatus(hex("00001a00006f"));
    expect(s).toMatchObject({ extension: true, irOn: true, batteryLow: false, battery: 111 });
  });
});
