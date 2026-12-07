// @vitest-environment jsdom
// Phase 68: a closing dialog gives the focus back (ReturnFocus), and Esc takes a dialog's safe choice (escapeOrTrap).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { escapeOrTrap, ReturnFocus } from "./focusTrap";

afterEach(cleanup);

function Page({ next }: { next?: boolean }) {
  const [open, setOpen] = useState(false);
  const [moved, setMoved] = useState(false);
  return (
    <StrictMode>
      {moved ? (
        <button key="next" type="button" autoFocus>
          Next screen
        </button>
      ) : (
        <button key="play" type="button" onClick={() => setOpen(true)}>
          Play
        </button>
      )}
      <button type="button">Other</button>
      {open ? (
        <div role="dialog" aria-modal="true" aria-label="How hard?" onKeyDown={escapeOrTrap(() => setOpen(false))}>
          <ReturnFocus />
          <button type="button" autoFocus onClick={() => (next === true ? (setOpen(false), setMoved(true)) : setOpen(false))}>
            Easy
          </button>
          <button type="button" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      ) : null}
    </StrictMode>
  );
}

const focusedName = () => (document.activeElement as HTMLElement | null)?.textContent;

describe("ReturnFocus", () => {
  it("leaves the dialog's own first control focused while it is open, StrictMode included", () => {
    render(<Page />);
    screen.getByText("Play").focus();
    fireEvent.click(screen.getByText("Play"));
    expect(focusedName()).toBe("Easy");
  });

  it("puts the focus back on the opener when the dialog closes", () => {
    render(<Page />);
    screen.getByText("Play").focus();
    fireEvent.click(screen.getByText("Play"));
    screen.getByText("Cancel").focus();
    fireEvent.click(screen.getByText("Cancel"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(focusedName()).toBe("Play");
  });

  it("does not take the focus from a screen that focused its own control, or look for an opener that has gone", () => {
    render(<Page next />);
    screen.getByText("Play").focus();
    fireEvent.click(screen.getByText("Play"));
    fireEvent.click(screen.getByText("Easy"));
    expect(focusedName()).toBe("Next screen");
  });
});

describe("escapeOrTrap", () => {
  it("Esc takes the safe choice and goes no further; other keys are left alone", () => {
    const outside = vi.fn();
    document.addEventListener("keydown", outside);
    render(<Page />);
    screen.getByText("Play").focus();
    fireEvent.click(screen.getByText("Play"));
    fireEvent.keyDown(screen.getByText("Easy"), { key: "a" });
    expect(screen.queryByRole("dialog")).not.toBeNull();
    act(() => {
      fireEvent.keyDown(screen.getByText("Easy"), { key: "Escape" });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(focusedName()).toBe("Play");
    expect(outside).toHaveBeenCalledTimes(1); // the "a", not the Esc
    document.removeEventListener("keydown", outside);
  });

  it("keeps Tab inside: Tab from the last control goes to the first", () => {
    render(<Page />);
    fireEvent.click(screen.getByText("Play"));
    screen.getByText("Cancel").focus();
    fireEvent.keyDown(screen.getByText("Cancel"), { key: "Tab" });
    expect(focusedName()).toBe("Easy");
  });
});
