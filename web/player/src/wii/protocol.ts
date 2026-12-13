// The Wii Remote's HID reports, as plain functions (WR0; scope-wii-remote.md §3). Nintendo never published the format;
// it is the one worked out by the WiiBrew community (https://wiibrew.org/wiki/Wiimote), and the byte layouts below
// follow that page. WebHID hands a report over as its ID plus the bytes after the ID, so every `data` here starts at
// the byte after the report ID. Every output report's first byte carries the rumble bit (bit 0): remote.ts sets it on
// every report while the remote rumbles (Colony Run, PG2A), as any report with it clear stops the motor.

/** Nintendo's USB/Bluetooth vendor ID, and the two remotes: the standard one and the Wii Remote Plus. */
export const NINTENDO_VENDOR_ID = 0x057e;
export const PRODUCT_REMOTE = 0x0306; // RVL-CNT-01
export const PRODUCT_REMOTE_PLUS = 0x0330; // RVL-CNT-01-TR

// Output reports (host to remote).
/** Rumble on or off (bit 0); any output report's bit 0 does the same. */
export const OUT_RUMBLE = 0x10;
export const OUT_LEDS = 0x11;
export const OUT_REPORT_MODE = 0x12;
export const OUT_IR_CLOCK = 0x13;
export const OUT_STATUS_REQUEST = 0x15;
export const OUT_WRITE_MEMORY = 0x16;
export const OUT_READ_MEMORY = 0x17;
export const OUT_IR_LOGIC = 0x1a;

// Input reports (remote to host).
export const IN_STATUS = 0x20;
export const IN_READ_DATA = 0x21;
export const IN_ACK = 0x22;
/** Core buttons, accelerometer, 10 bytes of basic IR and 6 bytes of extension: everything WR needs in one report. */
export const IN_BUTTONS_ACCEL_IR10_EXT6 = 0x37;

/** The remote's register space (as opposed to its EEPROM), used by every memory read and write here. */
const REGISTERS = 0x04;

export interface Buttons {
  readonly left: boolean;
  readonly right: boolean;
  readonly down: boolean;
  readonly up: boolean;
  readonly plus: boolean;
  readonly two: boolean;
  readonly one: boolean;
  readonly b: boolean;
  readonly a: boolean;
  readonly minus: boolean;
  readonly home: boolean;
}

export const BUTTON_NAMES: readonly (keyof Buttons)[] = ["up", "down", "left", "right", "a", "b", "minus", "home", "plus", "one", "two"];

/** The two core-button bytes every input report starts with. The D-pad names are for the remote held pointing at the
 *  screen. Bits 5-6 of both bytes belong to the accelerometer and are ignored. */
export function decodeButtons(data: Uint8Array): Buttons {
  const b0 = data[0] ?? 0;
  const b1 = data[1] ?? 0;
  return {
    left: (b0 & 0x01) !== 0,
    right: (b0 & 0x02) !== 0,
    down: (b0 & 0x04) !== 0,
    up: (b0 & 0x08) !== 0,
    plus: (b0 & 0x10) !== 0,
    two: (b1 & 0x01) !== 0,
    one: (b1 & 0x02) !== 0,
    b: (b1 & 0x04) !== 0,
    a: (b1 & 0x08) !== 0,
    minus: (b1 & 0x10) !== 0,
    home: (b1 & 0x80) !== 0,
  };
}

export interface Status {
  readonly buttons: Buttons;
  readonly batteryLow: boolean;
  readonly extension: boolean;
  readonly irOn: boolean;
  /** The battery byte as sent (WiiBrew gives no exact full value; about 200 with new batteries [UNVERIFIED]). */
  readonly battery: number;
}

/** Report 0x20: BB BB LF 00 00 VV. LF: bit 0 battery nearly empty, bit 1 an extension is plugged in, bit 3 IR on. */
export function decodeStatus(data: Uint8Array): Status {
  const flags = data[2] ?? 0;
  return {
    buttons: decodeButtons(data),
    batteryLow: (flags & 0x01) !== 0,
    extension: (flags & 0x02) !== 0,
    irOn: (flags & 0x08) !== 0,
    battery: data[5] ?? 0,
  };
}

export interface ReadData {
  /** Bytes read (1-16). */
  readonly size: number;
  /** 0 when the read worked; 7 for a write-only address, 8 for one that does not exist. */
  readonly error: number;
  /** The low 16 bits of the address the bytes came from. */
  readonly address: number;
  readonly bytes: Uint8Array;
}

/** Report 0x21: BB BB SE AA AA DD*16. S: size - 1 (high nibble), E: error (low nibble). */
export function decodeReadData(data: Uint8Array): ReadData {
  const se = data[2] ?? 0;
  const size = (se >> 4) + 1;
  return {
    size,
    error: se & 0x0f,
    address: ((data[3] ?? 0) << 8) | (data[4] ?? 0),
    bytes: data.slice(5, 5 + size),
  };
}

