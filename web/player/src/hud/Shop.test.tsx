// @vitest-environment jsdom
// The shop's drawn marks (Phase 66a): a token per astronaut a capped class may have out, and the padlock on a locked
// card.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { compileBattleConfig, parsePlanet, parseRuleset } from "@scd/game-core";
import { afterEach, describe, expect, it } from "vitest";
import type { GameBridge, HudState, ShopCard } from "../game/GameBridge";
import { CapTokens, Shop } from "./Shop";

afterEach(cleanup);

const GAME_DATA = join(import.meta.dirname, "..", "..", "..", "..", "game-data");
const readJson = (path: string): unknown => JSON.parse(readFileSync(join(GAME_DATA, path), "utf8"));
const ruleset = parseRuleset(readJson("ruleset/r1.json"));
const config = compileBattleConfig(ruleset, parsePlanet(readJson("campaign/luna-1-c1.json"), ruleset), "first-contact");
const bridge = { config, arm: () => undefined } as unknown as GameBridge;

const card = (classId: string, change: Partial<ShopCard>): ShopCard => ({
  classId, name: classId, cost: 50, unlockAfterWave: 0, state: "ok", placed: 0, deployCap: null, ...change,
});
const hud = (shop: ShopCard[]) => ({ credits: 500, armed: null, shop }) as unknown as HudState;
const srcs = (el: Element) => [...el.querySelectorAll("img")].map((img) => img.getAttribute("src"));

describe("CapTokens", () => {
  it("draws a bright token per free place and a dim one per astronaut out", () => {
    render(<CapTokens placed={1} cap={3} />);
    const tokens = screen.getByRole("img", { name: "2 of 3 left" });
    expect(srcs(tokens)).toEqual([
      "/assets/ui/icon-cap-token-available.svg",
      "/assets/ui/icon-cap-token-available.svg",
      "/assets/ui/icon-cap-token-used.svg",
    ]);
  });
});

describe("Shop", () => {
  const classId = config.waveSet.classes[0] ?? "";
  const show = (one: ShopCard) => render(<Shop bridge={bridge} hud={hud([one])} onKeys={() => undefined} />).container;

  it("shows the tokens on a card whose class has a cap", () => {
    const container = show(card(classId, { deployCap: 2, placed: 2, state: "cap" }));
    expect(screen.getByRole("img", { name: "0 of 2 left" })).toBeTruthy();
    expect(container.querySelector(".bf-shop-lock")).toBeNull();
  });

  it("shows no tokens for a class with no cap", () => {
    expect(show(card(classId, {})).querySelector(".bf-shop-tokens")).toBeNull();
  });

  it("puts the padlock on a locked card's note, and no tokens", () => {
    const container = show(card(classId, { state: "locked", unlockAfterWave: 3, deployCap: 2 }));
    expect(container.querySelector(".bf-shop-tokens")).toBeNull();
    expect(container.querySelector(".bf-shop-lock")?.closest(".bf-shop-note")?.textContent).toBe("Unlocks after wave 3");
  });
});
