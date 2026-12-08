// What the learning panel shows for one play item (MG3), as panelActivity does for a run's slot: null when it cannot
// be shown (withdrawn, or a type or payload this player cannot show). A play pays no reward: the panel shows none.
import { toPanelActivity, type PanelActivity } from "@scd/shared/learning";
import { activityAssetUrl } from "../run/activityAssets";
import type { PlayItem } from "./types";

export function panelOfItem(item: PlayItem): PanelActivity | null {
  if (item.withdrawn) return null;
  return toPanelActivity(
    {
      slotId: item.itemId,
      ...(item.interactionType !== undefined ? { interactionType: item.interactionType } : {}),
      ...(item.prompt !== undefined ? { prompt: item.prompt } : {}),
      activityPayload: item.activityPayload,
      ...(item.answerSpecification !== undefined ? { answerSpecification: item.answerSpecification } : {}),
      ...(item.additionalSteps !== undefined ? { additionalSteps: item.additionalSteps } : {}),
      ...(item.presentation !== undefined ? { presentation: item.presentation } : {}),
      // As on a run: an item with a prompt clip needs its sound heard first [ASSUMPTION], until the item carries the flag.
      audioRequired: item.clips["prompt"] !== undefined,
      reward: { credits: 0 },
    },
    activityAssetUrl,
  );
}

/** The browser's verdict (D3): the item's accepted canonical answers, exact equality (C20.1). The server judges again. */
export function judged(item: PlayItem, answer: string): boolean {
  return (item.answerSpecification?.accepted ?? []).includes(answer);
}
