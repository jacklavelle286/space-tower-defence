// A draft question as the child will see it (UX3, scope-ui-navigation §5.1): the child's own learning panel (the
// LearningPanel the player's run screen draws, from @scd/shared/learning), pictures included, with the right answer
// written under it in words that suit the question's type ("Right picture: a ship", "Right order: 2, 5, 9").
//
// The review list shows many at once, so each panel is a picture of the question, not something to answer: it is
// `inert` (no focus, no clicks, no typing reaches it, and screen readers skip it), and the question's words are
// given once more, for screen readers, beside it. The editor's "Preview and solve" is where a draft is answered.
import { LearningPanel, answerWords, panelSteps, type PanelActivity, type PanelStep } from "@scd/shared/learning";
import { useMemo } from "react";
import type { Definition } from "../api";
import { previewActivity } from "../editor/PreviewSolve";
import { DraftView } from "./DraftPage";

/** What the right answer is called, by the question's type (the first part's, for a two-part question). */
export function answerLabel(step: PanelStep, parts: number): string {
  if (parts > 1) return "Right answers";
  switch (step.interactionType) {
    case "MULTIPLE_CHOICE":
      return "Right answer";
    case "PICTURE_SELECT":
      return "Right picture";
    case "NUMBER_SELECT":
      return "Right number";
    case "TYPED":
      return step.mode === "WORD" ? "Right word" : "Right number";
    case "ARRANGE":
      return step.mode === "LETTERS" ? "Right spelling" : "Right order";
    case "OBJECT_MOVE":
      return step.mode === "DISTRIBUTE" ? "Right shares" : "Right sorting";
    case "PUNCTUATE":
      return "Right sentence";
  }
}

/** "Right picture: a ship", or null when the panel cannot show the draft. */
export function rightAnswer(activity: PanelActivity): { label: string; words: string } | null {
  const steps = panelSteps(activity);
  const first = steps[0];
  if (first === undefined) return null;
  return { label: answerLabel(first, steps.length), words: answerWords(activity) };
}

const nothing = async () => ({ kind: "recorded" as const });

export function ChildView({ draft }: { readonly draft: Definition }) {
  const activity = useMemo(() => previewActivity(draft), [draft]);
  if (activity === null) {
    return (
      <div className="review-child">
        <DraftView draft={draft} />
        <p className="muted">The child's panel cannot show this draft yet. Open it and validate it to see what is missing.</p>
      </div>
    );
  }
  const right = rightAnswer(activity);
  return (
    <figure className="review-child">
      <p className="visually-hidden">The question: {activity.prompt}</p>
      <div className="preview-stage review-stage" inert>
        {/* No sound here: a phonics question's sound is played in the editor's Preview and solve. */}
        <LearningPanel activity={{ ...activity, audioRequired: false }} attempts={[]} status="UNRESOLVED" onCheck={nothing} onContinue={() => undefined} />
      </div>
      {right !== null && (
        <figcaption>
          {right.label}: <strong className="lp-reading">{right.words}</strong>
        </figcaption>
      )}
    </figure>
  );
}
