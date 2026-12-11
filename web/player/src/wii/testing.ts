// A fake Wii Remote for the unit tests (WR0, WR1): answers as WiiBrew describes. Test code only; nothing in the app
// imports it.
import type { HidDevice, HidInputReportEvent } from "./webhid";

/** A fake remote that answers as WiiBrew describes: an acknowledgement for every register write, a status report on
 *  request (with or without a Nunchuk), and the extension's ID when it is read. */
export class FakeRemote implements HidDevice {
  opened = false;
  readonly vendorId = 0x057e;
  readonly productId = 0x0306;
  readonly productName = "Nintendo RVL-CNT-01";
  readonly sent: { id: number; data: number[] }[] = [];
  /** Errors to answer the next register writes with, in order (then 0). */
  writeErrors: number[] = [];
  private listeners: ((e: HidInputReportEvent) => void)[] = [];
  /** False: an empty slot of the DolphinBar, which refuses every message (WR0). */
  present = true;
  /** False: the camera reads as off in status reports (a remote that has started afresh). */
  irOn = true;
  /** The two core-button bytes of the last data report sent, which every answer carries too, as the real one's do. */
  private core: [number, number] = [0, 0];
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
    if (!this.present) throw new DOMException("Failed to write the report.", "NotAllowedError");
    const bytes = Array.from(new Uint8Array(data as ArrayBuffer));
    this.sent.push({ id, data: bytes });
    if (!this.answer) return;
    const [b0, b1] = this.core;
    if (id === 0x16) this.emit(0x22, [b0, b1, 0x16, this.writeErrors.shift() ?? 0]);
    if (id === 0x15) this.emit(0x20, [b0, b1, (this.nunchuk ? 0x02 : 0) | (this.irOn ? 0x08 : 0), 0, 0, 0xc0]);
    if (id === 0x17) this.emit(0x21, [b0, b1, 0x50, 0x00, 0xfa, 0x00, 0x00, 0xa4, 0x20, 0x00, 0x00, ...new Array(10).fill(0)]);
  }
  addEventListener(_type: "inputreport", l: (e: HidInputReportEvent) => void) {
    this.listeners.push(l);
  }
  removeEventListener(_type: "inputreport", l: (e: HidInputReportEvent) => void) {
    this.listeners = this.listeners.filter((x) => x !== l);
  }
  emit(reportId: number, bytes: number[]) {
    if (reportId >= 0x30) this.core = [bytes[0] ?? 0, bytes[1] ?? 0];
    const data = new DataView(Uint8Array.from(bytes).buffer);
    queueMicrotask(() => {
      for (const l of this.listeners) l({ device: this, reportId, data });
    });
  }
}

