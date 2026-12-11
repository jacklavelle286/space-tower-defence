// A fake Wii Remote with a Nunchuk for the journeys (WR1; scope §8): `navigator.hid` with one remote already allowed,
// answering as WiiBrew describes and sending report 0x37 twenty times a second once asked, as the real one does a
// hundred. Added to the page by Playwright before the app loads (addInitScript), so the app's own code runs unchanged
// and nothing of this is in the app. Test code only.
import { type BrowserContext, expect, type Page } from "@playwright/test";
import { focused, missingRing } from "./a11y";

export type FakeButton = "a" | "b" | "one" | "two" | "plus" | "minus" | "home" | "c" | "z" | "up" | "down" | "left" | "right";

/** Runs in the page. Plain JavaScript: Playwright sends its source text. */
function install(): void {
  // [byte, bit] in the two core-button bytes; C and Z are in the Nunchuk's last byte, 0 when pressed.
  const BITS: Record<string, [number, number]> = {
    left: [0, 0x01], right: [0, 0x02], down: [0, 0x04], up: [0, 0x08], plus: [0, 0x10],
    two: [1, 0x01], one: [1, 0x02], b: [1, 0x04], a: [1, 0x08], minus: [1, 0x10], home: [1, 0x80],
  };
  const core = [0, 0];
  let nunchukButtons = 0x03;
  let timer: ReturnType<typeof setInterval> | null = null;
  let streamed = 0; // data reports sent since the app asked for them
  const listeners = new Set<(e: unknown) => void>();
  const ff = (n: number) => new Array<number>(n).fill(0xff);
  const device = {
    opened: false,
    vendorId: 0x057e,
    productId: 0x0306,
    productName: "Nintendo RVL-CNT-01 (fake)",
    async open() {
      device.opened = true;
    },
    async close() {
      device.opened = false;
      if (timer !== null) clearInterval(timer);
      timer = null;
    },
    async sendReport(id: number) {
      if (id === 0x16) emit(0x22, [core[0] ?? 0, core[1] ?? 0, 0x16, 0]);
      if (id === 0x15) emit(0x20, [core[0] ?? 0, core[1] ?? 0, 0x02 | 0x08 | 0x10, 0, 0, 0x6f]); // Nunchuk, camera on, light 1
      if (id === 0x17) emit(0x21, [core[0] ?? 0, core[1] ?? 0, 0x50, 0x00, 0xfa, 0x00, 0x00, 0xa4, 0x20, 0x00, 0x00, ...new Array<number>(10).fill(0)]);
      if (id === 0x12 && timer === null) {
        streamed = 0;
        timer = setInterval(data, 50);
      }
    },
    addEventListener(_type: string, l: (e: unknown) => void) {
      listeners.add(l);
    },
    removeEventListener(_type: string, l: (e: unknown) => void) {
      listeners.delete(l);
    },
  };
  // Reports arrive in the order they were made, as WebHID gives them. (One timer each could swap two: Chrome delays a
  // timer started inside a repeating one, so a press made just before a release could arrive after it.)
  // The app handles a report while it is delivered (the highlight moves, the button is pressed), so a press is done
  // once its report has been delivered: `emit` says when.
  const waiting: { reportId: number; data: DataView; done: () => void }[] = [];
  function emit(reportId: number, bytes: number[]): Promise<void> {
    return new Promise((done) => {
      waiting.push({ reportId, data: new DataView(Uint8Array.from(bytes).buffer), done });
      if (waiting.length === 1) setTimeout(deliver, 0);
    });
  }
  function deliver() {
    for (const { reportId, data: view, done } of waiting.splice(0)) {
      for (const l of listeners) l({ device, reportId, data: view });
      done();
    }
  }
  function data(): Promise<void> {
    if (timer !== null) streamed += 1;
    // The Nunchuk rests at 130, 123, like the owner's (WR0).
    return emit(0x37, [core[0] ?? 0, core[1] ?? 0, 0x80, 0x80, 0x80, ...ff(10), 130, 123, 0x80, 0x80, 0x80, nunchukButtons]);
  }
  function set(name: string, down: boolean): Promise<void> {
    if (name === "c" || name === "z") {
      const bit = name === "z" ? 0x01 : 0x02;
      nunchukButtons = down ? nunchukButtons & ~bit : nunchukButtons | bit;
    } else {
      const [byte, bit] = BITS[name] ?? [0, 0];
      core[byte] = down ? (core[byte] ?? 0) | bit : (core[byte] ?? 0) & ~bit;
    }
    return data();
  }
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const hid = {
    getDevices: async () => [device],
    requestDevice: async () => [device],
    addEventListener() {},
    removeEventListener() {},
  };
  Object.defineProperty(Navigator.prototype, "hid", { get: () => hid, configurable: true });
  (window as unknown as { fakeWii: unknown }).fakeWii = {
    /** How many readers are listening to the remote (one, unless something opened it twice). */
    listening: () => listeners.size,
    async tap(name: string) {
      // A press before the app has finished setting the remote up would be lost (CI's slower machines showed it):
      // with Wii Remote mode on, wait until the remote is sending, as a child waits for the "connected" line.
      const on = () => (localStorage.getItem("scd-wii") ?? "").includes('"enabled":true');
      const sending = () => streamed >= 3;
      for (let k = 0; k < 200 && on() && !sending(); k += 1) await wait(50);
      await set(name, true);
      await wait(30);
      await set(name, false);
      await wait(30); // and a moment for what the press started (a dialog opening)
    },
  };
}

