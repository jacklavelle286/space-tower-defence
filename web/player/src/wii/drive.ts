// What a remote command does on the page (WR1). The browser's own key behaviour (Tab moving the focus, Enter
// pressing a button, an arrow moving between radio buttons) does not happen for a key event made by a script, so the
// remote does not pretend to be a keyboard for those: it moves the focus and presses buttons itself. The app's own key
// handlers (a dialog's Esc, the battlefield's pads and aiming, a mini game's arrows) are code, so they are given the
// same key the keyboard would send, and the remote's own move happens only when no handler took the key
// (`preventDefault`). So every screen keeps one set of rules, whichever way it is played. One exception: answer choices
// (`role="radio"`) move by arrow keys round and round (the radio pattern), so a key sent to them never lets the
// highlight leave for Play or Check; on a choice the remote moves by position, and A picks it.
import { type Direction, REMOTE_BUTTON_EVENT, type RemoteCommand } from "./controls";
import type { ScreenPoint } from "./pointer";
import { type Box, nearestInDirection } from "./spatial";

const ARROW: Readonly<Record<Direction, string>> = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };

/** What can take the highlight. Elements taken out of the Tab order (tabindex -1: a grid's other cells, which its
 *  arrow keys reach) are left out, as Tab leaves them out, except answer choices (the remote moves between those by
 *  position). */
const FOCUSABLE = [
  "button:not([disabled])",
  "a[href]",
  "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "summary",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function runCommand(command: RemoteCommand, doc: Document = document): void {
  if (command.kind === "move") move(command.direction, doc);
  else if (command.kind === "scroll") scroll(command.pixels, doc);
  else if (command.button === "a") press(doc);
  else if (command.button === "b") key("Escape", doc);
  else (doc.defaultView ?? window).dispatchEvent(new CustomEvent(REMOTE_BUTTON_EVENT, { detail: command.button }));
}

/** The topmost open dialog, or the page: the highlight never leaves an open dialog, as Tab does not. */
function scope(doc: Document): ParentNode {
  const dialogs = doc.querySelectorAll('[aria-modal="true"]');
  return dialogs[dialogs.length - 1] ?? doc.body;
}

/** The element that has the focus, or null when nothing does (the page itself). */
function focused(doc: Document): HTMLElement | null {
  const el = doc.activeElement;
  return el instanceof HTMLElement && el !== doc.body ? el : null;
}

/** What the stick can move the highlight to. With `pointing` (WR2), also the buttons a grid keeps out of the Tab order
 *  (Alien Match's cards, Word Lab's letters): the cursor can go straight to any of them. */
export function candidates(root: ParentNode, { pointing = false } = {}): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) =>
      (pointing || el.getAttribute("tabindex") !== "-1" || isChoice(el) || el.hasAttribute(REMOTE_STOP)) &&
      el.getClientRects().length > 0 &&
      el.closest("[inert],[hidden],[aria-hidden='true']") === null,
  );
}

/** WR3: a control kept out of the Tab order that the stick still stops on (the typed answer's keypad keys, whose
 *  keyboard way is typing). */
export const REMOTE_STOP = "data-remote-stop";
/** WR3: a grid or row whose own arrow keys stop at its ends (Alien Match's cards, Word Lab's letters, PUNCTUATE's
 *  gaps, put in order's tiles): an arrow there that moved nothing lets the stick go on to the nearest control that way,
 *  so the remote is never stuck in it. A one-line row ("row": the gaps, the tiles and spaces, whose up and down keys
 *  step along it, some of them round and round) takes only left and right; the stick's up and down leave it. */
export const REMOTE_EDGE = "data-remote-edge";

function isChoice(el: Element): boolean {
  return el.getAttribute("role") === "radio";
}

/** Sends a key to the focused element (or the page) as a key press would; true when a handler took it. */
function key(name: string, doc: Document): boolean {
  const event = new KeyboardEvent("keydown", { key: name, code: name, bubbles: true, cancelable: true });
  (focused(doc) ?? doc.body).dispatchEvent(event);
  return event.defaultPrevented;
}

