// Typing reaches the answer from anywhere on the screen (owner, 2026-12-09: "whenever a user has the ability to type
// ... they shouldn't have to click on the text box"). The panel still opens with the focus on its question (D6.1), so
// a screen reader reads it first; the first key a child types goes to the answer area as if it had the focus.
//
// A key is left alone when another handler took it, a modifier is held, the focus is in the area itself (its own keys
// apply) or in another text field, or the focus is in a dialog the area is not in (a "Save and exit?" over the
// question). With two answer areas that take typing (a two-part question), only the first on the screen does. An area
// inside an inert element (a question shown as a picture, UX3) takes none.
import { useEffect, type RefObject } from "react";

const TEXT_FIELDS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/** The attribute that marks an answer area as one that takes typing from anywhere. */
export const TYPE_ANYWHERE = "data-type-anywhere";

/** `handle` returns true when it used the key (the key's default is then prevented). */
export function useTypeAnywhere(owner: RefObject<HTMLElement | null>, handle: (event: KeyboardEvent) => boolean): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const here = owner.current;
      if (here === null) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target !== null) {
        if (here.contains(target) || TEXT_FIELDS.has(target.tagName) || target.isContentEditable) return;
        const dialog = target.closest('[role="dialog"]');
        if (dialog !== null && !dialog.contains(here)) return;
      }
      if (here.closest("[inert]") !== null) return; // a picture of a question (the admin's review list, UX3) takes no keys
      if (document.querySelector(`[${TYPE_ANYWHERE}]:not([inert] *)`) !== here) return;
      if (handle(event)) event.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
}
