// @vitest-environment jsdom
// A made astronaut in the shop (Stage AS, AS2): its card comes from the run's asset manifest (Nova's card until the
// manifest has one, or when the file fails), its initial chooses it, and it is placed like any class.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { bindManifest, parseManifest, REPO_ART, type ArtBinding } from "@scd/shared/manifest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ArtContext } from "../battlefield/bridgeContext";
import { useHud } from "../battlefield/useBridge";
import type { GameBridge } from "../game/GameBridge";
import { BattlefieldControls } from "./BattlefieldControls";
import { bridgeWith } from "./testing";

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    disconnect(): void {}
    unobserve(): void {}
  } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

const CARD = `/pictures/v1/lib-${"c".repeat(32)}.png`;
const m1 = JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "..", "..", "game-data", "asset-manifest", "m1.json"), "utf8")) as { assets: Record<string, unknown> };
const withCard = bindManifest(parseManifest({ ...m1, version: "m2", assets: { ...m1.assets, "astronaut-gizmo-card": { frames: [CARD], anchor: [0.5, 0.5], size: [128, 128] } } }));

function Controls({ bridge, art }: { bridge: GameBridge; art: ArtBinding }) {
  const hud = useHud(bridge);
  return (
    <ArtContext.Provider value={art}>
      <div className="bf-stage">
        <canvas />
        <BattlefieldControls bridge={bridge} hud={hud} active />
      </div>
    </ArtContext.Provider>
  );
}

const gizmoCard = (): HTMLImageElement => screen.getByRole("button", { name: /^Gizmo/ }).querySelector("img") as HTMLImageElement;

describe("a made astronaut in the shop", () => {
  it("shows its card from the manifest; the six keep theirs", () => {
    render(<Controls bridge={bridgeWith(500, {}, true)} art={withCard} />);
    expect(gizmoCard().getAttribute("src")).toBe(CARD);
    expect(screen.getByRole("button", { name: /^Juno/ }).querySelector("img")?.getAttribute("src")).toBe("/assets/ui/juno-card.png");
  });

  it("shows Nova's card before the manifest has one, and when its file fails", () => {
    render(<Controls bridge={bridgeWith(500, {}, true)} art={REPO_ART} />);
    expect(gizmoCard().getAttribute("src")).toBe("/assets/ui/nova-card.png");
    cleanup();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Controls bridge={bridgeWith(500, {}, true)} art={withCard} />);
    act(() => void fireEvent.error(gizmoCard()));
    expect(gizmoCard().getAttribute("src")).toBe("/assets/ui/nova-card.png");
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/^art missing: astronaut-gizmo-card/u));
    error.mockRestore();
  });

  it("G chooses it by its initial, and it is placed like any class", () => {
    const bridge = bridgeWith(500, {}, true);
    render(<Controls bridge={bridge} art={withCard} />);
    act(() => void fireEvent.keyDown(document, { key: "g" }));
    expect(bridge.armed).toBe("gizmo");
    act(() => (document.activeElement as HTMLElement).click());
    expect(bridge.battle?.towers.map((t) => t.classId)).toEqual(["gizmo"]);
  });
});