function move(direction: Direction, doc: Document): void {
  const from = focused(doc);
  if (from instanceof HTMLInputElement && from.type === "range" && (direction === "left" || direction === "right")) {
    // A slider (the sound volume): left and right move it, as the arrow keys do.
    if (direction === "left") from.stepDown();
    else from.stepUp();
    from.dispatchEvent(new Event("input", { bubbles: true }));
    from.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  const edge = from?.closest(`[${REMOTE_EDGE}]`) ?? null;
  if (edge?.getAttribute(REMOTE_EDGE) === "row" && (direction === "up" || direction === "down")) {
    byPosition(from, direction, doc);
    return;
  }
  if (!(from !== null && isChoice(from)) && key(ARROW[direction], doc)) {
    // At a grid's end its arrow moves nothing: once the page has done what the key asked, go on by position.
    if (from !== null && edge !== null) {
      (doc.defaultView ?? window).setTimeout(() => {
        if (focused(doc) === from && from.isConnected) byPosition(from, direction, doc);
      }, 0);
    }
    return;
  }
  byPosition(from, direction, doc);
}

/** Moves the highlight from `from` to the nearest control in `direction` (or onto the first, from nothing). */
function byPosition(from: HTMLElement | null, direction: Direction, doc: Document): void {
  const all = candidates(scope(doc));
  // A grid's cell out of the Tab order (its arrows reached it) still counts as where the highlight is.
  const inGrid = from !== null && from.closest(`[${REMOTE_EDGE}]`) !== null && scope(doc).contains(from);
  if (from === null || (!all.includes(from) && !inGrid)) {
    // Nothing highlighted yet (or the highlight is outside the open dialog): start on the first control.
    highlight(all[0]);
    return;
  }
  const others = all.filter((el) => el !== from);
  const index = nearestInDirection(boxOf(from), others.map(boxOf), direction);
  if (index >= 0) highlight(others[index]);
}

/** Z held and the stick up or down (WR2, owner 2026-12-11): scrolls what the highlight is in (a list that scrolls on
 *  its own), else the page; in an open dialog, only something inside it. A highlight scrolled out of sight goes to the
 *  first control in sight (scrolling down) or the last (scrolling up), so A never presses something unseen and the
 *  stick's next move does not jump the page back. */
function scroll(pixels: number, doc: Document): void {
  const win = doc.defaultView;
  const by = Math.round(pixels);
  if (win === null || by === 0) return;
  const within = scope(doc);
  const box = scroller(focused(doc), within);
  if (box !== null) box.scrollBy(0, by);
  else if (within === doc.body) win.scrollBy(0, by);
  else return;
  const from = focused(doc);
  if (from === null) return;
  const view = box === null ? { top: 0, bottom: win.innerHeight } : box.getBoundingClientRect();
  const seen = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return r.top >= view.top && r.bottom <= view.bottom;
  };
  const r = from.getBoundingClientRect();
  if (r.bottom > view.top && r.top < view.bottom) return;
  const inSight = candidates(within).filter(seen);
  const next = by > 0 ? inSight[0] : inSight[inSight.length - 1];
  next?.focus({ focusVisible: true, preventScroll: true } as FocusOptions);
}

/** The nearest element round `el` (inside `within`) that scrolls up and down by itself, or null for the page. */
function scroller(el: HTMLElement | null, within: ParentNode): HTMLElement | null {
  for (let at = el?.parentElement ?? null; at !== null && at !== within && at !== at.ownerDocument.body; at = at.parentElement) {
    const overflow = getComputedStyle(at).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && at.scrollHeight > at.clientHeight) return at;
  }
  if (within instanceof HTMLElement && within !== within.ownerDocument.body) {
    const overflow = getComputedStyle(within).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && within.scrollHeight > within.clientHeight) return within;
  }
  return null;
}

function press(doc: Document): void {
  const target = focused(doc);
  if (target === null) {
    // Nothing highlighted: A shows where the highlight is rather than pressing something unseen.
    highlight(candidates(scope(doc))[0]);
    return;
  }
  if (key("Enter", doc)) return;
  const typing = (target instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "reset"].includes(target.type)) || target instanceof HTMLTextAreaElement;
  if (!typing) target.click();
}

