// One play item in the shared learning panel (MG3, used by every game that shows a whole question): the item's prompt
// and instruction clips, its attempts so far and status, Check, Continue and Save and exit. Mission Flashcards, Rocket
// Countdown and Word Lab (for a question it does not play as catching) show it.
import { useClip, type ClipPlayer, type ClipRef } from "@scd/shared/audio";
import { LearningPanel, type CheckResult, type PanelAttempt, type PanelStatus } from "@scd/shared/learning";
import { useEffect, useMemo } from "react";
import { panelOfItem } from "./panelItem";
import type { PlayItem } from "./types";

export interface ItemPanelProps {
  item: PlayItem;
  /** The attempts so far, oldest first (a game may hold newer ones than the item it was given). */
  attempts: readonly PanelAttempt[];
  status: PanelStatus;
  playId: string;
  clips: ClipPlayer;
  onCheck(answer: string): Promise<CheckResult>;
  onContinue(): void;
  onLeave(): void;
}

/** A clip of an item, for the play's speech (R15's play form). */
export function itemClip(item: PlayItem, playId: string, variant: "prompt" | "instruction"): ClipRef | null {
  const clipKey = item.clips[variant];
  return clipKey ? { runId: playId, slotId: item.itemId, variant, clipKey, play: true } : null;
}

export function ItemPanel({ item, attempts, status, playId, clips, onCheck, onContinue, onLeave }: ItemPanelProps) {
  const activity = useMemo(() => panelOfItem(item), [item]);
  const prompt = useMemo(() => itemClip(item, playId, "prompt"), [item, playId]);
  const instruction = useMemo(() => itemClip(item, playId, "instruction"), [item, playId]);
  const audio = useClip(clips, prompt);
  const readToMe = useClip(clips, instruction);
  useEffect(() => () => clips.stop(), [clips]);
  if (activity === null) return null;
  return (
    <LearningPanel
      activity={activity}
      attempts={attempts}
      status={status}
      audio={audio}
      readToMe={readToMe}
      onCheck={onCheck}
      onContinue={onContinue}
      onSaveAndExit={onLeave}
    />
  );
}
