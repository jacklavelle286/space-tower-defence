// What a remote command does on the page (WR1). The browser's own key behaviour (Tab moving the focus, Enter
// pressing a button, an arrow moving between radio buttons) does not happen for a key event made by a script, so the
// remote does not pretend to be a keyboard for those: it moves the focus and presses buttons itself. The app's own key
// handlers (a dialog's Esc, the battlefield's pads and aiming, a mini game's arrows) are code, so they are given the
// same key the keyboard would send, and the remote's own move happens only when no handler took the key
// (`preventDefault`). So every screen keeps one set of rules, whichever way it is played. One exception: answer choices
// (`role="radio"`) move by arrow keys round and round (the radio pattern), so a key sent to them never lets the
// highlight leave for Play or Check; on a choice the remote moves by position, and A picks it.
import { type Direction, REMOTE_BUTTON_EVENT, type RemoteCommand } from "./controls";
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

export function candidates(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) =>
      (el.getAttribute("tabindex") !== "-1" || isChoice(el)) &&
      el.getClientRects().length > 0 &&
      el.closest("[inert],[hidden],[aria-hidden='true']") === null,
  );
}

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
  if (!(from !== null && isChoice(from)) && key(ARROW[direction], doc)) return;
  const all = candidates(scope(doc));
  if (from === null || !all.includes(from)) {
    // Nothing highlighted yet (or the highlight is outside the open dialog): start on the first control.
    highlight(all[0]);
    return;
  }
  const others = all.filter((el) => el !== from);
  const index = nearestInDirection(boxOf(from), others.map(boxOf), direction);
  if (index >= 0) highlight(others[index]);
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