/** Report 0x22: BB BB RR EE, the output report acknowledged and its error (0 when it worked). */
export function decodeAck(data: Uint8Array): { readonly report: number; readonly error: number } {
  return { report: data[2] ?? 0, error: data[3] ?? 0 };
}

export interface Nunchuk {
  /** The stick's raw bytes: about 128 at rest, higher to the right and up. */
  readonly rawX: number;
  readonly rawY: number;
  /** The stick from -1 (left, down) to 1 (right, up), centred on 128. Calibration comes in WR1. */
  readonly x: number;
  readonly y: number;
  readonly c: boolean;
  readonly z: boolean;
  /** Its motion (PG2A's shake); left out where only the stick and buttons matter. */
  readonly accel?: Accel;
}

function stick(raw: number): number {
  return Math.max(-1, Math.min(1, (raw - 128) / 100));
}

/** The Nunchuk's 6 bytes, unencrypted (after the 0x55/0x00 set-up): SX SY AX AY AZ BT. In BT, bit 0 is Z and bit 1
 *  is C, and a pressed button reads 0. All 0xff means the extension has not answered yet: null. */
export function decodeNunchuk(bytes: Uint8Array): Nunchuk | null {
  if (bytes.length < 6 || bytes.every((b) => b === 0xff)) return null;
  const rawX = bytes[0] ?? 128;
  const rawY = bytes[1] ?? 128;
  const bt = bytes[5] ?? 0xff;
  const accel = { x: g(bytes[2], NUNCHUK_G), y: g(bytes[3], NUNCHUK_G), z: g(bytes[4], NUNCHUK_G) };
  return { rawX, rawY, x: stick(rawX), y: stick(rawY), z: (bt & 0x01) === 0, c: (bt & 0x02) === 0, accel };
}

