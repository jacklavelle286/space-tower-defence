// Saving an AI draft as an ordinary activity draft (YG3): the subject's next free ID, R23 to create it from the
// identity fields, then R25 with the whole definition. R23 is idempotent on the ID, so an ID someone took since the
// list was read comes back as their activity: as in New activity, that answer is recognised (not a blank draft with
// this title) and the next number is tried, never written over.
import { TOPICS, type Topic } from "@scd/shared";
import type { AdminApi, Definition } from "../api";
import { nextActivityId } from "../editor/identity";
import { ID_TRIES } from "../editor/NewActivity";

/** How often the drafting pages ask R64 while a job runs, and the most drafts one job asks for. */
export const POLL_MS = 3000;
export const MAX_DRAFTS = 5;

/** The topics of one band, in registry order. */
export function topicsFor(band: number): Topic[] {
  return TOPICS.filter((t) => t.ages.includes(band));
}

/** Saves `draft` and returns its new activity ID. `taken` is every ID known to be used; the new one and any found
 *  taken on the way are added to it. Throws when every try is taken or a request fails. */
export async function saveDraft(api: Pick<AdminApi, "createActivity" | "saveActivity">, draft: Definition, taken: string[]): Promise<string> {
  const subject = String(draft.subject);
  const title = String(draft.title);
  for (let attempt = 0; attempt < ID_TRIES; attempt += 1) {
    const activityId = nextActivityId(subject, taken);
    taken.push(activityId);
    const created = await api.createActivity({
      activityId,
      title,
      subject,
      topicId: String(draft.topicId),
      rewardCategory: String(draft.rewardCategory),
      interactionType: String(draft.interactionType),
      authoringMode: "FIXED",
      minAge: Number(draft.minAge),
      maxAge: Number(draft.maxAge),
    });
    const fresh = created.draft.draftRevision === 0 && created.draft.definition.activityPayload === undefined && created.draft.definition.title === title;
    if (!fresh) continue; // someone else's activity: try the next number
    await api.saveActivity(activityId, { draftRevision: 0, definition: { ...draft, activityId } });
    return activityId;
  }
  throw new Error(`${ID_TRIES} question IDs in a row were already taken. Reload the page and try again.`);
}
