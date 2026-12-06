// The boss bar (Phase 65e, D10.6: "the boss health bar and phase name are DOM, not bitmap"). In the HUD row while a
// boss is on the route: its name and phase name (C7), its health, with a tick where each later phase begins, so a
// child sees how near the next change is, and its bubble layers as bubbles, not a number (C7 Queen Bubbla: "a
// counter of layers floats above"). The phase change itself is still read from the boss's shape and motion on the
// battlefield (C7); this bar only adds to it.
import type { BossHud } from "../game/GameBridge";

/** At most this many bubbles drawn; more show as the last one with a plus (no boss has more than 10, C7). */
export const MAX_BUBBLES = 10;

export function BossBar({ boss }: { boss: BossHud }) {
  const shown = Math.min(boss.bubbles, MAX_BUBBLES);
  return (
    <div className="bf-boss" data-phase={boss.phase}>
      <div className="bf-boss-names">
        <span className="bf-boss-name">{boss.name}</span>
        {boss.phaseName !== "" && <span className="bf-boss-phase">{boss.phaseName}</span>}
      </div>
      <div className="bf-boss-row">
        <div
          className="bf-boss-health"
          role="meter"
          aria-label={`${boss.name}'s health`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={boss.healthPct}
        >
          <div className="bf-boss-fill" style={{ width: `${boss.healthPct}%` }} />
          {boss.thresholds.map((pct) => (
            <span key={pct} className="bf-boss-tick" style={{ left: `${pct}%` }} />
          ))}
        </div>
        {shown > 0 && (
          <span className="bf-boss-bubbles" role="img" aria-label={`${boss.bubbles} bubble layers`}>
            {Array.from({ length: shown }, (_, i) => (
              <span key={i} className="bf-boss-bubble" />
            ))}
            {boss.bubbles > MAX_BUBBLES && <span className="bf-boss-more">+</span>}
          </span>
        )}
      </div>
    </div>
  );
}