/** Motion, in g (about: the remotes' own calibration is not read, as a shake needs only a rough size; PG2A). */
export interface Accel {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** One g in the top 8 bits of each axis, from WiiBrew's typical calibration: the remote's zero is about 0x80 and its
 *  1 g about 0x1a above; the Nunchuk's (10 bits, 512 and about 200) is about 50 in 8 bits. */
const REMOTE_G = 26;
const NUNCHUK_G = 50;

function g(raw: number | undefined, oneG: number): number {
  return ((raw ?? 0x80) - 0x80) / oneG;
}

/** The size of a motion, in g (1 at rest, from gravity). */
export function accelSize(a: Accel): number {
  return Math.hypot(a.x, a.y, a.z);
}

export interface IrSpot {
  /** In the camera's own picture: 0-1023 across, 0-767 down. The picture is the remote's view, so the spots move the
   *  opposite way to the remote. */
  readonly x: number;
  readonly y: number;
}

const NO_SPOT = 0x3ff;

/** Basic IR, 10 bytes: two pairs of spots in 5 bytes each (X1 Y1 HI X2 Y2, HI holding the top two bits of each:
 *  Y1 bits 7-6, X1 bits 5-4, Y2 bits 3-2, X2 bits 1-0). A spot the camera cannot see reads all ones. */
export function decodeIrBasic(bytes: Uint8Array): IrSpot[] {
  const spots: IrSpot[] = [];
  for (let pair = 0; pair + 5 <= bytes.length && pair < 10; pair += 5) {
    const hi = bytes[pair + 2] ?? 0xff;
    const x1 = (bytes[pair] ?? 0xff) | (((hi >> 4) & 0x03) << 8);
    const y1 = (bytes[pair + 1] ?? 0xff) | (((hi >> 6) & 0x03) << 8);
    const x2 = (bytes[pair + 3] ?? 0xff) | ((hi & 0x03) << 8);
    const y2 = (bytes[pair + 4] ?? 0xff) | (((hi >> 2) & 0x03) << 8);
    if (x1 !== NO_SPOT && y1 !== NO_SPOT) spots.push({ x: x1, y: y1 });
    if (x2 !== NO_SPOT && y2 !== NO_SPOT) spots.push({ x: x2, y: y2 });
  }
  return spots;
}

export interface Report37 {
  readonly buttons: Buttons;
  readonly accel: Accel;
  readonly spots: IrSpot[];
  /** The extension's 6 raw bytes (decoded by the caller, who knows which extension is plugged in). */
  readonly extension: Uint8Array;
}

/** Report 0x37: BB BB AA AA AA II*10 EE*6. AA: the accelerometer's top 8 bits, X Y Z. */
export function decodeReport37(data: Uint8Array): Report37 {
  const accel = { x: g(data[2], REMOTE_G), y: g(data[3], REMOTE_G), z: g(data[4], REMOTE_G) };
  return { buttons: decodeButtons(data), accel, spots: decodeIrBasic(data.slice(5, 15)), extension: data.slice(15, 21) };
}

/** The extension's ID, read from 0xa400fa (6 bytes) after the set-up. */
export function extensionName(id: Uint8Array): string {
  const hex = hexOf(id);
  const known: Record<string, string> = {
    "0000a4200000": "Nunchuk",
    "0000a4200101": "Classic Controller",
    "0100a4200101": "Classic Controller Pro",
    "0000a4200405": "Wii MotionPlus",
  };
  return known[hex] ?? (hex === "ffffffffffff" ? "none" : `unknown (${hex})`);
}

export function hexOf(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// ---- Output reports: the bytes after the report ID ----

/** Which of the four player lights to turn on (1-4), as bits 4-7. */
export function ledsReport(player: 1 | 2 | 3 | 4): Uint8Array {
  return Uint8Array.of(0x10 << (player - 1));
}

/** Data reporting mode. Continuous (0x04) sends the report even when nothing changed, so the state stays fresh. */
export function reportModeReport(mode: number, continuous = true): Uint8Array {
  return Uint8Array.of(continuous ? 0x04 : 0x00, mode);
}

/** Enable (0x04) one of the camera's two switches (report 0x13, the pixel clock, or 0x1a, the logic). */
export function enableReport(): Uint8Array {
  return Uint8Array.of(0x04);
}

export function statusRequestReport(): Uint8Array {
  return Uint8Array.of(0x00);
}

/** Write 1-16 bytes to a register: MM AA AA AA SS DD*16. */
export function writeReport(address: number, bytes: readonly number[]): Uint8Array {
  if (bytes.length < 1 || bytes.length > 16) throw new Error(`a register write is 1-16 bytes, not ${bytes.length}`);
  const out = new Uint8Array(21);
  out[0] = REGISTERS;
  out[1] = (address >> 16) & 0xff;
  out[2] = (address >> 8) & 0xff;
  out[3] = address & 0xff;
  out[4] = bytes.length;
  out.set(bytes, 5);
  return out;
}

/** Read bytes from a register: MM AA AA AA SS SS. */
export function readReport(address: number, size: number): Uint8Array {
  return Uint8Array.of(REGISTERS, (address >> 16) & 0xff, (address >> 8) & 0xff, address & 0xff, (size >> 8) & 0xff, size & 0xff);
}

/** The Nunchuk's set-up without encryption, then where its ID is read from. */
export const EXTENSION_INIT: readonly (readonly [number, readonly number[]])[] = [
  [0xa400f0, [0x55]],
  [0xa400fb, [0x00]],
];
export const EXTENSION_ID_ADDRESS = 0xa400fa;

/** The camera's two sensitivity blocks (written to 0xb00000 and 0xb0001a), from WiiBrew's table: the Wii's own five
 *  settings and one suggested by Marcan as the most sensitive. With the DolphinBar, level 1 worked best: two steady
 *  spots through wide sweeps, where level 3 needed odd angles (owner, WR0, 2026-12-11: "seems to work bes on 1"). */
export const IR_SENSITIVITY = {
  1: { block1: [0x02, 0x00, 0x00, 0x71, 0x01, 0x00, 0x64, 0x00, 0xfe], block2: [0xfd, 0x05] },
  2: { block1: [0x02, 0x00, 0x00, 0x71, 0x01, 0x00, 0x96, 0x00, 0xb4], block2: [0xb3, 0x04] },
  3: { block1: [0x02, 0x00, 0x00, 0x71, 0x01, 0x00, 0xaa, 0x00, 0x64], block2: [0x63, 0x03] },
  4: { block1: [0x02, 0x00, 0x00, 0x71, 0x01, 0x00, 0xc8, 0x00, 0x36], block2: [0x35, 0x03] },
  5: { block1: [0x07, 0x00, 0x00, 0x71, 0x01, 0x00, 0x72, 0x00, 0x20], block2: [0x1f, 0x03] },
  max: { block1: [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x90, 0x00, 0xc0], block2: [0x40, 0x00] },
} as const satisfies Record<string, { block1: readonly number[]; block2: readonly number[] }>;

export type IrSensitivity = keyof typeof IR_SENSITIVITY;

/** The sensitivity used unless another is asked for (WR0's finding above). */
export const DEFAULT_IR_SENSITIVITY: IrSensitivity = 1;

/** The camera's set-up after its two switches, in order: start, sensitivity block 1, block 2, mode (1 = basic, the
 *  10-byte format report 0x37 carries), start again. */
export function irInit(level: IrSensitivity = DEFAULT_IR_SENSITIVITY): readonly (readonly [number, readonly number[]])[] {
  const { block1, block2 } = IR_SENSITIVITY[level];
  return [
    [0xb00030, [0x08]],
    [0xb00000, block1],
    [0xb0001a, block2],
    [0xb00033, [0x01]],
    [0xb00030, [0x08]],
  ];
}
