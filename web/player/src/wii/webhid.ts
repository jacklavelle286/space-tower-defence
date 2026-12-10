// The part of WebHID the Wii Remote code uses (WR0). TypeScript's DOM types do not include WebHID (it is Chrome and
// Edge only), so these are written out here rather than added to the global Navigator: the code asks for
// `navigator.hid` through `webHid()` and gets null in a browser without it.

export interface HidInputReportEvent {
  readonly device: HidDevice;
  readonly reportId: number;
  readonly data: DataView;
}

export interface HidDevice {
  readonly opened: boolean;
  readonly vendorId: number;
  readonly productId: number;
  readonly productName: string;
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(reportId: number, data: BufferSource): Promise<void>;
  addEventListener(type: "inputreport", listener: (event: HidInputReportEvent) => void): void;
  removeEventListener(type: "inputreport", listener: (event: HidInputReportEvent) => void): void;
}

export interface HidConnectionEvent {
  readonly device: HidDevice;
}

export interface Hid {
  getDevices(): Promise<HidDevice[]>;
  requestDevice(options: { filters: { vendorId?: number; productId?: number }[] }): Promise<HidDevice[]>;
  addEventListener(type: "connect" | "disconnect", listener: (event: HidConnectionEvent) => void): void;
  removeEventListener(type: "connect" | "disconnect", listener: (event: HidConnectionEvent) => void): void;
}

export function webHid(): Hid | null {
  const nav = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { hid?: Hid });
  return nav?.hid ?? null;
}

export function bytesOf(view: DataView): Uint8Array {
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();
}
