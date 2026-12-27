// A fake Wii Remote with a Nunchuk for the journeys (WR1; scope §8): `navigator.hid` with one remote already allowed,
// answering as WiiBrew describes and sending report 0x37 twenty times a second once asked, as the real one does a
// hundred; with a camera that sees the sensor bar where the test points (WR2). Added to the page by Playwright before the app loads (addInitScript), so the app's own code runs unchanged
// and nothing of this is in the app. Test code only.
import { type BrowserContext, expect, type Locator, type Page } from "@playwright/test";
import { spotsFor } from "../../src/wii/pointer";
import { focused, missingRing } from "./a11y";

export type FakeButton = "a" | "b" | "one" | "two" | "plus" | "minus" | "home" | "c" | "z" | "up" | "down" | "left" | "right";

/** Runs in the page. Plain JavaScript: Playwright sends its source text. With `second`, a second remote sits in the
 *  DolphinBar's next slot (Colony Run's player 2, PG4): `window.fakeWii2`, driven as the first. */
function install(options?: { second?: boolean }): void {
  // [byte, bit] in the two core-button bytes; C and Z are in the Nunchuk's last byte, 0 when pressed.
  const BITS: Record<string, [number, number]> = {
    left: [0, 0x01], right: [0, 0x02], down: [0, 0x04], up: [0, 0x08], plus: [0, 0x10],
    two: [1, 0x01], one: [1, 0x02], b: [1, 0x04], a: [1, 0x08], minus: [1, 0x10], home: [1, 0x80],
  };
  function makeFake(): { device: unknown; api: unknown } {
    const core = [0, 0];
    let nunchukButtons = 0x03;
    let stickY = 123; // the Nunchuk's stick up and down (rests at 123, like the owner's)
    let stickX = 130; // and across (rests at 130)
    let ir = new Array<number>(10).fill(0xff); // the camera's basic IR bytes: no spots until the test points
    let accel = [0x80, 0x80, 0x80 + 26]; // the remote's motion, X Y Z: at rest, gravity's 1 g (PG2A's shake changes it)
    let buzzes = 0; // rumble turned on (report 0x10, bit 0), PG2A
    let asleep = false; // WR3: switched off or out of reach: nothing sent, nothing answered
    let low = false; // WR3: the batteries nearly empty (the status report's flag)
    let timer: ReturnType<typeof setInterval> | null = null;
    let streamed = 0; // data reports sent since the app asked for them
    const listeners = new Set<(e: unknown) => void>();
    const ff = (n: number) => new Array<number>(n).fill(0xff);
    /** The status report's bytes: the buttons, the flags (Nunchuk, camera, light 1; batteries low), the battery level. */
    const status = () => [core[0] ?? 0, core[1] ?? 0, 0x02 | 0x08 | 0x10 | (low ? 0x01 : 0), 0, 0, low ? 0x0c : 0x6f];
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
      async sendReport(id: number, sent?: BufferSource) {
        if (asleep) return;
        const first = sent === undefined ? 0 : new Uint8Array(sent instanceof ArrayBuffer ? sent : sent.buffer)[0] ?? 0;
        if (id === 0x10 && (first & 0x01) === 1) buzzes += 1;
        if (id === 0x16) emit(0x22, [core[0] ?? 0, core[1] ?? 0, 0x16, 0]);
        if (id === 0x15) emit(0x20, status()); // Nunchuk, camera on, light 1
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
      return emit(0x37, [core[0] ?? 0, core[1] ?? 0, ...accel, ...ir, stickX, stickY, 0x80, 0x80, 0x80, nunchukButtons]);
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

    // The searches below run here, in the page, so a probe costs no round trip to Playwright: on CI's slower machines a
    // battle moved on while the searches were still trying routes. A probe is a quick press (no pause after it), which
    // the app handles while the report is delivered; a direction only moves the highlight.
    const DIRS = ["down", "right", "up", "left"];
    // A press before the app has finished setting the remote up would be lost (CI's slower machines showed it): with
    // Wii Remote mode on, wait until the remote is sending, as a child waits for the "connected" line.
    async function ready(): Promise<void> {
      const on = () => (localStorage.getItem("scd-wii") ?? "").includes('"enabled":true');
      const sending = () => streamed >= 3;
      for (let k = 0; k < 200 && on() && !sending(); k += 1) await wait(50);
    }
    async function probe(name: string): Promise<void> {
      await set(name, true);
      await set(name, false);
    }
    const active = (): HTMLElement | null => {
      const a = document.activeElement as HTMLElement | null;
      return a === null || a === document.body ? null : a;
    };
    const nameOf = (a: HTMLElement | null): string =>
      a === null ? "" : `${a.tagName} ${a.getAttribute("aria-label") ?? a.textContent?.trim().slice(0, 40) ?? ""}`;
    const focusOn = (el: HTMLElement | null): void => {
      if (el !== null) el.focus({ focusVisible: true } as FocusOptions);
      else active()?.blur();
    };

    /** Up to two spots in the camera's picture as basic IR (WiiBrew): X1 Y1 HI X2 Y2, HI holding the top bits. A spot
     *  outside the picture is one the camera cannot see. */
    function irBytes(spots: readonly { x: number; y: number }[]): number[] {
      const seen = spots.filter((p) => p.x >= 0 && p.x < 1024 && p.y >= 0 && p.y < 768);
      const [a = { x: 0x3ff, y: 0x3ff }, b = { x: 0x3ff, y: 0x3ff }] = seen;
      const hi = (((a.y >> 8) & 3) << 6) | (((a.x >> 8) & 3) << 4) | (((b.y >> 8) & 3) << 2) | ((b.x >> 8) & 3);
      return [a.x & 0xff, a.y & 0xff, hi, b.x & 0xff, b.y & 0xff, ...ff(5)];
    }

    const api = {
      /** Where the camera sees the bar's lights from now on (none: the remote points away). */
      async aim(spots: { x: number; y: number }[]) {
        await ready();
        ir = irBytes(spots);
      },
      /** The shortest list of directions from the highlighted control to one whose name matches, or null. Leaves the
       *  highlight where it started. */
      async route(source: string, flags: string, most: number): Promise<string[] | null> {
        await ready();
        const label = new RegExp(source, flags);
        const start = active();
        const nodes: (HTMLElement | null)[] = [start];
        const routes: string[][] = [[]];
        for (let i = 0; i < nodes.length && i < most; i += 1) {
          for (const direction of DIRS) {
            focusOn(nodes[i] ?? null);
            await probe(direction);
            const here = active();
            const route = [...(routes[i] ?? []), direction];
            if (label.test(nameOf(here))) {
              focusOn(start);
              return route;
            }
            if (here === null || nodes.includes(here)) continue;
            nodes.push(here);
            routes.push(route);
          }
        }
        focusOn(start);
        return null;
      },
      /** From nothing highlighted, every control the directions reach (by their data-walk marks), in the order found. */
      async walk(): Promise<string[]> {
        await ready();
        focusOn(null);
        await probe("down"); // the first move puts the highlight on the first control
        // Only the controls marked for the walk count; anything else reached is a dead end.
        const marked = (el: HTMLElement | null): el is HTMLElement => el !== null && el.dataset.walk !== undefined;
        const first = active();
        const reached: HTMLElement[] = marked(first) ? [first] : [];
        for (let i = 0; i < reached.length; i += 1) {
          for (const direction of DIRS) {
            focusOn(reached[i] ?? null);
            await probe(direction);
            const here = active();
            if (marked(here) && !reached.includes(here)) reached.push(here);
          }
        }
        focusOn(null);
        return reached.map((el) => el.dataset.walk as string);
      },
      /** Holds Z with the stick all the way down (or up) for `ms`, then lets both go. */
      async scroll(down: boolean, ms: number) {
        await ready();
        stickY = down ? 23 : 223;
        await set("z", true);
        await wait(ms);
        stickY = 123;
        await set("z", false);
        await wait(30);
      },
      /** Holds these buttons, and the stick across (-1 left to 1 right), for `ms`, then lets them all go (Colony Run's
       *  running and jumping, PG2). */
      async hold(names: string[], across: number, ms: number) {
        await ready();
        stickX = Math.round(130 + across * 100);
        for (const name of names) await set(name, true);
        await wait(ms);
        stickX = 130;
        for (const name of names) await set(name, false);
        await wait(30);
      },
      /** Shakes the remote for `ms` (PG2A's spin): about 3.5 g, then at rest again. */
      async shake(ms: number) {
        await ready();
        accel = [0x80 + 80, 0x80 + 40, 0x80 + 26];
        await wait(ms);
        accel = [0x80, 0x80, 0x80 + 26];
        await wait(30);
      },
      /** WR3: the remote goes to sleep (its reports stop, and it answers nothing) until `wake`. */
      sleep() {
        asleep = true;
        if (timer !== null) clearInterval(timer);
        timer = null;
      },
      wake() {
        asleep = false;
      },
      /** WR3: the batteries nearly empty, or new ones in: the remote says so in a status report, as the real one does. */
      battery(nearlyEmpty: boolean) {
        low = nearlyEmpty;
        emit(0x20, status());
      },
      /** How many times the app has turned the rumble on (PG2A). */
      rumbles: () => buzzes,
      /** How many readers are listening to the remote (one, unless something opened it twice). */
      listening: () => listeners.size,
      async tap(name: string) {
        await ready();
        await set(name, true);
        await wait(30);
        await set(name, false);
        await wait(30); // and a moment for what the press started (a dialog opening)
      },
    };
    return { device, api };
  }

  const one = makeFake();
  const two = options?.second === true ? makeFake() : null;
  const devices = two === null ? [one.device] : [one.device, two.device];
  const hid = {
    getDevices: async () => devices,
    requestDevice: async () => devices.slice(0, 1),
    addEventListener() {},
    removeEventListener() {},
  };
  Object.defineProperty(Navigator.prototype, "hid", { get: () => hid, configurable: true });
  (window as unknown as { fakeWii: unknown }).fakeWii = one.api;
  if (two !== null) (window as unknown as { fakeWii2: unknown }).fakeWii2 = two.api;
}

/** Holds Z and pushes the stick down (or up) for `ms`: the page scrolls (WR2). */
export async function scrollWithZ(page: Page, way: "down" | "up", ms = 600): Promise<void> {
  await page.evaluate(
    ([down, n]) => (window as unknown as { fakeWii: { scroll(d: boolean, n: number): Promise<void> } }).fakeWii.scroll(down, n),
    [way === "down", ms] as const,
  );
}

/** The fake remote, and Wii Remote mode already switched on on this computer (`on`). */
export async function fakeWii(page: Page | BrowserContext, { on = true, second = false }: { on?: boolean; second?: boolean } = {}): Promise<void> {
  await page.addInitScript(install, { second });
  if (on) await page.addInitScript(() => localStorage.setItem("scd-wii", JSON.stringify({ enabled: true })));
}

/** Which fake remote: player 1's (`fakeWii`) or player 2's (`fakeWii2`, PG4). */
type Which = 1 | 2;
const KEY: Record<Which, string> = { 1: "fakeWii", 2: "fakeWii2" };

/** Holds buttons, and the Nunchuk's stick across (-1 left to 1 right), for `ms` (Colony Run, PG2), on player 1's
 *  remote or player 2's. */
export async function hold(page: Page, buttons: FakeButton[], across: number, ms: number, which: Which = 1): Promise<void> {
  await page.evaluate(
    ([names, x, time, key]) => (window as unknown as Record<string, { hold(n: string[], x: number, ms: number): Promise<void> }>)[key]!.hold(names, x, time),
    [buttons, across, ms, KEY[which]] as const,
  );
}

/** Presses buttons on player 2's remote, one after another (PG4). */
export async function tap2(page: Page, ...buttons: FakeButton[]): Promise<void> {
  for (const b of buttons) await page.evaluate((name) => (window as unknown as { fakeWii2: { tap(n: string): Promise<void> } }).fakeWii2.tap(name), b);
}

/** Shakes the remote for `ms` (Colony Run's spin, PG2A). */
export async function shake(page: Page, ms = 200): Promise<void> {
  await page.evaluate((n) => (window as unknown as { fakeWii: { shake(ms: number): Promise<void> } }).fakeWii.shake(n), ms);
}

/** How many times the app has turned a remote's rumble on (player 1's, or player 2's). */
export async function rumbles(page: Page, which: Which = 1): Promise<number> {
  return page.evaluate((key) => (window as unknown as Record<string, { rumbles(): number }>)[key]!.rumbles(), KEY[which]);
}

/** How many remotes the app is reading now (PG4: the second only while two play). */
export async function reading(page: Page, which: Which): Promise<boolean> {
  return page.evaluate((key) => ((window as unknown as Record<string, { listening(): number } | undefined>)[key]?.listening() ?? 0) > 0, KEY[which]);
}

export async function tap(page: Page, ...buttons: FakeButton[]): Promise<void> {
  for (const b of buttons) await page.evaluate((name) => (window as unknown as { fakeWii: { tap(n: string): Promise<void> } }).fakeWii.tap(name), b);
}


/** The highlighted control as "TAG name", or "" when nothing is (a11y.ts's `focused` gives the page's whole text then,
 *  which would match almost any label). */
const highlighted = async (page: Page): Promise<string> =>
  (await page.evaluate(() => document.activeElement !== null && document.activeElement !== document.body)) ? focused(page) : "";




/**
 * Moves the highlight to the control whose label matches, by the remote's directions only. It first finds the
 * shortest route (trying each direction from each control reached, as a map), then goes back to the start and taps
 * that route, so the journey shows the moves a child would make. Fails if no route gets there.
 */
export async function moveTo(page: Page, label: RegExp, most = 60, which: Which = 1): Promise<void> {
  // A screen still loading (Home's game row arrives after its heading) can move the controls between the search and
  // the taps; then the search runs again from where the highlight ended, as a child would carry on.
  for (let attempt = 0; attempt < 3 && !label.test(await highlighted(page)); attempt += 1) {
    const found = await page.evaluate(
      ({ source, flags, n, key }) =>
        (window as unknown as Record<string, { route(s: string, f: string, n: number): Promise<FakeButton[] | null> }>)[key]!.route(source, flags, n),
      { source: label.source, flags: label.flags, n: most, key: KEY[which] },
    );
    expect(found, `a remote route to ${label}`).not.toBeNull();
    for (const direction of found ?? []) await (which === 2 ? tap2(page, direction) : tap(page, direction));
  }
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
  // The walk leaves the highlight where it was, so the journey goes on from there (B in a dialog still closes it).
  await page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    if (a !== null && a !== document.body) a.dataset.walkBefore = "";
  });
  const order: string[] = await page.evaluate(() => (window as unknown as { fakeWii: { walk(): Promise<string[]> } }).fakeWii.walk());
  const reached = new Set(order);
  const names: string[] = [];
  const noRing: string[] = [];
  for (const id of order) {
    // Each control reached, highlighted again to read its name and check its ring.
    await page.evaluate((walk) => document.querySelector<HTMLElement>(`[data-walk="${walk}"]`)?.focus({ focusVisible: true } as FocusOptions), id);
    names.push(await focused(page));
    const missing = await missingRing(page);
    if (missing !== null) noRing.push(missing);
  }
  await page.evaluate(() => {
    const before = document.querySelector<HTMLElement>("[data-walk-before]");
    if (before === null) (document.activeElement as HTMLElement | null)?.blur();
    else {
      before.focus({ focusVisible: true } as FocusOptions);
      delete before.dataset.walkBefore;
    }
  });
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

