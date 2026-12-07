// When the battlefield plays its two quieter sounds (Phase 66b, D10.10). Until 66b both were made but never played.
//
// sfx-click: a shop card or a pad newly chosen, by pointer or key (D10.10 "interface feedback"). Read from what the
// bridge holds, so every way of choosing clicks the same. Putting a card or pad down is silent, and so is a card
// dropped on a pad: that pad is never "chosen" (the place sound plays instead).
//
// sfx-sol: Sol never fires (C5.6), so it has no shot to sound with. It plays once a wave, on the first beacon pulse
// after the wave-start chime: once a wave rather than every pulse (one every 2.4 s, from each Sol, would be a drone).

export interface Choice {
  /** The shop card chosen (a class id), or null. */
  readonly armed: string | null;
  /** The pad chosen, or null. */
  readonly pad: string | null;
}

/** True when the change from `before` to `after` chose a card or a pad: sfx-click. */
export function choiceClicks(before: Choice, after: Choice): boolean {
  return (after.armed !== null && after.armed !== before.armed) || (after.pad !== null && after.pad !== before.pad);
}

/** Sol's sound waits at least this long after a wave starts (scene ms), so it never sounds over the wave-start chime. */
export const SOL_SOUND_AFTER_MS = 600;
