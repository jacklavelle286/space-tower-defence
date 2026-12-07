// @vitest-environment jsdom
// The one-shot feedback animation (Phase 66a): plays each frame once, then draws nothing; not drawn with reduced motion.
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FX_FRAME_MS, FxBurst } from "./FxBurst";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const FRAMES = ["/a.png", "/b.png", "/c.png"];

describe("FxBurst", () => {
  it("shows each frame in turn, then nothing", () => {
    vi.useFakeTimers();
    render(<FxBurst frames={FRAMES} className="x" />);
    const src = () => screen.queryByTestId("lp-fx")?.getAttribute("src") ?? null;
    expect(src()).toBe("/a.png");
    act(() => vi.advanceTimersByTime(FX_FRAME_MS));
    expect(src()).toBe("/b.png");
    act(() => vi.advanceTimersByTime(FX_FRAME_MS));
    expect(src()).toBe("/c.png");
    act(() => vi.advanceTimersByTime(FX_FRAME_MS));
    expect(src()).toBeNull();
  });

  it("is hidden from screen readers", () => {
    render(<FxBurst frames={FRAMES} className="x" />);
    const img = screen.getByTestId("lp-fx");
    expect(img.getAttribute("alt")).toBe("");
    expect(img.getAttribute("aria-hidden")).toBe("true");
  });

  it("is not drawn when reduced motion is asked for", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce") }));
    render(<FxBurst frames={FRAMES} className="x" />);
    expect(screen.queryByTestId("lp-fx")).toBeNull();
  });
});
