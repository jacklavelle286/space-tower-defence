// Wii Remote mode (WR1; ADR-0064, WD3): the switch, remembered on this computer only (localStorage, as the sound
// settings are), and the one remote it reads. With the switch on, a remote Chrome has been allowed to open before is
// opened by itself, now and whenever it comes back; its commands go to the page (drive.ts). Through the DolphinBar in
// mode 4 (WR0) Chrome sees four slots, one per remote: the first that answers is used (WD5: one remote at a time).
// The bar stays plugged in when the remote sleeps or is not synced, so Chrome's connect events do not say when a
// remote arrives: while the switch is on, a check every second tries the allowed devices again when no remote
// answers (every TRY_AGAIN_MS), and asks a sleeping remote for its status, which sets it up again when it wakes.
import { RemoteControls, type RemoteCommand } from "./controls";
import { NINTENDO_VENDOR_ID } from "./protocol";
import { type RemoteOptions, type RemoteState, WiiRemote } from "./remote";
import type { Hid, HidDevice } from "./webhid";

const KEY = "scd-wii";

/** No data report for this long: the remote is asleep or out of reach. */
export const ASLEEP_AFTER_MS = 2000;
/** While no remote answers, the allowed devices are tried again this often. */
export const TRY_AGAIN_MS = 3000;

export type RemoteStatus =
  /** The browser has no WebHID (not Chrome or Edge). */
  | { readonly kind: "unsupported" }
  | { readonly kind: "off" }
  /** On, and no remote has been allowed yet, or none is connected. */
  | { readonly kind: "waiting" }
  | { readonly kind: "connecting" }
  | { readonly kind: "connected"; readonly batteryLow: boolean; readonly nunchuk: boolean }
  | { readonly kind: "asleep" };

export interface RemoteLike {
  readonly device: HidDevice;
  readonly current: RemoteState;
  start(): Promise<void>;
  stop(): Promise<void>;
  poke(): Promise<void>;
}

export interface ServiceOptions {
  readonly hid: Hid | null;
  readonly storage?: Pick<Storage, "getItem" | "setItem"> | null;
  readonly makeRemote?: (device: HidDevice, options: RemoteOptions) => RemoteLike;
  /** What a command does (default: nothing; main.tsx gives it the page driver). */
  readonly onCommand?: (command: RemoteCommand) => void;
  readonly now?: () => number;
  readonly every?: (run: () => void, ms: number) => () => void;
}

export class RemoteService {
  #enabled: boolean;
  #status: RemoteStatus;
  #remote: RemoteLike | null = null;
  #starting = false;
  #stopWatch: (() => void) | null = null;
  #lastTry = Number.NEGATIVE_INFINITY;
  readonly #listeners = new Set<() => void>();
  readonly #controls: RemoteControls;
  readonly #hid: Hid | null;
  readonly #options: ServiceOptions;
  readonly #now: () => number;

