// One connected Wii Remote over WebHID (WR0): opens it, sets up the camera and the Nunchuk, asks for report 0x37 and
// keeps the latest state. The steps follow WiiBrew (https://wiibrew.org/wiki/Wiimote): a register write is answered
// by an acknowledgement (0x22) before the next is sent; a status report (0x20) that arrives on its own (an extension
// plugged in or pulled out) stops the data reports until the reporting mode is sent again. WR1 builds the game's
// controls on this (service.ts), and it sets itself up again when a sleeping remote comes back.
import {
  type Buttons,
  decodeAck,
  decodeButtons,
  decodeNunchuk,
  decodeReadData,
  decodeReport37,
  decodeStatus,
  enableReport,
  EXTENSION_ID_ADDRESS,
  EXTENSION_INIT,
  extensionName,
  hexOf,
  IN_ACK,
  IN_BUTTONS_ACCEL_IR10_EXT6,
  IN_READ_DATA,
  IN_STATUS,
  DEFAULT_IR_SENSITIVITY,
  irInit,
  type IrSensitivity,
  type IrSpot,
  type Accel,
  ledsReport,
  type Nunchuk,
  OUT_IR_CLOCK,
  OUT_IR_LOGIC,
  OUT_LEDS,
  OUT_READ_MEMORY,
  OUT_RUMBLE,
  OUT_REPORT_MODE,
  OUT_STATUS_REQUEST,
  OUT_WRITE_MEMORY,
  readReport,
  reportModeReport,
  statusRequestReport,
  writeReport,
} from "./protocol";
import { bytesOf, type HidDevice, type HidInputReportEvent } from "./webhid";

export interface RemoteState {
  readonly buttons: Buttons;
  /** "none", "Nunchuk", another extension's name, or "checking". */
  readonly extension: string;
  readonly nunchuk: Nunchuk | null;
  readonly spots: readonly IrSpot[];
  /** The remote's own motion, in g (PG2A's shake), or null before the first data report. */
  readonly accel: Accel | null;
  readonly battery: number | null;
  readonly batteryLow: boolean;
  readonly irOn: boolean;
  /** Data reports (0x37) in the last second. */
  readonly reportsPerSecond: number;
  /** When the last data report arrived (the `now` clock), or null before the first. */
  readonly lastDataAt: number | null;
}

export interface RawReport {
  /** Milliseconds since the remote was started. */
  readonly t: number;
  readonly id: number;
  readonly hex: string;
}

interface Waiter {
  readonly match: (id: number, data: Uint8Array) => boolean;
  readonly resolve: (data: Uint8Array) => void;
  readonly reject: (error: Error) => void;
  readonly timer: ReturnType<typeof setTimeout>;
}

export interface RemoteOptions {
  readonly onState: (state: RemoteState) => void;
  readonly onLog?: (line: string) => void;
  readonly now?: () => number;
  /** How long to wait for an acknowledgement or a read (default 1 s). */
  readonly timeoutMs?: number;
  /** How many raw reports to keep for a recording (default 300). */
  readonly keep?: number;
  /** Waits between set-up steps and before a retry (default: a real timer; tests pass one that returns at once). */
  readonly pause?: (ms: number) => Promise<void>;
  /** Which of the remote's four lights to turn on: its player's number (default 1; Colony Run's second player, PG0). */
  readonly player?: 1 | 2 | 3 | 4;
}

/** A refused register write is tried this many times in all. The remote refuses a write now and then, for example
 *  error 7 while the camera is still starting (seen on the owner's remote, WR0, 2026-12-11), and Linux's own
 *  `hid-wiimote` driver writes to the same remote, which can collide with ours. */
const WRITE_TRIES = 3;
/** Time for the camera to start after each of its two switches, and between retries. */
const SETTLE_MS = 50;
/** The shortest time between two set-ups after the first. */
const SET_UP_AGAIN_MS = 5000;

const NO_BUTTONS = decodeButtons(new Uint8Array(2));

export class WiiRemote {
  private state: RemoteState = {
    buttons: NO_BUTTONS,
    extension: "checking",
    nunchuk: null,
    spots: [],
    accel: null,
    battery: null,
    batteryLow: false,
    irOn: false,
    reportsPerSecond: 0,
    lastDataAt: null,
  };
  private waiters: Waiter[] = [];
  private recent: number[] = [];
  private raw: RawReport[] = [];
  private started = 0;
  private ready = false;
  private lastSetUp = Number.NEGATIVE_INFINITY;
  private settingUpExtension = false;
  /** Rumbling until this time (the `now` clock), and the timer that stops it. */
  private rumbleUntil = 0;
  private rumbleTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly now: () => number;
  private readonly pause: (ms: number) => Promise<void>;
  private readonly listener = (event: HidInputReportEvent) => this.onInput(event.reportId, bytesOf(event.data));

