// Keeping Tab inside an open dialog (Phase 68; D5.1): Tab from the last focusable control goes to the first, and
// Shift+Tab from the first (or from the dialog's own heading) to the last, so a keyboard never reaches the page behind
// an aria-modal dialog. Used as the dialog's onKeyDown.
//
// Closing a dialog (Phase 68, "dialogs return focus"): React removes it from the page, and the browser then puts
// focus on <body>, so the next Tab starts again at the top of the page. <ReturnFocus /> inside a dialog puts focus
// back on the control that had it when the dialog opened. escapeOrTrap gives a dialog with a safe choice Esc for it.
import { useEffect, useState, type KeyboardEvent } from "react";

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The controls Tab can reach inside `root`, in document order (hidden ones left out). */
export function tabbable(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest("[hidden]") && el.getAttribute("aria-hidden") !== "true");
}

/** onKeyDown for a dialog: wraps Tab round its own controls. */
export function trapTab(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== "Tab") return;
  const root = event.currentTarget;
  const list = tabbable(root);
  const first = list[0];
  const last = list[list.length - 1];
  if (first === undefined || last === undefined) {
    event.preventDefault();
    return;
  }
  const active = document.activeElement;
  const inside = active instanceof HTMLElement && root.contains(active) && list.includes(active);
  if (event.shiftKey && (!inside || active === first)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (!inside || active === last)) {
    event.preventDefault();
    first.focus();
  }
}

/** onKeyDown for a dialog with a safe way out (Cancel, Not now, Keep it): Esc takes it; Tab stays inside. */
export function escapeOrTrap(onEscape: () => void): (event: KeyboardEvent<HTMLElement>) => void {
  return (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation(); // the battlefield's keys listen on document
      onEscape();
      return;
    }
    trapTab(event);
  };
}

/** The focused control, or null when nothing (or only the page) has focus. */
function focusedControl(): HTMLElement | null {
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/**
 * Render inside a dialog: when the dialog closes, focus goes back to the control that opened it. It reads the focus
 * while rendering, before the dialog's own autoFocus moves it. It does nothing if the opener has gone (a new screen),
 * or if something already has the focus once the dialog has gone (the next screen focused its own first control).
 */
export function ReturnFocus(): null {
  const [opener] = useState(focusedControl);
  useEffect(
    () => () => {
      if (opener !== null && opener.isConnected && focusedControl() === null) opener.focus();
    },
    [opener],
  );
  return null;
}
