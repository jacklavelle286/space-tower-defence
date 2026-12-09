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
import { Spinner } from "@scd/shared/spinner";
import { WhyButton } from "../ui/WhyButton";
import { useUnsavedGuard } from "../ui/unsaved";

export const IN_FLIGHT = 2;
const STORE_KEY = "scd-admin-bulk-draft";

type DraftType = "MULTIPLE_CHOICE" | "TYPED";
type RunState = "waiting" | "running" | "saving" | "done" | "failed";

export type TopicRun = {
  readonly topicId: string;
  /** The year's band this topic is drafted for (a topic can belong to two years). Absent in a run saved before
   *  "All years": then it is the batch's band. */
  readonly band?: number;
  readonly type: DraftType;
  state: RunState;
  jobId?: string;
  saved: string[];
  savedIndexes: number[];
  rejected: number;
  error?: string;
};

export type Batch = { band: number | "all"; perTopic: number; runs: TopicRun[] };

/** "All years": every year from Reception to Year 6, one after another (owner 2026-12-05). */
export const ALL = "all" as const;
type Choice = number | typeof ALL;

/** A run's year, and its key in the batch (a topic in two years is drafted once for each). */
const bandOf = (run: TopicRun, batch: Batch): number => run.band ?? (typeof batch.band === "number" ? batch.band : 0);
const keyOf = (band: number, topicId: string) => `${band}:${topicId}`;

/** The (year, topic) pairs a choice covers, in year order. */
export function pairsFor(choice: Choice): { band: number; topic: Topic }[] {
  const bands = choice === ALL ? [...BULK_BANDS] : [choice];
  return bands.flatMap((band) => topicsFor(band).map((topic) => ({ band, topic })));
}

/** A topic whose questions depend on hearing a sound (C19 Audio "Required..."): an AI draft is text only, so these
 *  start unticked and are better written by hand with a clip. */
export function needsSound(topic: Topic): boolean {
  return topic.audio.startsWith("Required");
}

/** The years a whole-year run can draft: Reception (band 5) to Year 6 (band 11, topics from YG5). */
export const BULK_BANDS = [5, 6, 7, 8, 9, 10, 11] as const;

const defaultSkips = (choice: Choice) =>
  new Set(pairsFor(choice).filter((p) => needsSound(p.topic)).map((p) => keyOf(p.band, p.topic.topicId)));
