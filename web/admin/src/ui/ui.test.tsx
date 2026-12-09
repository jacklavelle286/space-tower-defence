// @vitest-environment jsdom
// UX1's shared pieces (ADR-0063): a disabled button says why, a toast shows and goes, and a link away from changes that
// are not saved asks first.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageHeader } from "./PageHeader";
import { clearToasts, currentToasts, toast, Toasts, TOAST_MS } from "./toast";
import { LeaveGuard, hasUnsaved, useUnsavedGuard } from "./unsaved";
import { WhyButton } from "./WhyButton";

afterEach(() => {
  cleanup();
  clearToasts();
  vi.useRealTimers();
  window.location.hash = "";
});

describe("PageHeader", () => {
  it("is the page's one h1, with what the page is for, a way back and its main action", () => {
    render(<PageHeader title="Maps" intro="Each map is its own adventure." back={{ href: "#levels", label: "Maps" }} actions={<button type="button">New map</button>} />);
    expect(screen.getByRole("heading", { level: 1, name: "Maps" })).toBeTruthy();
    expect(screen.getByText("Each map is its own adventure.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "← Maps" }).getAttribute("href")).toBe("#levels");
    expect(screen.getByRole("button", { name: "New map" })).toBeTruthy();
  });
});

describe("WhyButton", () => {
  it("is off and says why, linked for screen readers", () => {
    render(
      <WhyButton type="button" why="Save the draft first.">
        Publish
      </WhyButton>,
    );
    const button = screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    const reason = screen.getByText("Save the draft first.");
    expect(button.getAttribute("aria-describedby")).toBe(reason.id);
  });

  it("is on with no reason, and busy still turns it off without one", () => {
    const { rerender } = render(
      <WhyButton type="button" why={null}>
        Publish
      </WhyButton>,
    );
    const button = screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(button.getAttribute("aria-describedby")).toBeNull();
    rerender(
      <WhyButton type="button" why={null} disabled>
        Publish
      </WhyButton>,
    );
    expect(button.disabled).toBe(true);
    expect(document.querySelector(".why")).toBeNull();
  });
});

describe("toasts", () => {
  beforeEach(() => vi.useFakeTimers());

  it("shows a message in a status region, once for a double click, and lets it go after a while", () => {
    render(<Toasts />);
    act(() => {
      toast("Saved.");
      toast("Saved.");
    });
    expect(screen.getByRole("status").textContent).toContain("Saved.");
    expect(currentToasts()).toHaveLength(1);
    act(() => void vi.advanceTimersByTime(TOAST_MS));
    expect(currentToasts()).toHaveLength(0);
  });

  it("stays while the pointer is on it, and × dismisses it", () => {
    render(<Toasts />);
    act(() => toast("Published as g3."));
    const message = screen.getByText("Published as g3.").parentElement!;
    fireEvent.mouseEnter(message);
    act(() => void vi.advanceTimersByTime(TOAST_MS * 2));
    expect(currentToasts()).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss this message" }));
    expect(currentToasts()).toHaveLength(0);
  });

  it("keeps the last three", () => {
    act(() => ["a", "b", "c", "d"].forEach(toast));
    expect(currentToasts().map((t) => t.text)).toEqual(["b", "c", "d"]);
  });
});

function Form() {
  const [text, setText] = useState("");
  useUnsavedGuard(text !== "");
  return <input aria-label="Name" value={text} onChange={(e) => setText(e.target.value)} />;
}

function Page() {
  return (
    <LeaveGuard>
      <a href="#maps">Maps</a>
      <Form />
    </LeaveGuard>
  );
}

describe("leaving with changes not saved", () => {
  it("does not ask while nothing has changed", () => {
    render(<Page />);
    expect(hasUnsaved()).toBe(false);
    fireEvent.click(screen.getByRole("link", { name: "Maps" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks first; Stay keeps the page and the focus goes back to the link", () => {
    render(<Page />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Zorp" } });
    expect(hasUnsaved()).toBe(true);
    const link = screen.getByRole("link", { name: "Maps" });
    link.focus();
    fireEvent.click(link);
    const dialog = screen.getByRole("dialog", { name: "Leave without saving?" });
    expect(document.activeElement?.textContent).toBe("Stay on this page");
    fireEvent.click(screen.getByRole("button", { name: "Stay on this page" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(dialog.isConnected).toBe(false);
    expect(window.location.hash).toBe("");
    expect(document.activeElement).toBe(link);
  });

  it("Leave without saving goes where the link points", () => {
    render(<Page />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Zorp" } });
    fireEvent.click(screen.getByRole("link", { name: "Maps" }));
    fireEvent.click(screen.getByRole("button", { name: "Leave without saving" }));
    expect(window.location.hash).toBe("#maps");
  });

  it("closing the tab asks too, and stops asking once the form is gone", () => {
    const { unmount } = render(<Page />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Zorp" } });
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    unmount();
    expect(hasUnsaved()).toBe(false);
  });
});
