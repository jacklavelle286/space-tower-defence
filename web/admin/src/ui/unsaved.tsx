// Changes that are not saved are not lost by a click (UX1, ADR-0063). A form calls useUnsavedGuard(dirty): while it is
// dirty, closing or reloading the tab asks first (beforeunload), and AdminShell asks before any link in the admin
// leaves the page (LeaveGuard). The activity and map editors do not use it: they keep their edits in the tab and bring
// them back (editor/unsaved.ts, LevelEditor), so leaving them loses nothing. The browser's Back button is not asked
// about: the hash changes before anything can stop it.
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ConfirmDialog, useFocusReturn } from "../ConfirmDialog";

const dirtyForms = new Set<symbol>();

export function useUnsavedGuard(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    const me = Symbol("unsaved");
    dirtyForms.add(me);
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      dirtyForms.delete(me);
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty]);
}

/** True while some form on the page has changes that are not saved. */
export function hasUnsaved(): boolean {
  return dirtyForms.size > 0;
}

/** The link a click is on, when it is an admin page link that would leave this page. */
function leavingLink(event: MouseEvent): HTMLAnchorElement | null {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return null;
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(link instanceof HTMLAnchorElement) || link.target === "_blank") return null;
  const href = link.getAttribute("href") ?? "";
  return href.startsWith("#") && href !== window.location.hash ? link : null;
}

/** Wraps the admin: a click on a link that leaves a page with unsaved changes asks first. */
export function LeaveGuard({ children }: { children: ReactNode }) {
  const [leaving, setLeaving] = useState<HTMLAnchorElement | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  useFocusReturn(leaving !== null, trigger);
  return (
    <div
      className="leave-guard"
      onClickCapture={(event) => {
        if (!hasUnsaved()) return;
        const link = leavingLink(event);
        if (link === null) return;
        event.preventDefault();
        event.stopPropagation();
        trigger.current = link;
        setLeaving(link);
      }}
    >
      {children}
      {leaving !== null && (
        <ConfirmDialog labelledBy="leave-heading" onCancel={() => setLeaving(null)}>
          {(cancelRef) => (
            <>
              <h2 id="leave-heading">Leave without saving?</h2>
              <p>This page has changes that are not saved. If you leave now, they are lost.</p>
              <p className="dialog-actions">
                <button type="button" ref={cancelRef} className="primary" onClick={() => setLeaving(null)}>
                  Stay on this page
                </button>
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    const href = leaving.getAttribute("href") ?? "#";
                    trigger.current = null; // the page changes: nothing to give the focus back to
                    setLeaving(null);
                    window.location.hash = href;
                  }}
                >
                  Leave without saving
                </button>
              </p>
            </>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