const choiceName = (choice: Choice) => (choice === ALL ? "all years" : bandName(choice));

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
  const [band, setBand] = useState<Choice>(9);
  const [perTopic, setPerTopic] = useState(3);
  const pairs = pairsFor(band);
  const [skipped, setSkipped] = useState<Set<string>>(() => defaultSkips(9));
  const [batch, setBatch] = useState<Batch | null>(load);
  const [running, setRunning] = useState(false);
  useUnsavedGuard(running); // leaving stops starting new jobs
  const [message, setMessage] = useState<string | null>(null);
  const stop = useRef(false);
  const live = useRef<Batch | null>(batch);

  useEffect(() => () => {
    stop.current = true; // leaving the page stops starting new jobs; running ones finish on the server
  }, []);

  const update = (key: string, change: Partial<TopicRun>) => {
    const current = live.current;
    if (current === null) return;
    const next: Batch = { ...current, runs: current.runs.map((r) => (keyOf(bandOf(r, current), r.topicId) === key ? { ...r, ...change } : r)) };
    live.current = next;
    keep(next);
    setBatch(next);
  };

  const runOne = async (run: TopicRun, settings: Batch, taken: string[]): Promise<"ok" | "cap"> => {
    const runBand = bandOf(run, settings);
    const key = keyOf(runBand, run.topicId);
    let jobId = run.jobId;
    if (jobId === undefined) {
      jobId = newJobId();
      try {
        await api.startDraftJob({ jobId, topicId: run.topicId, band: runBand, interactionType: run.type, count: settings.perTopic });
      } catch (error) {
        if (error instanceof ApiError && error.code === "PICTURE_CAP_REACHED") return "cap";
        update(key, { state: "failed", error: describeError(error) });
        return "ok";
      }
      update(key, { state: "running", jobId });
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
        update(key, { state: "failed", error: job.message ?? job.error });
        return "ok";
      }
      if (job.state === "READY") {
        update(key, { state: "saving", rejected: job.rejected.length });
        const saved = [...run.saved];
        const indexes = [...run.savedIndexes];
        for (const [index, draft] of job.drafts.entries()) {
          if (indexes.includes(index)) continue; // saved before a reload
          try {
            saved.push(await saveDraft(api, draft, taken));
            indexes.push(index);
            update(key, { saved: [...saved], savedIndexes: [...indexes] });
          } catch (error) {
            update(key, { state: "failed", error: `Saving: ${describeError(error)}`, saved, savedIndexes: indexes });
            return "ok";
          }
        }
        update(key, { state: "done" });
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
      setMessage(`The question list did not load, so drafts cannot be given IDs. ${describeError(error)}`);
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
        const key = keyOf(bandOf(run, settings), run.topicId);
        const latest = live.current?.runs.find((r) => keyOf(bandOf(r, settings), r.topicId) === key) ?? run;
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
    const runs: TopicRun[] = pairs
      .filter((p) => !skipped.has(keyOf(p.band, p.topic.topicId)))
      .map((p) => ({ topicId: p.topic.topicId, band: p.band, type: bestType(p.topic), state: "waiting", saved: [], savedIndexes: [], rejected: 0 }));
    void go({ band, perTopic, runs });
  };

  const unfinished = batch?.runs.some((r) => r.state !== "done" && r.state !== "failed") ?? false;
  const savedCount = batch?.runs.reduce((n, r) => n + r.saved.length, 0) ?? 0;
  const chosen = pairs.filter((p) => !skipped.has(keyOf(p.band, p.topic.topicId)));

  return (
    <section aria-labelledby="bulk-heading">
      <h3 id="bulk-heading">Draft a whole year</h3>
      <p className="muted">
        Drafts every ticked topic, {IN_FLIGHT} at a time, and saves each draft that passes the checks as an unpublished question. Keep this tab
        open while it runs (it can take an hour or more); review the drafts afterwards in Review and publish. Each topic takes one place in the daily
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
                  const next: Choice = e.target.value === ALL ? ALL : Number(e.target.value);
                  setBand(next);
                  setSkipped(defaultSkips(next));
                }}
              >
                <option value={ALL}>All years (Reception to Year 6)</option>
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
              Topics: {chosen.length} of {pairs.length} ticked
            </summary>
            {[...new Set(pairs.map((p) => `${p.band}|${p.topic.subject}`))].map((group) => {
              const [groupBand, subject] = group.split("|") as [string, string];
              return (
                <fieldset key={group}>
                  <legend>
                    {band === ALL ? `${bandName(Number(groupBand))} · ` : ""}
                    {subjectName(subject)}
                  </legend>
                  {pairs
                    .filter((p) => String(p.band) === groupBand && p.topic.subject === subject)
                    .map(({ band: b, topic: t }) => {
                      const key = keyOf(b, t.topicId);
                      return (
                        <label key={key} className="check">
                          <input
                            type="checkbox"
                            checked={!skipped.has(key)}
                            onChange={(e) => {
                              const next = new Set(skipped);
                              if (e.target.checked) next.delete(key);
                              else next.add(key);
                              setSkipped(next);
                            }}
                          />{" "}
                          {t.title}
                          {needsSound(t) ? <span className="muted"> (needs a sound clip: better written by hand)</span> : null}
                        </label>
                      );
                    })}
                </fieldset>
              );
            })}
          </details>
          <p>
            <WhyButton type="button" className="primary" why={chosen.length === 0 ? "Tick at least one topic." : null} onClick={start}>
              Draft {chosen.length * perTopic} questions for {choiceName(band)}
            </WhyButton>{" "}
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
            {running && <Spinner gap />}
            {choiceName(batch.band)}: {batch.runs.filter((r) => r.state === "done").length} of {batch.runs.length} topics done, {savedCount}{" "}
            draft{savedCount === 1 ? "" : "s"} saved.
            {!unfinished && savedCount > 0 ? (
              <>
                {" "}
                <a href={hrefOf({ page: "publish" })}>Review and publish them</a>.
              </>
            ) : null}
          </p>
          <table className="bulk-runs">
            <thead>
              <tr>
                <th>Year</th>
                <th>Topic</th>
                <th>State</th>
                <th>Saved</th>
              </tr>
            </thead>
            <tbody>
              {batch.runs.map((r) => (
                <tr key={keyOf(bandOf(r, batch), r.topicId)}>
                  <td>{bandName(bandOf(r, batch))}</td>
                  <td>{topicById(r.topicId)?.title ?? r.topicId}</td>
                  <td>
                    {(r.state === "running" || r.state === "saving") && <Spinner gap />}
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
