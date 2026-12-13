// Wii Remote mode (WR1; ADR-0064, WD3): the switch, remembered on this computer only (localStorage, as the sound
// settings are), and the one remote it reads. With the switch on, a remote Chrome has been allowed to open before is
// opened by itself, now and whenever it comes back; its commands go to the page (drive.ts). Through the DolphinBar in
// mode 4 (WR0) Chrome sees four slots, one per remote: the first that answers is used (WD5: one remote at a time).
// The bar stays plugged in when the remote sleeps or is not synced, so Chrome's connect events do not say when a
// remote arrives: while the switch is on, a check every second tries the allowed devices again when no remote
// answers (every TRY_AGAIN_MS), and asks a sleeping remote for its status, which sets it up again when it wakes. Each
// report's light spots also go to the pointer (WR2, pointer.ts), and where it points goes to the page (drive.ts); the
// setting for where the sensor bar is is kept with the switch.
import { RemoteControls, type RemoteCommand } from "./controls";
import { type BarPlace, Pointer, type ScreenPoint, type ScreenSize } from "./pointer";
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
  /** Buzzes for `ms` (PG2A); optional, as the tests' fakes need not. */
  rumble?(ms: number): void;
}

export interface ServiceOptions {
  readonly hid: Hid | null;
  readonly storage?: Pick<Storage, "getItem" | "setItem"> | null;
  readonly makeRemote?: (device: HidDevice, options: RemoteOptions) => RemoteLike;
  /** What a command does (default: nothing; main.tsx gives it the page driver). */
  readonly onCommand?: (command: RemoteCommand) => void;
  /** Where the remote points (WR2), on every report, or null when it points away; the page draws the cursor. */
  readonly onPointer?: (point: ScreenPoint | null) => void;
  /** The screen the pointer maps to (default: the window). */
  readonly screen?: () => ScreenSize;
  readonly now?: () => number;
  readonly every?: (run: () => void, ms: number) => () => void;
}

/** What a screen does to the remote's commands while it is open (RemoteService.setCommandMap). */
export type CommandMap = (command: RemoteCommand) => RemoteCommand | null;

export class RemoteService {
  #enabled: boolean;
  #bar: BarPlace;
  #status: RemoteStatus;
  #pointing = false;
  readonly #pointer = new Pointer();
  #remote: RemoteLike | null = null;
  #starting = false;
  #stopWatch: (() => void) | null = null;
  #lastTry = Number.NEGATIVE_INFINITY;
  readonly #listeners = new Set<() => void>();
  readonly #states = new Set<(state: RemoteState) => void>();
  #commandMap: CommandMap | null = null;
  readonly #controls: RemoteControls;
  readonly #hid: Hid | null;
  readonly #options: ServiceOptions;
  readonly #now: () => number;

  constructor(options: ServiceOptions) {
    this.#options = options;
    this.#hid = options.hid;
    this.#now = options.now ?? (() => performance.now());
    const saved = load(options.storage);
    this.#enabled = saved.enabled;
    this.#bar = saved.bar;
    this.#status = this.#hid === null ? { kind: "unsupported" } : this.#enabled ? { kind: "waiting" } : { kind: "off" };
    this.#controls = new RemoteControls((command) => {
      const mapped = this.#commandMap === null ? command : this.#commandMap(command);
      if (mapped !== null) this.#options.onCommand?.(mapped);
    });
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

  /** Where the sensor bar is: above or below the screen (WR2). */
  get bar(): BarPlace {
    return this.#bar;
  }

  setBar(bar: BarPlace): void {
    this.#bar = bar;
    this.#save();
    this.#pointer.reset();
    for (const l of this.#listeners) l();
  }

  get status(): RemoteStatus {
    return this.#status;
  }

  /** For useSyncExternalStore. */
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Every report's state, for a screen that reads the buttons itself (Colony Run, PG2: holding a direction runs). */
  onState(listener: (state: RemoteState) => void): () => void {
    this.#states.add(listener);
    return () => this.#states.delete(listener);
  }

  /** While set, each command goes through this first: null drops it (the game is reading the buttons itself), or it
   *  becomes another (the sideways hold's turned + pad at a question). Null puts the usual commands back. */
  setCommandMap(map: CommandMap | null): void {
    this.#commandMap = map;
  }

  /** Buzzes the remote for `ms`, if one is connected (Colony Run, PG2A). */
  rumble(ms: number): void {
    this.#remote?.rumble?.(ms);
  }

  /** Opens a remote allowed before, if the switch is on. Call once when the page starts. */
  async resume(): Promise<void> {
    if (!this.#enabled || this.#hid === null) return;
    this.#watch();
    this.#lastTry = this.#now();
    await this.#open((await this.#hid.getDevices()).filter(isNintendo));
  }

  async setEnabled(on: boolean): Promise<void> {
    this.#enabled = on;
    this.#save();
    if (on) {
      this.#set(this.#hid === null ? { kind: "unsupported" } : { kind: "waiting" });
      await this.resume();
    } else {
      await this.#drop(true);
      this.#set(this.#hid === null ? { kind: "unsupported" } : { kind: "off" });
    }
  }

  #save(): void {
    try {
      this.#options.storage?.setItem(KEY, JSON.stringify({ enabled: this.#enabled, bar: this.#bar }));
    } catch {
      // private window or storage off: the setting lasts for this page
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
        const now = this.#now();
        for (const listener of this.#states) listener(state);
        this.#controls.feed(state, now);
        this.#point(this.#pointer.feed(state.spots, now, this.#screen(), this.#bar));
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
      this.#hidePointer();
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
    this.#hidePointer();
    if (remote !== null) await remote.stop().catch(() => undefined);
    if (this.#enabled) this.#set({ kind: "waiting" });
  }

  #screen(): ScreenSize {
    return this.#options.screen?.() ?? { width: window.innerWidth, height: window.innerHeight };
  }

  #point(point: ScreenPoint | null): void {
    if (point === null && !this.#pointing) return;
    this.#pointing = point !== null;
    this.#options.onPointer?.(point);
  }

  #hidePointer(): void {
    this.#pointer.reset();
    this.#point(null);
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

function load(storage: Pick<Storage, "getItem"> | null | undefined): { enabled: boolean; bar: BarPlace } {
  try {
    const raw = storage?.getItem(KEY);
    const saved = raw == null ? {} : (JSON.parse(raw) as { enabled?: unknown; bar?: unknown });
    return { enabled: saved.enabled === true, bar: saved.bar === "above" ? "above" : "below" };
  } catch {
    return { enabled: false, bar: "below" };
  }
}
