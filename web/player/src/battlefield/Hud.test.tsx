// @vitest-environment jsdom
// The HUD's Ready button (bug 2026-12-05): a game left mid-wave and opened again is IN_WAVE with its battle being
// prepared again, and must offer Ready, as a game in BUILD does.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GameBridge, HudState } from "../game/GameBridge";
import { Hud } from "./Hud";

afterEach(cleanup);

function hud(change: Partial<HudState>): HudState {
  return {
    credits: 100, health: 20, maxHealth: 20, shield: 0, wave: 3, finalWave: 50, runStatus: "IN_PROGRESS",
    runPhase: "BUILD", battle: "PREP", aliensLeft: 0, speed: 1, paused: false, highestCompletedWave: 2, powers: {},
    armed: null, aiming: null, announcing: null, shop: [], boss: null, ...change,
  };
}

describe("Ready on the HUD", () => {
  it.each([
    ["BUILD", "PREP", true],
    ["IN_WAVE", "PREP", true], // reopened mid-wave: the wave starts again
    ["IN_WAVE", "IN_WAVE", false],
    ["ACTIVITY", "PREP", false],
  ] as const)("phase %s, battle %s: Ready shown %s", (runPhase, battle, shown) => {
    const startWave = vi.fn();
    render(<Hud bridge={{ startWave } as unknown as GameBridge} hud={hud({ runPhase, battle })} />);
    const ready = screen.queryByRole("button", { name: "Ready!" });
    expect(ready !== null).toBe(shown);
    if (ready !== null) {
      fireEvent.click(ready);
      expect(startWave).toHaveBeenCalledOnce();
    }
  });
});
