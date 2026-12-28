// A press-and-hold button (UX5, decision UD7): the action happens only once the button has been held down for
// `holdMs` (3 seconds for "For grown-ups"), by the mouse, a finger, or Space or Enter held on the keyboard. Letting go
// early does nothing. A young child is unlikely to do it by chance, and it needs no reading or sums. The button fills
// from left to right while held, and its hint says how long to hold.
import { useEffect, useRef, useState } from "react";

export const HOLD_MS = 3000;

export function HoldButton({
  label,
  hint,
  holding,
  onHeld,
  holdMs = HOLD_MS,
  now = () => performance.now(),
}: {
  readonly label: string;
  readonly hint: string;
  readonly holding: string;
  readonly onHeld: () => void;
  readonly holdMs?: number;
  /** Tests pass their own clock. */
  readonly now?: () => number;
}) {
  const [progress, setProgress] = useState(0);
  const started = useRef<number | null>(null);
  const timer = useRef<number | null>(null);

  const stop = () => {
    started.current = null;
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
    setProgress(0);
  };
  const start = () => {
    if (started.current !== null) return; // a held key repeats its keydown
    started.current = now();
    timer.current = window.setInterval(() => {
      if (started.current === null) return;
      const done = (now() - started.current) / holdMs;
      if (done >= 1) {
        stop();
        onHeld();
      } else setProgress(done);
    }, 50);
  };
  // Leaving the page mid-hold stops the clock.
  useEffect(() => {
    const running = timer;
    return () => {
      if (running.current !== null) window.clearInterval(running.current);
    };
  }, []);

  return (
    <button
      type="button"
      className="btn btn-small hold-button"
      style={{ ["--held" as string]: `${Math.round(progress * 100)}%` }}
      aria-describedby="hold-hint"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") stop();
      }}
      onBlur={stop}
      // A click (a quick press) does nothing on its own: only the hold does.
      onClick={(e) => e.preventDefault()}
    >
      <span>{label}</span>
      <span id="hold-hint" className="hold-hint">
        {progress > 0 ? holding : hint}
      </span>
    </button>
  );
}
