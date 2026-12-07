// The class effects (Phase 65c, D10.4): which shot plays which effect, and how big the ground rings are.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compileBattleConfig, parsePlanet, parseRuleset, type ClassStats } from "@scd/game-core";
import { TILE_PX } from "@scd/shared/map";
import { describe, expect, it } from "vitest";
import { AFTER_M1_ART, ART } from "./assets";
import { BEACON_ACROSS, beaconAcross, COMET_TARGET_SWAP_MS, cometTargetFrame, cometTargetSize, frostSize, GADGET, groundRing, radiusPx, shotLook } from "./effects";
import { powerIconPath } from "../hud/PowersTray";

const GAME_DATA = join(import.meta.dirname, "..", "..", "..", "..", "game-data");
const readJson = (path: string): unknown => JSON.parse(readFileSync(join(GAME_DATA, path), "utf8"));
const ruleset = parseRuleset(readJson("ruleset/r4.json"));
const config = compileBattleConfig(ruleset, parsePlanet(readJson("campaign/luna-1-c2.json"), ruleset), "campaign");
const cls = (id: string): ClassStats => {
  const c = config.classes[id];
  if (c === undefined) throw new Error(id);
  return c;
};

describe("shot looks", () => {
  it("Nova and Orion draw a beam from their gadget; Nova's grows with her level", () => {
    expect(shotLook("nova", cls("nova"), 3)).toEqual({ kind: "beam", art: ART.novaBeam3, from: GADGET.nova });
    expect(shotLook("orion", cls("orion"), 1)).toEqual({ kind: "beam", art: AFTER_M1_ART.orionShot, from: GADGET.orion });
  });

  it("Pip's frost: a ring only at level 3, the slow radius (1 tile) each way", () => {
    expect(shotLook("pip", cls("pip"), 1)).toEqual({ kind: "frost", ringAcross: null });
    expect(shotLook("pip", cls("pip"), 3)).toEqual({ kind: "frost", ringAcross: 2 * TILE_PX });
  });

  it("Juno's comet and a blast ring the splash radius each way, its art by level", () => {
    const l1 = shotLook("juno", cls("juno"), 1);
    const l3 = shotLook("juno", cls("juno"), 3);
    expect(l1?.kind === "comet" && [l1.blast, l1.blastAcross]).toEqual([AFTER_M1_ART.junoBlast1, 2 * TILE_PX]);
    expect(l3?.kind === "comet" && l3.blast).toBe(AFTER_M1_ART.junoBlast3);
    expect(l3?.kind === "comet" && l3.blastAcross).toBeCloseTo(2 * 1.4 * TILE_PX, 6);
  });

  it("Mira and Sol never shoot; a class with no twin shows nothing", () => {
    expect(shotLook("mira", cls("mira"), 1)).toBeNull();
    expect(shotLook("sol", cls("sol"), 1)).toBeNull();
    expect(shotLook(null, cls("nova"), 1)).toBeNull();
  });

  it("a made astronaut looks like its twin (ADR-0059 decision 6)", () => {
    expect(shotLook("juno", cls("juno"), 2)?.kind).toBe("comet"); // its own levels, its twin's look
  });
});

describe("sizes", () => {
  it("Sol's beacon is 2.5 tiles round Sol; only a class that boosts has one", () => {
    expect(beaconAcross(cls("sol"), 3)).toBe(BEACON_ACROSS);
    expect(beaconAcross(cls("nova"), 1)).toBeNull();
  });

  it("ground rings are squashed to 4:3; the icicles are half the alien's width; radii convert to pixels", () => {
    expect(groundRing(192)).toEqual([192, 144]);
    expect(frostSize(128)).toEqual([64, 64]);
    expect(radiusPx(60_000 * 60_000)).toBe(TILE_PX);
  });
});

describe("the meteor powers' art (Phase 65f, D10.7)", () => {
  it("the aiming ring swaps its two frames slowly, and is drawn the burst's width each way", () => {
    expect([0, COMET_TARGET_SWAP_MS - 1, COMET_TARGET_SWAP_MS, 2 * COMET_TARGET_SWAP_MS].map(cometTargetFrame)).toEqual([1, 1, 2, 1]);
    expect(COMET_TARGET_SWAP_MS).toBeGreaterThanOrEqual(333); // at most 3 swaps a second: never a flash
    expect(cometTargetSize(1.5 * TILE_PX)).toEqual([3 * TILE_PX, 3 * TILE_PX]);
    expect(AFTER_M1_ART.cometTarget.frames).toBe(2);
  });

  it("the tray shows a power's faded used icon when none is left", () => {
    expect(powerIconPath("comet-burst", 2)).toBe("/assets/common/power-comet-burst-icon.png");
    expect(powerIconPath("comet-burst", 0)).toBe("/assets/common/power-comet-burst-icon-used.png");
    for (const id of ["frost-pulse", "comet-burst", "colony-shield"]) {
      const file = join(import.meta.dirname, "..", "..", "public", powerIconPath(id, 0));
      expect(readFileSync(file).length, file).toBeGreaterThan(0);
    }
  });
});
