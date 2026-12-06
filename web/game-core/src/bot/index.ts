// Test players for the level designer (Gate M, LD0; C17.1): the simulator's policies on the game's own simulation,
// and the balance checks built on them (LD5).
export { configTwin, deriveBlueprint, MOONBEAM_BLUEPRINT, type Blueprint } from "./board";
export { marginOf, measureWaves, type WaveMeasure } from "./margin";
export { competentPolicy, minimalPolicy, naivePolicy, nonePolicy, presetsOnlyPolicy, type CompetentOptions, type NaiveOptions } from "./policies";
export {
  betweenWaves,
  fightWave,
  learnSucceeds,
  MAX_WAVE_TICKS,
  playUpTo,
  playWaveSet,
  startingSnapshot,
  type BotRunOptions,
  type BotRunResult,
  type Policy,
  type WaveOutcome,
  type WaveRow,
} from "./runner";
export { runTrial, stressConfig, type TrialResult } from "./trial";
export {
  CHECK_TEXT,
  judgeChecks,
  LEARNING_RATES,
  NAIVE_SEEDS,
  planChecks,
  runJob,
  type CellState,
  type CheckColumn,
  type CheckFinding,
  type CheckJob,
  type CheckPolicy,
  type CheckRule,
  type JobResult,
  type WaveSetReport,
} from "./checks";
export {
  assembleChallenges,
  challengeBoards,
  makeChallenge,
  makeChallenges,
  MAX_CHALLENGES,
  planChallenges,
  type ChallengePlan,
  type ChallengeTheme,
  type MadeChallenge,
  type MadeChallenges,
  type MakeChallengesOptions,
} from "./challenges";
export { BOSS_WAVES, bossTrial, FULL_MARGIN, TRIAL_WAVE, WITHOUT_MARGIN, type BossTrialResult, type BossTrialVariant } from "./bossTrial";
