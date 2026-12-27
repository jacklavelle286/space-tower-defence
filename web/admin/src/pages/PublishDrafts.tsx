// "Review and publish drafts" (YG3, owner 2026-12-05: "auto validate and publish all the drafts"). Every unpublished
// draft that has a question in it is listed on one screen as a child would read it, with the correct answer marked,
// and ticked. The owner reads down the list, unticks any that are wrong, ticks "I have checked these" once, and one
// press validates (R26) and publishes (R27) the ticked ones, a few at a time. A draft that fails validation is
// reported and left unpublished.
//
// Changes the per-activity review (C22.3, D §D8.4): R27 wants the seven checklist lines and a preview solved on the
// exact draft revision; here the one "I have checked these" tick stands for both, for every ticked draft. The owner
// asked for it (2026-12-05); the editor's own Publish still works activity by activity.
//
// UX3 (scope-ui-navigation §5.1): each draft is shown in the child's own panel with its right answer under it
// (ChildView), the list filters by subject, school year and type, and the publish bar, with how many are ticked,
// stays at the bottom of the screen while the list scrolls. Not built: a filter for "made by AI or by hand", as a
// draft does not record which (both are saved the same way, draftSave.ts).
import { bandName, topicById } from "@scd/shared";
import { useEffect, useMemo, useState } from "react";
import { describeError, type AdminApi, type Definition } from "../api";
import { subjectName } from "../editor/identity";
import { PUBLISH_CHECKLIST, tickAll } from "../review";
import { hrefOf } from "../routes";
import { words } from "../activityList";
import { ChildView } from "./ChildView";
import { Loading } from "@scd/shared/spinner";
import { PageHeader } from "../ui/PageHeader";
import { WhyButton } from "../ui/WhyButton";
import { useUnsavedGuard } from "../ui/unsaved";
import { count, unpublishedDrafts } from "../home/needs";

/** Activities read, validated or published at the same time. */
export const AT_ONCE = 3;

type Row = {
  readonly activityId: string;
  readonly definition: Definition;
  readonly draftRevision: number;
  ticked: boolean;
  outcome?: { readonly kind: "published" | "invalid" | "error"; readonly text: string };
};

