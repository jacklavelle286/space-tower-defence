// A short message after a save, publish or delete (UX1, ADR-0063), shown in the same place on every page (the bottom
// right, over the page) so the operator sees it wherever the button was, and read out by screen readers (role="status").
// It goes after a few seconds, or at once with its × button; errors are not toasts: they stay on the page, next to
// what went wrong, until the operator acts. The store lives outside React, so a page can show one and then change
// page (a delete that goes back to the list) and the message is still shown: AdminShell renders <Toasts /> once.
import { useSyncExternalStore } from "react";

export type Toast = { readonly id: number; readonly text: string };

/** How long a toast stays, unless the pointer or the focus is on it. */
export const TOAST_MS = 6000;

let items: readonly Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** Shows `text` as a toast. The same text twice in a row shows once (a double click). */
export function toast(text: string): void {
  if (items.at(-1)?.text === text) return;
  const id = nextId++;
  items = [...items.slice(-2), { id, text }]; // at most three at once
  timers.set(id, setTimeout(() => dismissToast(id), TOAST_MS));
  emit();
}

export function dismissToast(id: number): void {
  const timer = timers.get(id);
  if (timer !== undefined) clearTimeout(timer);
  timers.delete(id);
  const before = items.length;
  items = items.filter((t) => t.id !== id);
  if (items.length !== before) emit();
}

/** Keeps a toast while it is being read (pointer or focus on it); `false` starts its time again. */
function hold(id: number, held: boolean): void {
  const timer = timers.get(id);
  if (timer !== undefined) clearTimeout(timer);
  if (held) timers.delete(id);
  else timers.set(id, setTimeout(() => dismissToast(id), TOAST_MS));
}

/** The toasts being shown (for tests). */
export function currentToasts(): readonly Toast[] {
  return items;
}

/** Removes every toast (tests). */
export function clearToasts(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  items = [];
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function Toasts() {
  const shown = useSyncExternalStore(subscribe, () => items);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {shown.map((t) => (
        <p
          key={t.id}
          className="toast"
          onMouseEnter={() => hold(t.id, true)}
          onMouseLeave={() => hold(t.id, false)}
          onFocus={() => hold(t.id, true)}
          onBlur={() => hold(t.id, false)}
        >
          <span>{t.text}</span>
          <button type="button" className="toast-close" aria-label="Dismiss this message" onClick={() => dismissToast(t.id)}>
            ×
          </button>
        </p>
      ))}
    </div>
  );
}