// Pointing (WR2). The fake's camera sees the bar's lights where the app's own mapping (pointer.ts) says they would be
// for the remote pointing at a place on the screen, with the bar where Settings says (below unless chosen).

/** Points the remote at a place in the window, or away from the screen (null), with the bar where Settings says. */
export async function aim(page: Page, point: { x: number; y: number } | null): Promise<void> {
  const size = page.viewportSize() ?? { width: 1280, height: 800 };
  const bar = await page.evaluate(() => ((JSON.parse(localStorage.getItem("scd-wii") ?? "{}") as { bar?: string }).bar === "above" ? "above" : "below"));
  const spots = point === null ? [] : spotsFor(point, size, bar);
  await page.evaluate((s) => (window as unknown as { fakeWii: { aim(s: unknown): Promise<void> } }).fakeWii.aim(s), spots);
}

/** Points at a control until it has the highlight, as a child would: first, if it is off the screen, scrolling it
 *  into view by holding the cursor at the window's top or bottom edge (until it is in view or the page stops). */
export async function pointAt(page: Page, target: Locator): Promise<void> {
  const size = page.viewportSize() ?? { width: 1280, height: 800 };
  let lastScroll = Number.NaN;
  let still = 0;
  for (let k = 0; k < 200; k += 1) {
    const box = await target.boundingBox();
    if (box === null) throw new Error("pointAt: the control is not on the page");
    const above = box.y < 0;
    const below = box.y + box.height > size.height;
    if (!above && !below) break;
    const scroll = await page.evaluate(() => window.scrollY);
    still = scroll === lastScroll ? still + 1 : 0;
    if (still >= 10) break; // a second and the page has gone no further (the cursor takes a moment to get there)
    lastScroll = scroll;
    await aim(page, { x: size.width / 2, y: above ? 2 : size.height - 2 });
    await page.waitForTimeout(100);
  }
  // Then at the control, following it if the page moves under the cursor (near the edge, pointing scrolls it).
  const name = await target.evaluate((el) => `${el.tagName} ${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? ""}`);
  await expect
    .poll(
      async () => {
        const box = await target.boundingBox();
        if (box === null) return false;
        await aim(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
        await page.waitForTimeout(50);
        return target.evaluate((el) => el === document.activeElement);
      },
      { timeout: 5_000, intervals: [0], message: `the highlight on ${name}, pointed at` },
    )
    .toBe(true);
}

/**
 * Every control on the screen (inside the open dialog, if one is) takes the highlight when the cursor points at it,
 * and shows it. The cursor then points away, and the highlight goes back where it was. Returns the names reached.
 */
export async function pointWalk(page: Page, screen: string): Promise<string[]> {
  const count = await page.evaluate(() => {
    const before = document.activeElement as HTMLElement | null;
    if (before !== null && before !== document.body) before.dataset.walkBefore = "";
    const dialogs = document.querySelectorAll('[aria-modal="true"]');
    const root = dialogs[dialogs.length - 1] ?? document.body;
    const all = [...root.querySelectorAll<HTMLElement>(
      "button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex='-1'])",
    )].filter((el) => el.getClientRects().length > 0 && el.closest("[inert],[hidden],[aria-hidden='true']") === null);
    all.forEach((el, i) => (el.dataset.point = String(i)));
    return all.length;
  });
  const names: string[] = [];
  const noRing: string[] = [];
  for (let i = 0; i < count; i += 1) {
    await pointAt(page, page.locator(`[data-point="${i}"]`));
    names.push(await focused(page));
    const missing = await missingRing(page);
    if (missing !== null) noRing.push(missing);
  }
  await aim(page, null);
  await page.waitForTimeout(400); // the cursor goes
  await page.evaluate(() => {
    document.querySelectorAll("[data-point]").forEach((el) => el.removeAttribute("data-point"));
    const before = document.querySelector<HTMLElement>("[data-walk-before]");
    if (before === null) (document.activeElement as HTMLElement | null)?.blur();
    else {
      before.focus({ focusVisible: true, preventScroll: true } as FocusOptions);
      delete before.dataset.walkBefore;
    }
  });
  expect(noRing, `controls on ${screen} with no visible highlight when pointed at`).toEqual([]);
  expect(count, `controls on ${screen}`).toBeGreaterThan(0);
  return names;
}

/** WR3: the fake remote goes to sleep (or out of reach), wakes, or reports its batteries nearly empty. */
export async function sleepRemote(page: Page, asleep: boolean): Promise<void> {
  await page.evaluate((on) => {
    const fake = (window as unknown as { fakeWii: { sleep(): void; wake(): void } }).fakeWii;
    if (on) fake.sleep();
    else fake.wake();
  }, asleep);
}

export async function lowBattery(page: Page, low: boolean): Promise<void> {
  await page.evaluate((on) => (window as unknown as { fakeWii: { battery(l: boolean): void } }).fakeWii.battery(on), low);
}