  constructor(
    readonly device: HidDevice,
    private readonly options: RemoteOptions,
  ) {
    this.now = options.now ?? (() => performance.now());
    this.pause = options.pause ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  get current(): RemoteState {
    return this.state;
  }

  /** The last few hundred reports as they arrived, for the WR0 record (button presses and light positions only). */
  recording(): readonly RawReport[] {
    return this.raw;
  }

  async start(): Promise<void> {
    this.started = this.now();
    if (!this.device.opened) await this.device.open();
    this.device.addEventListener("inputreport", this.listener);
    await this.setUp();
  }

  /** Asks for a status report, to wake the set-up when a sleeping remote comes back (WR1). Errors are ignored: a
   *  remote out of reach cannot answer. */
  async poke(): Promise<void> {
    if (!this.ready) return;
    await this.send(OUT_STATUS_REQUEST, statusRequestReport()).catch(() => undefined);
  }

  /** The lights, the camera, the extension, then report 0x37. The first message fails at once on an empty slot of the
   *  DolphinBar (WR0: "Failed to write the report"), which tells the caller there is no remote there. */
  private async setUp(): Promise<void> {
    this.ready = false;
    this.lastSetUp = this.now();
    await this.send(OUT_LEDS, ledsReport(this.options.player ?? 1));
    await this.setUpCamera();
    const status = this.waitFor((id) => id === IN_STATUS);
    await this.send(OUT_STATUS_REQUEST, statusRequestReport());
    await this.step("status", async () => {
      const data = await status;
      if (decodeStatus(data).extension) await this.setUpExtension();
      else this.update({ extension: "none" });
    });
    await this.send(OUT_REPORT_MODE, reportModeReport(IN_BUTTONS_ACCEL_IR10_EXT6));
    this.ready = true;
    this.log("started: report 0x37 asked for");
  }

  /** The remote came back after sleeping, or lost its settings: the whole set-up again, at most once in
   *  SET_UP_AGAIN_MS, so a camera that will not start does not set up over and over. */
  private maySetUpAgain(): boolean {
    return this.ready && this.now() - this.lastSetUp >= SET_UP_AGAIN_MS;
  }

  private async setUpAgain(why: string): Promise<void> {
    if (!this.maySetUpAgain()) return;
    this.log(`setting up again: ${why}`);
    try {
      await this.setUp();
    } catch (error) {
      this.ready = true;
      this.log(`setting up again failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** The camera's set-up (WiiBrew, "IR Camera": its two switches, then five register writes). Safe to run again;
   *  the test page has a button for it. */
  async setUpCamera(level: IrSensitivity = DEFAULT_IR_SENSITIVITY): Promise<void> {
    await this.step(`camera (sensitivity ${level})`, async () => {
      await this.send(OUT_IR_CLOCK, enableReport());
      await this.pause(SETTLE_MS);
      await this.send(OUT_IR_LOGIC, enableReport());
      await this.pause(SETTLE_MS);
      for (const [address, bytes] of irInit(level)) {
        await this.write(address, bytes);
        await this.pause(SETTLE_MS);
      }
    });
    if (this.ready) await this.send(OUT_STATUS_REQUEST, statusRequestReport());
  }

  /** Buzzes for `ms` (Colony Run, PG2A); a longer buzz already going is left alone. Errors are ignored: a buzz that
   *  does not arrive matters to nobody. */
  rumble(ms: number): void {
    if (!this.ready) return;
    const at = this.now();
    if (at + ms <= this.rumbleUntil) return;
    const already = this.rumbleUntil > at;
    this.rumbleUntil = at + ms;
    if (!already) void this.send(OUT_RUMBLE, Uint8Array.of(0x01)).catch(() => undefined);
    if (this.rumbleTimer !== null) clearTimeout(this.rumbleTimer);
    this.rumbleTimer = setTimeout(() => this.stopRumble(), ms);
  }

  private stopRumble(): void {
    if (this.rumbleTimer !== null) clearTimeout(this.rumbleTimer);
    this.rumbleTimer = null;
    if (this.rumbleUntil === 0) return;
    this.rumbleUntil = 0;
    if (this.device.opened) void this.send(OUT_RUMBLE, Uint8Array.of(0x00)).catch(() => undefined);
  }

  async stop(): Promise<void> {
    this.stopRumble();
    this.device.removeEventListener("inputreport", this.listener);
    for (const w of this.waiters) {
      clearTimeout(w.timer);
      w.reject(new Error("stopped"));
    }
    this.waiters = [];
    if (this.device.opened) await this.device.close();
  }

  /** One part of the set-up; a failure is logged and the rest goes on, so the buttons work even if the camera fails. */
  private async step(name: string, run: () => Promise<void>): Promise<void> {
    try {
      await run();
      this.log(`${name}: done`);
    } catch (error) {
      this.log(`${name}: failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async setUpExtension(): Promise<void> {
    this.settingUpExtension = true;
    this.update({ extension: "checking" });
    try {
      for (const [address, bytes] of EXTENSION_INIT) await this.write(address, bytes);
      const reply = this.waitFor((id, data) => id === IN_READ_DATA && decodeReadData(data).address === (EXTENSION_ID_ADDRESS & 0xffff));
      await this.send(OUT_READ_MEMORY, readReport(EXTENSION_ID_ADDRESS, 6));
      const read = decodeReadData(await reply);
      if (read.error !== 0) throw new Error(`reading the extension's ID gave error ${read.error}`);
      this.update({ extension: extensionName(read.bytes) });
      this.log(`extension: ${this.state.extension}`);
    } finally {
      this.settingUpExtension = false;
    }
  }

  private async write(address: number, bytes: readonly number[]): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      const ack = this.waitFor((id, data) => id === IN_ACK && decodeAck(data).report === OUT_WRITE_MEMORY);
      await this.send(OUT_WRITE_MEMORY, writeReport(address, bytes));
      const { error } = decodeAck(await ack);
      if (error === 0) return;
      const where = `writing 0x${address.toString(16)} gave error ${error}`;
      if (attempt >= WRITE_TRIES) throw new Error(`${where} (${attempt} tries)`);
      this.log(`${where}; trying again`);
      await this.pause(SETTLE_MS);
    }
  }

  /** Every output report carries the rumble bit, so one sent while the remote buzzes keeps it buzzing. */
  private send(reportId: number, data: Uint8Array): Promise<void> {
    let bytes = data;
    if (reportId !== OUT_RUMBLE && this.rumbleUntil > 0 && data.length > 0) {
      bytes = Uint8Array.from(data);
      bytes[0] = (bytes[0] ?? 0) | 0x01;
    }
    return this.device.sendReport(reportId, bytes as Uint8Array<ArrayBuffer>);
  }

  private waitFor(match: Waiter["match"]): Promise<Uint8Array> {
    const ms = this.options.timeoutMs ?? 1000;
    return new Promise((resolve, reject) => {
      const waiter: Waiter = {
        match,
        resolve,
        reject,
        timer: setTimeout(() => {
          this.waiters = this.waiters.filter((w) => w !== waiter);
          reject(new Error(`no answer from the remote in ${ms} ms`));
        }, ms),
      };
      this.waiters.push(waiter);
    });
  }

  private onInput(id: number, data: Uint8Array): void {
    const at = this.now();
    this.raw.push({ t: Math.round(at - this.started), id, hex: hexOf(data) });
    if (this.raw.length > (this.options.keep ?? 300)) this.raw.shift();
    const waiter = this.waiters.find((w) => w.match(id, data));
    if (waiter !== undefined) {
      clearTimeout(waiter.timer);
      this.waiters = this.waiters.filter((w) => w !== waiter);
      waiter.resolve(data);
    }
    if (id === IN_BUTTONS_ACCEL_IR10_EXT6) {
      const report = decodeReport37(data);
      this.recent.push(at);
      while (this.recent.length > 0 && (this.recent[0] ?? at) <= at - 1000) this.recent.shift();
      this.update({
        buttons: report.buttons,
        spots: report.spots,
        accel: report.accel,
        nunchuk: this.state.extension === "Nunchuk" ? decodeNunchuk(report.extension) : null,
        reportsPerSecond: this.recent.length,
        lastDataAt: at,
      });
    } else if (id === IN_STATUS) {
      const status = decodeStatus(data);
      this.update({ buttons: status.buttons, battery: status.battery, batteryLow: status.batteryLow, irOn: status.irOn });
      // The camera off means the remote has started afresh (it woke up, or joined the bar again): all of it again.
      if (this.ready && !status.irOn && this.maySetUpAgain()) void this.setUpAgain("the camera is off");
      else if (this.ready) void this.afterStatus(status.extension);
    } else if (id === IN_ACK || id === IN_READ_DATA) {
      this.update({ buttons: decodeButtons(data) });
    } else if (id >= 0x30 && id <= 0x3f) {
      // Another data report: the remote is back in its first mode (buttons only), so it was reset.
      this.update({ buttons: decodeButtons(data), lastDataAt: at });
      if (this.ready) void this.setUpAgain(`report 0x${id.toString(16)}`);
    }
  }

  /** A status report after start: an extension came or went. Set it up (or forget it), then ask for 0x37 again. */
  private async afterStatus(extension: boolean): Promise<void> {
    const had = this.state.extension !== "none";
    if (extension && !had && !this.settingUpExtension) await this.step("extension", () => this.setUpExtension());
    if (!extension && had) {
      this.update({ extension: "none", nunchuk: null });
      this.log("extension: unplugged");
    }
    await this.send(OUT_REPORT_MODE, reportModeReport(IN_BUTTONS_ACCEL_IR10_EXT6));
  }

  private update(change: Partial<RemoteState>): void {
    this.state = { ...this.state, ...change };
    this.options.onState(this.state);
  }

  private log(line: string): void {
    this.options.onLog?.(line);
  }
}