  constructor(options: ServiceOptions) {
    this.#options = options;
    this.#hid = options.hid;
    this.#now = options.now ?? (() => performance.now());
    this.#enabled = loadEnabled(options.storage);
    this.#status = this.#hid === null ? { kind: "unsupported" } : this.#enabled ? { kind: "waiting" } : { kind: "off" };
    this.#controls = new RemoteControls((command) => this.#options.onCommand?.(command));
    if (this.#hid !== null) {
      this.#hid.addEventListener("connect", ({ device }) => {
        if (this.#enabled && this.#remote === null && isNintendo(device)) void this.#open([device]);
      });
      this.#hid.addEventListener("disconnect", ({ device }) => {
        if (device === this.#remote?.device) void this.#drop();
      });
    }
  }

  get enabled(): boolean {
    return this.#enabled;
  }

  get status(): RemoteStatus {
    return this.#status;
  }

  /** For useSyncExternalStore. */
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Opens a remote allowed before, if the switch is on. Call once when the page starts. */
  async resume(): Promise<void> {
    if (!this.#enabled || this.#hid === null) return;
    this.#watch();
    this.#lastTry = this.#now();
    await this.#open((await this.#hid.getDevices()).filter(isNintendo));
  }

  async setEnabled(on: boolean): Promise<void> {
    this.#enabled = on;
    try {
      this.#options.storage?.setItem(KEY, JSON.stringify({ enabled: on }));
    } catch {
      // private window or storage off: the setting lasts for this page
    }
    if (on) {
      this.#set(this.#hid === null ? { kind: "unsupported" } : { kind: "waiting" });
      await this.resume();
    } else {
      await this.#drop(true);
      this.#set(this.#hid === null ? { kind: "unsupported" } : { kind: "off" });
    }
  }

  /** Chrome's device chooser (it needs a press on a button: call from a click). */
  async connect(): Promise<void> {
    if (this.#hid === null) return;
    const chosen = await this.#hid.requestDevice({ filters: [{ vendorId: NINTENDO_VENDOR_ID }] });
    if (chosen.length === 0) return;
    await this.#drop();
    // The chooser may give one slot of the bar; the others were allowed with it, so try them all.
    const allowed = (await this.#hid.getDevices()).filter(isNintendo);
    await this.#open([...chosen, ...allowed.filter((d) => !chosen.includes(d))]);
  }

  /** Tries each device until one answers: an empty slot of the bar refuses the first message. */
  async #open(devices: readonly HidDevice[], quietly = false): Promise<void> {
    if (this.#starting || this.#remote !== null) return;
    this.#starting = true;
    if (!quietly) this.#set({ kind: "connecting" });
    try {
      for (const device of devices) {
        if (!this.#enabled) return;
        const remote = this.#make(device);
        try {
          await remote.start();
          // No status report came back: nothing is there (a slot the bar has no remote in).
          if (remote.current.battery === null) throw new Error("no answer");
        } catch {
          await remote.stop().catch(() => undefined);
          continue;
        }
        if (!this.#enabled) {
          await remote.stop().catch(() => undefined);
          return;
        }
        this.#remote = remote;
        this.#controls.reset(true);
        this.#update(remote.current);
        return;
      }
    } finally {
      this.#starting = false;
      if (this.#remote === null && this.#enabled) this.#set({ kind: "waiting" });
    }
  }

  #make(device: HidDevice): RemoteLike {
    const make = this.#options.makeRemote ?? ((d, o) => new WiiRemote(d, o));
    return make(device, {
      onState: (state) => {
        if (this.#remote?.device !== device) return;
        this.#controls.feed(state, this.#now());
        this.#update(state);
      },
    });
  }

  /** Once a second while the switch is on: is the remote asleep (then ask it for its status), or, with no remote,
   *  is one there now? */
  #watch(): void {
    if (this.#stopWatch !== null) return;
    const every = this.#options.every ?? ((run, ms) => {
      const id = setInterval(run, ms);
      return () => clearInterval(id);
    });
    this.#stopWatch = every(() => void this.#tick(), 1000);
  }

  async #tick(): Promise<void> {
    const remote = this.#remote;
    if (remote !== null) {
      this.#update(remote.current);
      if (this.#status.kind === "asleep") await remote.poke();
      return;
    }
    if (this.#starting || this.#hid === null || this.#now() - this.#lastTry < TRY_AGAIN_MS) return;
    this.#lastTry = this.#now();
    const devices = (await this.#hid.getDevices()).filter(isNintendo);
    if (devices.length > 0) await this.#open(devices, true);
  }

  #update(state: RemoteState): void {
    if (state.lastDataAt === null) {
      this.#set({ kind: "connecting" });
      return;
    }
    const asleep = this.#now() - state.lastDataAt > ASLEEP_AFTER_MS;
    if (asleep) {
      // What is held is kept: a page too busy to read the reports for a moment (a game loading) looks the same as
      // sleep, and forgetting a held direction would move the highlight twice when the reports catch up. A remote that
      // wakes with nothing held just sends no press.
      this.#set({ kind: "asleep" });
      return;
    }
    const next: RemoteStatus = { kind: "connected", batteryLow: state.batteryLow, nunchuk: state.extension === "Nunchuk" };
    const s = this.#status;
    if (s.kind !== "connected" || s.batteryLow !== next.batteryLow || s.nunchuk !== next.nunchuk) this.#set(next);
  }

  async #drop(stopWatching = false): Promise<void> {
    if (stopWatching) {
      this.#stopWatch?.();
      this.#stopWatch = null;
    }
    const remote = this.#remote;
    this.#remote = null;
    this.#controls.reset();
    if (remote !== null) await remote.stop().catch(() => undefined);
    if (this.#enabled) this.#set({ kind: "waiting" });
  }

  #set(status: RemoteStatus): void {
    if (status.kind === this.#status.kind && status.kind !== "connected") return;
    this.#status = status;
    for (const l of this.#listeners) l();
  }
}

function isNintendo(device: HidDevice): boolean {
  return device.vendorId === NINTENDO_VENDOR_ID;
}

function loadEnabled(storage: Pick<Storage, "getItem"> | null | undefined): boolean {
  try {
    const raw = storage?.getItem(KEY);
    return raw != null && (JSON.parse(raw) as { enabled?: unknown }).enabled === true;
  } catch {
    return false;
  }
}
