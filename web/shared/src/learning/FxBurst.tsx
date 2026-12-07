// A one-shot frame animation in the learning panel (Phase 66a): the sparkle when an answer is right and the coin
// beside a credits reward (D10.8). It plays its frames once and then draws nothing. Decoration only: hidden from
// screen readers, it never blocks a press, and with reduced motion asked for it is not drawn at all (the words already
// say the answer is right and what was won).
import { useEffect, useState } from "react";
import { assetUrl } from "../assets";

/** How long each frame shows: eight frames in about half a second. */
export const FX_FRAME_MS = 70;

function reducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

export function FxBurst({ frames, className }: { frames: readonly string[]; className: string }) {
  const [frame, setFrame] = useState(0);
  const [still] = useState(reducedMotion);
  useEffect(() => {
    if (still) return undefined;
    const timer = window.setInterval(() => setFrame((f) => f + 1), FX_FRAME_MS);
    return () => window.clearInterval(timer);
  }, [still]);
  const src = frames[frame];
  if (still || src === undefined) return null;
  return <img className={`lp-fx ${className}`} src={assetUrl(src)} alt="" aria-hidden="true" data-testid="lp-fx" />;
}