/** Runs `work` over `items`, `limit` at a time, in order of start. */
async function eachLimited<T>(items: readonly T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      if (item !== undefined) await work(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
}

export function PublishDrafts({ api }: { readonly api: AdminApi }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loaded, setLoaded] = useState<{ done: number; of: number }>({ done: 0, of: 0 });
  /** Drafts not shown because they have no question written yet (or could not be read). */
  const [unwritten, setUnwritten] = useState(0);
  const [band, setBand] = useState<number | "all">("all");
  const [subject, setSubject] = useState("all");
  const [kind, setKind] = useState("all");
  const [checked, setChecked] = useState(false);
  const [running, setRunning] = useState(false);
  useUnsavedGuard(running); // the run carries on, but leaving loses which ones published and which failed
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const list = await api.listActivities();
        const drafts = unpublishedDrafts(list.items); // the count Home shows (UX2)
        setLoaded({ done: 0, of: drafts.length });
        const found: Row[] = [];
        await eachLimited(drafts, AT_ONCE, async (item) => {
          try {
            const view = await api.getActivity(item.activityId);
            // A draft with no question yet (a New activity not filled in) is left to the editor.
            if (view.draft.definition.activityPayload !== undefined) {
              found.push({ activityId: item.activityId, definition: view.draft.definition, draftRevision: view.draft.draftRevision, ticked: true });
            }
          } catch {
            // unreadable now: it is simply not listed
          }
          if (live) setLoaded((l) => ({ ...l, done: l.done + 1 }));
        });
        found.sort((a, b) => Number(a.definition.minAge) - Number(b.definition.minAge) || a.activityId.localeCompare(b.activityId));
        if (live) {
          setUnwritten(drafts.length - found.length);
          setRows(found);
        }
      } catch (error) {
        if (live) setMessage(`The question list did not load. ${describeError(error)}`);
      }
    })();
    return () => {
      live = false;
    };
  }, [api]);

  const shown = useMemo(
    () =>
      (rows ?? []).filter(
        (r) =>
          (band === "all" || Number(r.definition.minAge) === band) &&
          (subject === "all" || String(r.definition.subject) === subject) &&
          (kind === "all" || String(r.definition.interactionType) === kind),
      ),
    [rows, band, subject, kind],
  );
  const ticked = shown.filter((r) => r.ticked && r.outcome?.kind !== "published");
  const open = shown.filter((r) => r.outcome?.kind !== "published");
  const bands = [...new Set((rows ?? []).map((r) => Number(r.definition.minAge)))].sort((a, b) => a - b);
  const subjects = [...new Set((rows ?? []).map((r) => String(r.definition.subject)))].sort();
  const kinds = [...new Set((rows ?? []).map((r) => String(r.definition.interactionType)))].sort();

  const update = (activityId: string, change: Partial<Row>) =>
    setRows((current) => (current ?? []).map((r) => (r.activityId === activityId ? { ...r, ...change } : r)));

  const publishAll = async () => {
    setRunning(true);
    setMessage(null);
    const checklist = tickAll(PUBLISH_CHECKLIST, true);
    await eachLimited(ticked, AT_ONCE, async (row) => {
      try {
        const validation = await api.validate(row.activityId, row.draftRevision);
        if (!validation.valid) {
          const problems = validation.problems.map((p) => `${p.field}: ${p.rule}`).join(", ");
          update(row.activityId, { outcome: { kind: "invalid", text: `Not valid: ${problems}` } });
          return;
        }
        const published = await api.publish(row.activityId, {
          draftRevision: row.draftRevision,
          review: { checklist, previewSolvedDraftRevision: row.draftRevision },
        });
        update(row.activityId, { outcome: { kind: "published", text: `Published v${published.displayNumber}` } });
      } catch (error) {
        update(row.activityId, { outcome: { kind: "error", text: describeError(error) } });
      }
    });
    setChecked(false);
    setRunning(false);
  };

  const published = (rows ?? []).filter((r) => r.outcome?.kind === "published").length;
  const failed = (rows ?? []).filter((r) => r.outcome !== undefined && r.outcome.kind !== "published").length;

  return (
    <div className="detail">
      <PageHeader
        back={{ href: hrefOf({ page: "activities" }), label: "All questions" }}
        title="Review and publish"
        intro="Every draft question that is not published yet, as a child would read it. Untick any that are wrong (fix or delete those later), then confirm you have checked the rest and publish them in one go. Children see a question once it is published."
      />
      {message !== null && (
        <p className="error" role="alert">
          {message}
        </p>
      )}
      {rows === null ? (
        <p role="status">
          <Loading>
            Loading drafts… {loaded.done} of {loaded.of}
          </Loading>
        </p>
      ) : rows.length === 0 ? (
        <p>
          There are no unpublished drafts with a question in them.
          {unwritten > 0 && ` ${count(unwritten, "draft")} with no question written yet ${unwritten === 1 ? "is" : "are"} in All questions.`}
        </p>
      ) : (
        <>
          <p>
            {count(rows.length + unwritten, "draft question")} not published yet
            {unwritten > 0 ? `: ${rows.length} below, and ${unwritten} with no question written yet, which ${unwritten === 1 ? "is" : "are"} left to All questions.` : "."}
          </p>
          <div className="grid">
            <span className="field">
              <label htmlFor="publish-subject">Subject</label>
              <select id="publish-subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option value="all">All subjects</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {subjectName(s)}
                  </option>
                ))}
              </select>
            </span>
            <span className="field">
              <label htmlFor="publish-type">Type</label>
              <select id="publish-type" value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="all">All types</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {words(k)}
                  </option>
                ))}
              </select>
            </span>
            <span className="field">
              <label htmlFor="publish-band">School year</label>
              <select id="publish-band" value={band} onChange={(e) => setBand(e.target.value === "all" ? "all" : Number(e.target.value))}>
                <option value="all">All years</option>
                {bands.map((b) => (
                  <option key={b} value={b}>
                    {bandName(b)}
                  </option>
                ))}
              </select>
            </span>
          </div>
          <p>
            <button type="button" disabled={running} onClick={() => setRows(rows.map((r) => (shown.includes(r) ? { ...r, ticked: true } : r)))}>
              Tick all shown
            </button>{" "}
            <button type="button" disabled={running} onClick={() => setRows(rows.map((r) => (shown.includes(r) ? { ...r, ticked: false } : r)))}>
              Untick all shown
            </button>
          </p>
          <ol className="drafts">
            {shown.map((row) => {
              const topic = topicById(String(row.definition.topicId));
              return (
                <li key={row.activityId} className="draft-card">
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={row.ticked}
                      disabled={running || row.outcome?.kind === "published"}
                      onChange={(e) => update(row.activityId, { ticked: e.target.checked })}
                    />{" "}
                    <a href={hrefOf({ page: "activity", id: row.activityId })}>{row.activityId}</a>
                    <span className="muted">
                      {" "}
                      · {subjectName(String(row.definition.subject))} · {topic?.title ?? String(row.definition.topicId)}
                    </span>
                  </label>
                  <p>
                    <strong>{String(row.definition.title)}</strong> <span className="muted">· {bandName(Number(row.definition.minAge))} · {words(String(row.definition.interactionType))}</span>
                  </p>
                  <ChildView draft={row.definition} />
                  {row.outcome !== undefined && (
                    <p className={row.outcome.kind === "published" ? "ok" : "error"} role={row.outcome.kind === "published" ? undefined : "alert"}>
                      {row.outcome.text}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          {shown.length === 0 && <p className="muted">No draft matches these filters.</p>}
          <fieldset className="publish-bar" disabled={running || ticked.length === 0}>
            <legend className="visually-hidden">Publish</legend>
            <p className="publish-count" aria-live="polite">
              {ticked.length} of {open.length} shown ticked
            </p>
            <label className="check">
              <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} /> I have read the {ticked.length} ticked
              question{ticked.length === 1 ? "" : "s"}: each has exactly one right answer, matching the key, in wording that suits the year, with nothing
              personal, branded or frightening.
            </label>
            <p className="publish-go">
              <WhyButton type="button" className="primary" why={checked ? null : "Tick the box first."} onClick={() => void publishAll()}>
                Validate and publish {ticked.length}
              </WhyButton>
              {/* A run checks and publishes one draft after another: it can take a while. */}
              {running && (
                <>
                  {" "}
                  <Loading>Publishing…</Loading>
                </>
              )}
            </p>
          </fieldset>
          {(published > 0 || failed > 0) && (
            <p className="publish-summary" role="status">
              {published} published{failed > 0 ? `, ${failed} not published (see the notes above)` : ""}.
            </p>
          )}
        </>
      )}
    </div>
  );
}
