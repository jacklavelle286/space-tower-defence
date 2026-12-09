import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { describeError, SPEECH_KINDS, type AdminApi, type SpeechKind, type SpeechSummary } from "../api";
import { KIND_INFO } from "../speech/ids";
import { ListeningQueue } from "../speech/ListeningQueue";
import { filterSpeech, NO_SPEECH_FILTER, type SpeechFilter } from "../speech/list";
import { speechWaiting } from "../home/needs";
import { DeleteSpeech } from "../speech/DeleteSpeech";
import { NewSpeech } from "../speech/NewSpeech";
import { SpeechEditor } from "../speech/SpeechEditor";
import { Spinner } from "@scd/shared/spinner";
import { PageHeader } from "../ui/PageHeader";
import { WhyButton } from "../ui/WhyButton";

// A9 (D §D9.3; Phase 40, M3-05): the speech list (search, kind, state) and "New speech" on the left; the chosen
// definition's editor, preview, listening checks and Approve on the right (speech/SpeechEditor.tsx), and below them
// "Delete speech" (R32, speech/DeleteSpeech.tsx). "Listening queue" (2026-11-16) walks the drafts shown in the list, one
// clip at a time, in the right-hand panel (speech/ListeningQueue.tsx).

const PAGE = "speech";

type Props = { readonly api: AdminApi; readonly initial: string | null };

export function SpeechPage({ api, initial }: Props) {
  const [items, setItems] = useState<SpeechSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<string | null>(initial);
  const [notice, setNotice] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<SpeechFilter>(NO_SPEECH_FILTER);
  /** The drafts the open queue walks (a snapshot: approving one refreshes the list, not the queue), or null. */
  const [queue, setQueue] = useState<readonly SpeechSummary[] | null>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  /** Bumped by a delete: the editor and its Delete button are gone, so focus moves to the notice that replaced them. */
  const [focusNotice, setFocusNotice] = useState(0);
  const select = (id: string, note: string | null = null) => {
    setSelected(id);
    setNotice(note);
    window.history.replaceState(null, "", `#${PAGE}/${id}`);
  };

  const refresh = useCallback(() => {
    api.listSpeech().then(
      (page) => {
        setItems(page.items);
        setLoaded(true);
        setMessage(null);
      },
      (error: unknown) => setMessage(describeError(error)),
    );
  }, [api]);

  useEffect(refresh, [refresh]);

  // Runs after the dialog's cleanup (it closes as DeleteSpeech unmounts), so nothing takes focus back to <body>.
  useEffect(() => {
    if (focusNotice > 0) noticeRef.current?.focus();
  }, [focusNotice]);

  // After Delete speech (R32): back to the list with nothing chosen, and the message where the editor was.
  const deleted = (note: string) => {
    setSelected(null);
    setNotice(note);
    setFocusNotice((n) => n + 1);
    window.history.replaceState(null, "", `#${PAGE}`);
    refresh();
  };

  const shown = useMemo(() => filterSpeech(items, filter), [items, filter]);
  // null until the list has loaded once: New speech cannot see a taken ID without it.
  const taken = useMemo(() => (loaded ? new Map(items.map((item) => [item.speechId, item.title])) : null), [items, loaded]);
  const drafts = useMemo(() => speechWaiting(shown), [shown]); // with no filter set, the count Home shows (UX2)
  const set = (patch: Partial<SpeechFilter>) => setFilter({ ...filter, ...patch });

  return (
    <>
    <PageHeader
      title="Speech"
      intro="The spoken clips children hear. Choose one on the left, or make a new one; write what is said, preview it, listen to the end, tick the listening checks and approve it. The listening queue plays the drafts one after another."
    />
    <div className="split">
      <section className="list">
        <h2 className="visually-hidden">Speech clips</h2>
        <div className="list-card">
          {message !== null && (
            <p className="error" role="alert">
              {message}
            </p>
          )}
          <NewSpeech
            api={api}
            taken={taken}
            onOpen={(id, created) => {
              refresh();
              select(id, created ? `Created ${id}.` : `${id} exists already, so it is opened here.`);
            }}
          />
          <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
            <label>
              Search <input type="search" value={filter.search} placeholder="ID or title" onChange={(e) => set({ search: e.target.value })} />
            </label>
            <label>
              Kind{" "}
              <select value={filter.kind} onChange={(e) => set({ kind: e.target.value as SpeechKind | "" })}>
                <option value="">any</option>
                {SPEECH_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {KIND_INFO[k].label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              State{" "}
              <select value={filter.state} onChange={(e) => set({ state: e.target.value as SpeechFilter["state"] })}>
                <option value="">any</option>
                <option value="DRAFT">draft</option>
                <option value="APPROVED">approved</option>
              </select>
            </label>
          </form>
          <p className="muted" aria-live="polite">
            {!loaded && <Spinner gap />}
            Showing {shown.length} of {items.length}.
          </p>
          <WhyButton
            type="button"
            className="primary"
            onClick={() => {
              setNotice(null); // a note about the last create or delete is not a queue result
              setQueue(drafts);
            }}
            disabled={!loaded || queue !== null} why={loaded && drafts.length === 0 ? "No drafts in the list to listen to." : null}
            title="Preview, play and approve each draft shown in the list, one after another"
          >
            Listening queue ({drafts.length} {drafts.length === 1 ? "draft" : "drafts"})
          </WhyButton>
          <ul>
            {shown.map((item) => (
              <li key={item.speechId}>
                <button type="button" aria-pressed={selected === item.speechId} onClick={() => select(item.speechId)}>
                  <span>{item.speechId}</span>
                  <small>
                    {KIND_INFO[item.kind].label} · {item.state === "APPROVED" ? "approved" : "draft"}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="detail">
        {/* Always mounted, so a screen reader announces a notice when it appears (a live region inserted together
            with its text often is not read). */}
        <div role="status">
          {notice !== null && queue === null && (
            <p className="ok" ref={noticeRef} tabIndex={-1}>
              {notice}
            </p>
          )}
        </div>
        {queue !== null ? (
          <ListeningQueue
            api={api}
            items={queue}
            onChange={refresh}
            onClose={() => {
              setQueue(null);
              refresh();
            }}
          />
        ) : selected === null ? (
          <p>Choose a speech definition, or make a new one.</p>
        ) : (
          <>
            <SpeechEditor key={selected} api={api} speechId={selected} onChange={refresh} />
            <DeleteSpeech key={`delete-${selected}`} api={api} speechId={selected} onDeleted={deleted} />
          </>
        )}
      </section>
    </div>
    </>
  );
}
