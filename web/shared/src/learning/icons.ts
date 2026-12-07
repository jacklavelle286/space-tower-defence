// The learning panel's drawn art (Phase 66a, D10.8 interface art): the Play control's states (D6.5), the tries, the
// tick on a chosen answer, the mark on a tried one, and the two feedback animations. Each is named by its plain path
// and loaded through assetUrl, like all the player's art: the player serves /assets/ui/ (content-hashed in a build),
// and the admin, which has no copy of the player's public folder, registers bundled copies of exactly these files
// (web/admin/src/panelArt.ts, which reads PANEL_ART).
import type { PlayState } from "../audio/clipPlayer";

const ui = (file: string) => `/assets/ui/${file}`;
const frames = (name: string) => Array.from({ length: 8 }, (_, i) => ui(`fx-${name}-0${i + 1}.png`));

/** The Play control's icon for each state; loading shows the spinner instead (owner ask 2026-12-06). */
export const PLAY_ICONS: Readonly<Record<Exclude<PlayState, "loading">, string>> = {
  idle: ui("icon-sound-play.svg"),
  playing: ui("icon-sound-stop.svg"),
  played: ui("icon-sound-replay.svg"),
  failed: ui("icon-sound-retry.svg"),
};

/** "Read it to me" (a step's own words read aloud) uses the small speaker, so it is not mistaken for the sound. */
export const READ_ICON = ui("icon-sound-small.svg");

export const TRY_LEFT_ICON = ui("icon-try-left.svg");
export const TRY_USED_ICON = ui("icon-try-used.svg");
export const TICK_ICON = ui("icon-tick.svg");
export const TRIED_ICON = ui("icon-tried.svg");

/** A burst of sparkles over the message when an answer is right: eight frames, played once. */
export const SPARKLE_FRAMES: readonly string[] = frames("correct-sparkle");
/** A coin flying up beside the reward line when the reward is space credits: eight frames, played once. */
export const CREDITS_FRAMES: readonly string[] = frames("reward-credits");

/** Every file above, for an app that must bundle its own copies (the admin). */
export const PANEL_ART: readonly string[] = [
  ...Object.values(PLAY_ICONS),
  READ_ICON,
  TRY_LEFT_ICON,
  TRY_USED_ICON,
  TICK_ICON,
  TRIED_ICON,
  ...SPARKLE_FRAMES,
  ...CREDITS_FRAMES,
];