/** The fake remote, and Wii Remote mode already switched on on this computer (`on`). */
export async function fakeWii(page: Page | BrowserContext, { on = true }: { on?: boolean } = {}): Promise<void> {
  await page.addInitScript(install);
  if (on) await page.addInitScript(() => localStorage.setItem("scd-wii", JSON.stringify({ enabled: true })));
}

export async function tap(page: Page, ...buttons: FakeButton[]): Promise<void> {
  for (const b of buttons) await page.evaluate((name) => (window as unknown as { fakeWii: { tap(n: string): Promise<void> } }).fakeWii.tap(name), b);
}

type Direction = "up" | "down" | "left" | "right";

/** The highlighted control as "TAG name", or "" when nothing is (a11y.ts's `focused` gives the page's whole text then,
 *  which would match almost any label). */
const highlighted = async (page: Page): Promise<string> =>
  (await page.evaluate(() => document.activeElement !== null && document.activeElement !== document.body)) ? focused(page) : "";
const DIRECTIONS: readonly Direction[] = ["down", "right", "up", "left"];

/** A mark on the focused element (or "" for none), so a search can come back to it. */
const mark = (page: Page, id: string): Promise<void> =>
  page.evaluate((walk) => {
    const el = document.activeElement as HTMLElement | null;
    if (el !== null && el !== document.body) el.dataset.reach = walk;
  }, id);
const backTo = (page: Page, id: string): Promise<void> =>
  page.evaluate((walk) => {
    const el = document.querySelector<HTMLElement>(`[data-reach="${walk}"]`);
    if (el !== null) el.focus({ focusVisible: true } as FocusOptions);
    else (document.activeElement as HTMLElement | null)?.blur();
  }, id);

/**
 * Moves the highlight to the control whose label matches, by the remote's directions only. It first finds the
 * shortest route (trying each direction from each control reached, as a map), then goes back to the start and taps
 * that route, so the journey shows the moves a child would make. Fails if no route gets there.
 */
export async function moveTo(page: Page, label: RegExp, most = 60): Promise<void> {
  if (label.test(await highlighted(page))) return;
  await mark(page, "start");
  const routes = new Map<string, Direction[]>([["start", []]]);
  const queue = ["start"];
  let found: Direction[] | null = null;
  let explored = 0;
  while (queue.length > 0 && found === null && explored < most) {
    const id = queue.shift() as string;
    explored += 1;
    for (const direction of DIRECTIONS) {
      await backTo(page, id);
      await tap(page, direction);
      const name = await highlighted(page);
      const route = [...(routes.get(id) ?? []), direction];
      if (label.test(name)) {
        found = route;
        break;
      }
      const seen = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.reach ?? null);
      if (seen !== null) continue;
      const next = `r${routes.size}`;
      await mark(page, next);
      routes.set(next, route);
      queue.push(next);
    }
  }
  await backTo(page, "start");
  await page.evaluate(() => document.querySelectorAll("[data-reach]").forEach((el) => el.removeAttribute("data-reach")));
  expect(found, `a remote route to ${label}`).not.toBeNull();
  for (const direction of found ?? []) await tap(page, direction);
  expect(await highlighted(page)).toMatch(label);
}

/**
 * Every control on the screen (inside the open dialog, if one is) can be reached with the remote's directions from
 * where the highlight starts, and shows its highlight there. Explores the moves like a map: from each control reached,
 * each direction once. Returns the names of the controls reached.
 */
export async function remoteWalk(page: Page, screen: string): Promise<string[]> {
  const ids: string[] = await page.evaluate(() => {
    const dialogs = document.querySelectorAll('[aria-modal="true"]');
    const root = dialogs[dialogs.length - 1] ?? document.body;
    const all = [...root.querySelectorAll<HTMLElement>(
      "button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex='-1'])",
    )].filter(
      (el) =>
        (el.getAttribute("tabindex") !== "-1" || el.getAttribute("role") === "radio") &&
        el.getClientRects().length > 0 &&
        el.closest("[inert],[hidden],[aria-hidden='true']") === null,
    );
    return all.map((el, i) => {
      el.dataset.walk = String(i);
      return String(i);
    });
  });
  const here = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.walk ?? null);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await tap(page, "down"); // the first move puts the highlight on the first control
  const start = await here();
  const reached = new Set<string>(start === null ? [] : [start]);
  const queue = [...reached];
  const names: string[] = [];
  const noRing: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift() as string;
    for (const direction of ["up", "down", "left", "right"] as const) {
      await page.evaluate((walk) => document.querySelector<HTMLElement>(`[data-walk="${walk}"]`)?.focus({ focusVisible: true } as FocusOptions), id);
      await tap(page, direction);
      const next = await here();
      if (next === null || reached.has(next)) continue;
      reached.add(next);
      queue.push(next);
      names.push(await focused(page));
      const missing = await missingRing(page);
      if (missing !== null) noRing.push(missing);
    }
  }
  const unreached = await page.evaluate(
    (got) =>
      [...document.querySelectorAll<HTMLElement>("[data-walk]")]
        .filter((el) => !got.includes(el.dataset.walk ?? ""))
        .map((el) => `${el.tagName} ${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? ""}`),
    [...reached],
  );
  await page.evaluate(() => document.querySelectorAll("[data-walk]").forEach((el) => el.removeAttribute("data-walk")));
  expect(unreached, `controls on ${screen} the remote cannot reach`).toEqual([]);
  expect(noRing, `controls on ${screen} with no visible highlight`).toEqual([]);
  expect(ids.length, `controls on ${screen}`).toBeGreaterThan(0);
  return names;
}
