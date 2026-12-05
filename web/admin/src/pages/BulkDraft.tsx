// "Draft a whole year" (YG3, owner 2026-11-30: "bulk make them for all categories in one go then review them all
// after the fact"). One press drafts every ticked topic of a school year: this page starts the jobs two at a time
// (the picture queue runs two at once and drops a job that waits longer than 15 minutes, so they cannot all be sent
// at once), follows each (R64), and saves every draft that passed the checks straight away as an unpublished
// activity draft (draftSave.ts). The owner reviews them afterwards in Activities, opens each, and publishes the good
// ones. The tab has to stay open while it runs; the run is kept in this browser, so after a reload, a closed tab or
// the daily limit, Resume carries on where it stopped.
import { bandName, topicById, type Topic } from "@scd/shared";
import { useEffect, useRef, useState } from "react";
import { ApiError, describeError, type AdminApi } from "../api";
import { subjectName } from "../editor/identity";
import { hrefOf } from "../routes";
import { MAX_DRAFTS, POLL_MS, saveDraft, topicsFor } from "./draftSave";

export const IN_FLIGHT = 2;
const STORE_KEY = "scd-admin-bulk-draft";

type DraftType = "MULTIPLE_CHOICE" | "TYPED";
type RunState = "waiting" | "running" | "saving" | "done" | "failed";

export type TopicRun = {
  readonly topicId: string;
  readonly type: DraftType;
  state: RunState;
  jobId?: string;
  saved: string[];
  savedIndexes: number[];
  rejected: number;
  error?: string;
};

export type Batch = { band: number; perTopic: number; runs: TopicRun[] };

/** A topic whose questions depend on hearing a sound (C19 Audio "Required..."): an AI draft is text only, so these
 *  start unticked and are better written by hand with a clip. */
export function needsSound(topic: Topic): boolean {
  return topic.audio.startsWith("Required");
}

/** The years a whole-year run can draft: Reception (band 5) to Year 5 (band 10). */
export const BULK_BANDS = [5, 6, 7, 8, 9, 10] as const;

const defaultSkips = (band: number) => new Set(topicsFor(band).filter(needsSound).map((t) => t.topicId));

/** Multiple choice works for every kind of topic; typed only where the topic is not marked for multiple choice. */
export function bestType(topic: Topic): DraftType {
  return topic.types.includes("MC") || !topic.types.includes("TY") ? "MULTIPLE_CHOICE" : "TYPED";
}

function load(): Batch | null {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    return raw === null ? null : (JSON.parse(raw) as Batch);
  } catch {
    return null;
  }
}

