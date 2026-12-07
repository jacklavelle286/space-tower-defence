// The admin bundles every file the shared learning panel draws (Phase 66a), so its preview never shows a broken image.
import { assetUrl } from "@scd/shared/assets";
import { PANEL_ART } from "@scd/shared/learning";
import { describe, expect, it } from "vitest";
import { missingPanelArt, PANEL_ART_URLS, registerPanelArt } from "./panelArt";

describe("panel art in the admin", () => {
  it("bundles every file the panel names", () => {
    expect(PANEL_ART.length).toBe(25); // 4 Play states, Read it to me, 4 marks, 2 x 8 frames;
    expect(missingPanelArt()).toEqual([]);
  });

  it("registers them, so assetUrl gives the bundled copy", () => {
    registerPanelArt();
    const tick = "/assets/ui/icon-tick.svg";
    expect(assetUrl(tick)).toBe(PANEL_ART_URLS[tick]);
  });
});