function boxOf(el: HTMLElement): Box {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

function highlight(el: HTMLElement | undefined): void {
  if (el === undefined) return;
  // focusVisible: show the ring though no key was pressed (Chrome may otherwise hide it after a mouse click).
  el.focus({ focusVisible: true } as FocusOptions);
  el.scrollIntoView({ block: "nearest", inline: "nearest" });
}

// Pointing (WR2; scope §4.2). The cursor is drawn over everything; when it goes onto a control, the highlight goes
// there too, so A (which presses what is highlighted) presses what the cursor is on, and the ring shows it first. The
// highlight moves only when the cursor goes onto a different control, so the stick and the cursor never pull against
// each other: the stick moves the highlight away from a control the cursor rests on, and the cursor takes it back
// only by moving onto another. The battlefield's pads are invisible buttons the mouse goes through (the board takes
// the mouse), so a control is also found by its box; over the board itself the cursor moves as a mouse would, so the
// board's hover (a pad's range, the Comet Burst's ring while aiming) follows it. Held at the top or bottom of the
// window, the cursor scrolls the page.

const CURSOR_ID = "wii-cursor";
let pointed: HTMLElement | null = null;
/** Where the board was last told the cursor is: a still cursor sends no moves, so the + pad can still move the
 *  Comet Burst's ring under a resting cursor. */
let moved: ScreenPoint | null = null;
const MOVE_AT_LEAST = 3;
/** Holding the cursor in the top or bottom strip of the window (this share of its height) scrolls the page, faster
 *  nearer the edge, up to SCROLL_MOST pixels a frame: what the cursor cannot see, it cannot go to. */
const SCROLL_EDGE = 0.07;
const SCROLL_MOST = 14;
let pending: ScreenPoint | null = null;
let scheduled = false;

/** Where the remote points, or null when it points away. Drawn at the next frame (reports come faster). */
export function pointTo(point: ScreenPoint | null, doc: Document = document): void {
  pending = point;
  if (scheduled) return;
  const win = doc.defaultView;
  if (win === null) return;
  scheduled = true;
  win.requestAnimationFrame(() => {
    scheduled = false;
    showPointer(pending, doc);
  });
}

/** Draws the cursor at `point` (null hides it) and gives the highlight to the control under it. */
export function showPointer(point: ScreenPoint | null, doc: Document = document): void {
  const cursor = cursorIn(doc);
  if (point === null) {
    cursor.dataset.hidden = "";
    pointed = null;
    moved = null;
    return;
  }
  delete cursor.dataset.hidden;
  cursor.style.transform = `translate(${Math.round(point.x)}px, ${Math.round(point.y)}px)`;
  scrollAtEdge(point, doc);
  const hit = doc.elementFromPoint(point.x, point.y);
  if (hit instanceof HTMLCanvasElement && (moved === null || Math.hypot(point.x - moved.x, point.y - moved.y) >= MOVE_AT_LEAST)) {
    moved = point;
    hit.dispatchEvent(new MouseEvent("mousemove", { clientX: point.x, clientY: point.y, bubbles: true, cancelable: true }));
  }
  const control = controlAt(point, hit, doc);
  if (control === pointed) return;
  pointed = control;
  if (control !== null && control !== focused(doc)) control.focus({ focusVisible: true, preventScroll: true } as FocusOptions);
}

function scrollAtEdge(point: ScreenPoint, doc: Document): void {
  const win = doc.defaultView;
  if (win === null) return;
  const band = win.innerHeight * SCROLL_EDGE;
  let by = 0;
  if (point.y >= 0 && point.y < band) by = -SCROLL_MOST * (1 - point.y / band);
  else if (point.y <= win.innerHeight && point.y > win.innerHeight - band) by = SCROLL_MOST * (1 - (win.innerHeight - point.y) / band);
  if (Math.round(by) !== 0) win.scrollBy(0, Math.round(by));
}

function cursorIn(doc: Document): HTMLElement {
  const found = doc.getElementById(CURSOR_ID);
  if (found !== null) return found;
  const cursor = doc.createElement("div");
  cursor.id = CURSOR_ID;
  cursor.className = "wii-cursor";
  cursor.setAttribute("aria-hidden", "true");
  cursor.dataset.hidden = "";
  doc.body.append(cursor);
  return cursor;
}

/** The control the cursor is on: the one under it, else the smallest control the mouse goes through (a pad) whose box
 *  holds the point. Only controls the highlight may go to (in the open dialog, shown, enabled). */
function controlAt(point: ScreenPoint, hit: Element | null, doc: Document): HTMLElement | null {
  const allowed = candidates(scope(doc), { pointing: true });
  const label = hit?.closest("label") ?? null;
  const under = (label?.control ?? hit?.closest<HTMLElement>(FOCUSABLE)) ?? null;
  if (under instanceof HTMLElement && allowed.includes(under)) return under;
  let best: HTMLElement | null = null;
  let bestArea = Number.POSITIVE_INFINITY;
  for (const el of allowed) {
    const r = el.getBoundingClientRect();
    const area = r.width * r.height;
    const inside = point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom;
    if (inside && area < bestArea && getComputedStyle(el).pointerEvents === "none") {
      best = el;
      bestArea = area;
    }
  }
  return best;
}