function keep(batch: Batch | null): void {
  try {
    if (batch === null) window.localStorage.removeItem(STORE_KEY);
    else window.localStorage.setItem(STORE_KEY, JSON.stringify(batch));
  } catch {
    // No storage here (a private window): the run still works, it just cannot be resumed after a reload.
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Props = { readonly api: AdminApi; readonly newJobId?: () => string; readonly pollMs?: number };

export function BulkDraft({ api, newJobId = () => crypto.randomUUID(), pollMs = POLL_MS }: Props) {
  const [band, setBand] = useState(9);
  const [perTopic, setPerTopic] = useState(3);
  const topics = topicsFor(band);
  const [skipped, setSkipped] = useState<Set<string>>(() => defaultSkips(9));
  const [batch, setBatch] = useState<Batch | null>(load);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const stop = useRef(false);
  const live = useRef<Batch | null>(batch);

  useEffect(() => () => {
    stop.current = true; // leaving the page stops starting new jobs; running ones finish on the server
  }, []);

  const update = (topicId: string, change: Partial<TopicRun>) => {
    const current = live.current;
    if (current === null) return;
    const next: Batch = { ...current, runs: current.runs.map((r) => (r.topicId === topicId ? { ...r, ...change } : r)) };
    live.current = next;
    keep(next);
    setBatch(next);
  };

  const runOne = async (run: TopicRun, settings: Batch, taken: string[]): Promise<"ok" | "cap"> => {
    let jobId = run.jobId;
    if (jobId === undefined) {
      jobId = newJobId();
      try {
        await api.startDraftJob({ jobId, topicId: run.topicId, band: settings.band, interactionType: run.type, count: settings.perTopic });
      } catch (error) {
        if (error instanceof ApiError && error.code === "PICTURE_CAP_REACHED") return "cap";
        update(run.topicId, { state: "failed", error: describeError(error) });
        return "ok";
      }
      update(run.topicId, { state: "running", jobId });
    }
    for (;;) {
      if (stop.current) return "ok";
      let job;
      try {
        job = await api.getDraftJob(jobId);
      } catch {
        await sleep(pollMs); // asked again: the job carries on without this page
        continue;
      }
      if (job.state === "FAILED") {
        update(run.topicId, { state: "failed", error: job.message ?? job.error });
        return "ok";
      }
      if (job.state === "READY") {
        update(run.topicId, { state: "saving", rejected: job.rejected.length });
        const saved = [...run.saved];
        const indexes = [...run.savedIndexes];
        for (const [index, draft] of job.drafts.entries()) {
          if (indexes.includes(index)) continue; // saved before a reload
          try {
            saved.push(await saveDraft(api, draft, taken));
            indexes.push(index);
            update(run.topicId, { saved: [...saved], savedIndexes: [...indexes] });
          } catch (error) {
            update(run.topicId, { state: "failed", error: `Saving: ${describeError(error)}`, saved, savedIndexes: indexes });
            return "ok";
          }
        }
        update(run.topicId, { state: "done" });
        return "ok";
      }
      await sleep(pollMs);
    }
  };

  const go = async (settings: Batch) => {
    setRunning(true);
    setMessage(null);
    stop.current = false;
    live.current = settings;
    keep(settings);
    setBatch(settings);
    let taken: string[];
    try {
      taken = (await api.listActivities()).items.map((item) => item.activityId);
    } catch (error) {
      setMessage(`The activity list did not load, so drafts cannot be given IDs. ${describeError(error)}`);
      setRunning(false);
      return;
    }
    const pending = settings.runs.filter((r) => r.state === "waiting" || r.state === "running" || r.state === "saving");
    let capped = false;
    const worker = async () => {
      for (;;) {
        if (stop.current || capped) return;
        const run = pending.shift();
        if (run === undefined) return;
        const latest = live.current?.runs.find((r) => r.topicId === run.topicId) ?? run;
        if ((await runOne(latest, settings, taken)) === "cap") {
          capped = true;
          setMessage("The daily drawing limit is reached. Press Resume tomorrow to draft the topics left.");
        }
      }
    };
    await Promise.all(Array.from({ length: IN_FLIGHT }, worker));
    setRunning(false);
  };

  const start = () => {
    const runs: TopicRun[] = topics
      .filter((t) => !skipped.has(t.topicId))
      .map((t) => ({ topicId: t.topicId, type: bestType(t), state: "waiting", saved: [], savedIndexes: [], rejected: 0 }));
    void go({ band, perTopic, runs });
  };

  const unfinished = batch?.runs.some((r) => r.state !== "done" && r.state !== "failed") ?? false;
  const savedCount = batch?.runs.reduce((n, r) => n + r.saved.length, 0) ?? 0;
  const chosen = topics.filter((t) => !skipped.has(t.topicId));

  return (
    <section aria-labelledby="bulk-heading">
      <h3 id="bulk-heading">Draft a whole year</h3>
      <p className="muted">
        Drafts every ticked topic, {IN_FLIGHT} at a time, and saves each draft that passes the checks as an unpublished activity. Keep this tab
        open while it runs (it can take an hour or more); review the drafts afterwards in Activities. Each topic takes one place in the daily
        drawing limit.
      </p>
      {batch === null || !unfinished ? (
        <fieldset disabled={running}>
          <legend>What to draft</legend>
          <div className="grid">
            <span className="field">
              <label htmlFor="bulk-band">Whole year to draft</label>
              <select
                id="bulk-band"
                value={band}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setBand(next);
                  setSkipped(defaultSkips(next));
                }}
              >
                {BULK_BANDS.map((b) => (
                  <option key={b} value={b}>
                    {bandName(b)}
                  </option>
                ))}
              </select>
            </span>
            <span className="field">
              <label htmlFor="bulk-per-topic">Questions per topic</label>
              <select id="bulk-per-topic" value={perTopic} onChange={(e) => setPerTopic(Number(e.target.value))}>
                {Array.from({ length: MAX_DRAFTS }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </span>
          </div>
          <details>
            <summary>
              Topics: {chosen.length} of {topics.length} ticked
            </summary>
            {[...new Set(topics.map((t) => t.subject))].map((subject) => (
              <fieldset key={subject}>
                <legend>{subjectName(subject)}</legend>
                {topics
                  .filter((t) => t.subject === subject)
                  .map((t) => (
                    <label key={t.topicId} className="check">
                      <input
                        type="checkbox"
                        checked={!skipped.has(t.topicId)}
                        onChange={(e) => {
                          const next = new Set(skipped);
                          if (e.target.checked) next.delete(t.topicId);
                          else next.add(t.topicId);
                          setSkipped(next);
                        }}
                      />{" "}
                      {t.title}
                      {needsSound(t) ? <span className="muted"> (needs a sound clip: better written by hand)</span> : null}
                    </label>
                  ))}
              </fieldset>
            ))}
          </details>
          <p>
            <button type="button" className="primary" disabled={chosen.length === 0} onClick={start}>
              Draft {chosen.length * perTopic} questions for {bandName(band)}
            </button>{" "}
            <span className="muted">
              {chosen.length} topics × {perTopic}
            </span>
          </p>
        </fieldset>
      ) : (
        <p>
          {running ? (
            <button type="button" onClick={() => (stop.current = true)}>
              Stop after the jobs running now
            </button>
          ) : (
            <>
              <button type="button" className="primary" onClick={() => batch !== null && void go(batch)}>
                Resume
              </button>{" "}
              <button
                type="button"
                onClick={() => {
                  keep(null);
                  live.current = null;
                  setBatch(null);
                }}
              >
                Forget this run
              </button>
            </>
          )}
        </p>
      )}
      {message !== null && (
        <p className="error" role="alert">
          {message}
        </p>
      )}
      {batch !== null && (
        <>
          <p role="status">
            {bandName(batch.band)}: {batch.runs.filter((r) => r.state === "done").length} of {batch.runs.length} topics done, {savedCount}{" "}
            draft{savedCount === 1 ? "" : "s"} saved.
            {!unfinished && savedCount > 0 ? (
              <>
                {" "}
                Review them in <a href={hrefOf({ page: "activities" })}>Activities</a> (state: draft).
              </>
            ) : null}
          </p>
          <table className="bulk-runs">
            <thead>
              <tr>
                <th>Topic</th>
                <th>State</th>
                <th>Saved</th>
              </tr>
            </thead>
            <tbody>
              {batch.runs.map((r) => (
                <tr key={r.topicId}>
                  <td>{topicById(r.topicId)?.title ?? r.topicId}</td>
                  <td>
                    {r.state}
                    {r.error !== undefined ? `: ${r.error}` : ""}
                    {r.rejected > 0 ? ` (${r.rejected} failed the checks)` : ""}
                  </td>
                  <td>
                    {r.saved.map((id, i) => (
                      <span key={id}>
                        {i > 0 ? ", " : ""}
                        <a href={hrefOf({ page: "activity", id })}>{id}</a>
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
