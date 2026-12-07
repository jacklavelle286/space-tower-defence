// The learning panel's drawn art in the admin (Phase 66a). The shared panel names its icons and feedback frames by
// their player paths (/assets/ui/...) and loads them through assetUrl. The admin site has no copy of the player's
// public folder, so Vite bundles these files (content-hashed), and registerPanelArt registers them under those paths.
// The panel's one admin user, PreviewSolve, calls it when its module loads, before a panel is drawn.
import { setAssetUrls } from "@scd/shared/assets";
import { PANEL_ART } from "@scd/shared/learning";

const FILES = import.meta.glob<string>("../../player/public/assets/ui/{icon-sound-*,icon-tick,icon-tried,icon-try-*,fx-correct-sparkle-*,fx-reward-credits-*}.{svg,png}", {
  eager: true,
  query: "?url",
  import: "default",
});

/** Plain player path -> bundled URL, for every file the panel draws. */
export const PANEL_ART_URLS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(FILES).map(([path, url]) => [`/assets/ui/${path.slice(path.lastIndexOf("/") + 1)}`, url]),
);

/** Makes assetUrl give the bundled copy of each file the panel draws. */
export function registerPanelArt(): void {
  setAssetUrls(PANEL_ART_URLS);
}

/** Paths the panel draws that were not bundled (assets test: none). */
export const missingPanelArt = (): string[] => PANEL_ART.filter((path) => !Object.hasOwn(PANEL_ART_URLS, path));
