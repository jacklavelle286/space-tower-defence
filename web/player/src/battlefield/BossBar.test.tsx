// @vitest-environment jsdom
// The boss bar (Phase 65e, D10.6): what the bridge reports for the boss on the route, and what the bar shows.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { BattleConfig } from "@scd/game-core";
import { bossHud, type BossHud, type GameBridge, type HudState } from "../game/GameBridge";
import { BossBar, MAX_BUBBLES } from "./BossBar";
import { Hud } from "./Hud";

afterEach(cleanup);

const phase = (fromPct: number, name: string) => ({ fromPct, name });
const config = {
  aliens: {
    blob: { name: "Moon Blob", boss: null },
    boss2: { name: "Captain Clank", boss: { phases: [phase(100, "Full plate"), phase(60, "Cracked shell"), phase(25, "Shell off")] } },
  },
} as unknown as BattleConfig;
const alien = (type: string, hp: number, maxHp: number, phaseIndex = 0, bubbles = 0) => ({ type, hp, maxHp, phase: phaseIndex, bubbles });
const battle = (...aliens: ReturnType<typeof alien>[]) => ({ aliens }) as unknown as Parameters<typeof bossHud>[1];

describe("bossHud", () => {
  it("is null with no boss on the route", () => {
    expect(bossHud(config, null)).toBeNull();
    expect(bossHud(config, battle(alien("blob", 10, 10)))).toBeNull();
  });

  it("reports the boss's name, health, phase and the later phases' starts", () => {
    expect(bossHud(config, battle(alien("blob", 10, 10), alien("boss2", 500, 1000, 1, 0)))).toEqual({
      type: "boss2",
      name: "Captain Clank",
      healthPct: 50,
      phase: 1,
      phases: 3,
      phaseName: "Cracked shell",
      thresholds: [60, 25],
      bubbles: 0,
    });
  });

  it("rounds health up, so a boss still walking never shows an empty bar", () => {
    expect(bossHud(config, battle(alien("boss2", 1, 1000)))?.healthPct).toBe(1);
    expect(bossHud(config, battle(alien("boss2", 0, 1000)))).toBeNull();
  });
});

const boss = (change: Partial<BossHud>): BossHud => ({
  type: "boss3", name: "Queen Bubbla", healthPct: 70, phase: 0, phases: 3, phaseName: "First bubble", thresholds: [66, 33], bubbles: 0,
  ...change,
});

describe("BossBar", () => {
  it("shows the name, the phase name and the health as a meter with a tick per later phase", () => {
    const { container } = render(<BossBar boss={boss({})} />);
    expect(screen.getByText("Queen Bubbla")).toBeTruthy();
    expect(screen.getByText("First bubble")).toBeTruthy();
    const meter = screen.getByRole("meter", { name: "Queen Bubbla's health" });
    expect(meter.getAttribute("aria-valuenow")).toBe("70");
    expect(container.querySelectorAll(".bf-boss-tick")).toHaveLength(2);
  });

  it("draws one bubble per layer, and a plus past the most it draws", () => {
    const { container, rerender } = render(<BossBar boss={boss({ bubbles: 8 })} />);
    expect(container.querySelectorAll(".bf-boss-bubble")).toHaveLength(8);
    expect(screen.getByRole("img", { name: "8 bubble layers" })).toBeTruthy();
    rerender(<BossBar boss={boss({ bubbles: MAX_BUBBLES + 2 })} />);
    expect(container.querySelectorAll(".bf-boss-bubble")).toHaveLength(MAX_BUBBLES);
    expect(screen.getByText("+")).toBeTruthy();
    rerender(<BossBar boss={boss({ bubbles: 0 })} />);
    expect(container.querySelector(".bf-boss-bubbles")).toBeNull();
  });

  it("is in the HUD only while a wave is being fought", () => {
    const hud = (battleState: HudState["battle"]): HudState => ({
      credits: 0, health: 20, maxHealth: 20, shield: 0, wave: 1, finalWave: 3, runStatus: "IN_PROGRESS", runPhase: "IN_WAVE",
      battle: battleState, aliensLeft: 3, speed: 1, paused: false, highestCompletedWave: 0, powers: {}, armed: null, aiming: null,
      announcing: null, shop: [], boss: boss({}),
    });
    const bridge = {} as unknown as GameBridge;
    const { rerender } = render(<Hud bridge={bridge} hud={hud("IN_WAVE")} />);
    expect(screen.queryByRole("meter")).not.toBeNull();
    rerender(<Hud bridge={bridge} hud={hud("PREP")} />);
    expect(screen.queryByRole("meter")).toBeNull();
  });
});
