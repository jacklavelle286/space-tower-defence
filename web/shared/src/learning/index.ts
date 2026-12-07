// The learning panel (D6), imported as "@scd/shared/learning" so its CSS and the Andika font are bundled only by an
// app that shows it. The canonicaliser stays in the main "@scd/shared" entry too (no CSS there).
export { PANEL_COPY } from "./copy";
export {
  answerSpecOf,
  answerWords,
  CHOICE_OPTIONS,
  emptyAnswer,
  NUMBER_SELECT_LIMITS,
  numberSetValues,
  PANEL_TYPES,
  panelSteps,
  restoreAnswer,
  STEP_LIMITS,
  stepAnswerWords,
  toPanelActivity,
  type ActivitySource,
  type ArrangeActivity,
  type AssetResolver,
  type DistributeActivity,
  type MultipleChoiceActivity,
  type NumberSelectActivity,
  type PanelCue,
  type PanelStep,
  type PictureSelectActivity,
  type SortActivity,
  type StepFields,
  type TypedActivity,
} from "./activity";
export {
  LearningPanel,
  type CheckResult,
  type LearningPanelProps,
  type PanelActivity,
  type PanelAttempt,
  type PanelAudio,
  type PanelOption,
  type PanelPicture,
  type PanelStatus,
  type PanelStimulus,
} from "./LearningPanel";
export { PANEL_ART } from "./icons";
