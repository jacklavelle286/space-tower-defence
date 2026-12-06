// The battlefield's GameBridge for the overlays drawn over the canvas (HUD, pad panel, activity, end screens).
// Battlefield provides it once the Phaser game exists; overlays are only rendered inside that provider.
import { createContext, useContext } from "react";
import { REPO_ART, type ArtBinding } from "@scd/shared/manifest";
import type { GameBridge } from "../game/GameBridge";

export const BridgeContext = createContext<GameBridge | null>(null);

export function useGameBridge(): GameBridge {
  const bridge = useContext(BridgeContext);
  if (bridge === null) throw new Error("useGameBridge: only inside <Battlefield>");
  return bridge;
}

/** The run's art binding (its asset manifest) for the overlays that show art, as the scene draws it: a made astronaut's
 *  shop card comes from the manifest (Stage AS, AS2). Outside a battlefield, the repo art. */
export const ArtContext = createContext<ArtBinding>(REPO_ART);
