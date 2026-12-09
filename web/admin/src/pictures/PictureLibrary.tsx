// The picture library (Phase 42a): every stored picture, drafts and approved, with filters. Open one to see it, which
// activities use it (R35), approve a draft (R36, with the "no letters, numbers or words" tick) or delete it (R37).
// Deleting an approved picture removes its served file too; admin-api refuses while any activity draft or version
// uses it and names those activities, listed here as links. A draft's picture is not served, so it comes with R35
// and is shown through a blob: URL.
//
// Picture kinds (Gate P2): each tile says what the picture is for, and the "Kind" filter shows one kind. A picture
// saved before kinds reads as "Activity picture (one object)", as admin-api reads it.
import { isLaterPictureKind, LIMITS, pictureKindLabel, pictureKindOf, type PictureKindId } from "@scd/shared";
import { useEffect, useId, useRef, useState } from "react";
import { ApiError, pictureUsers, type AdminApi, type PictureDetail, type PictureSource, type PictureState, type PictureSummary } from "../api";
import { ConfirmDialog, useFocusReturn } from "../ConfirmDialog";
import { hrefOf } from "../routes";
import { KindSelect } from "./KindSelect";
import { pictureError } from "./messages";
import { base64ToBlob, browserTools, previewSize, type ImageTools } from "./normalise";
import { TextFreeTick } from "./TextFreeTick";
import { Spinner } from "@scd/shared/spinner";
import { WhyButton } from "../ui/WhyButton";

type Props = {
  readonly api: AdminApi;
  readonly pictures: readonly PictureSummary[];
  /** After an approve or a delete: the page reads the library again. */
  readonly onChanged: () => void;
  readonly tools?: ImageTools;
  /** Start with "Show: Drafts" (Home's link to the pictures waiting for approval, UX2). */
  readonly showDrafts?: boolean;
};

const STATE_LABEL: Record<PictureState, string> = { APPROVED: "Approved", DRAFT: "Draft" };
const SOURCE_LABEL: Record<PictureSource, string> = { UPLOAD: "Uploaded", GENERATED: "Drawn" };

export function PictureLibrary({ api, pictures, onChanged, tools = browserTools, showDrafts = false }: Props) {
  const [state, setState] = useState<PictureState | "">(showDrafts ? "DRAFT" : "");
  const [source, setSource] = useState<PictureSource | "">("");
  const [kind, setKind] = useState<PictureKindId | "">("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);
  const items = useRef(new Map<string, HTMLButtonElement>());
  // After a delete the details (and the focused button) are gone: focus the message that says what happened.
  const [focusMessage, setFocusMessage] = useState(0);
  const ids = useId();

  useEffect(() => {
    if (focusMessage > 0) messageRef.current?.focus();
  }, [focusMessage]);

  const needle = query.trim().toLowerCase();
  const shown = pictures
    .filter(
      (p) =>
        (state === "" || p.state === state) &&
        (source === "" || p.source === source) &&
        (kind === "" || pictureKindOf(p.kind) === kind) &&
        (needle === "" || p.name.toLowerCase().includes(needle)),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const selected = open === null ? undefined : pictures.find((p) => p.id === open);

  return (
    <section className="pictures-library" aria-label="Picture library">
      <div className="filters">
        <span className="field">
          <label htmlFor={`${ids}-state`}>Show</label>
          <select id={`${ids}-state`} value={state} onChange={(e) => setState(e.target.value as PictureState | "")}>
            <option value="">Approved and drafts</option>
            <option value="APPROVED">Approved</option>
            <option value="DRAFT">Drafts</option>
          </select>
        </span>
        <span className="field">
          <label htmlFor={`${ids}-source`}>From</label>
          <select id={`${ids}-source`} value={source} onChange={(e) => setSource(e.target.value as PictureSource | "")}>
            <option value="">Anywhere</option>
            <option value="UPLOAD">Uploaded</option>
            <option value="GENERATED">Drawn</option>
          </select>
        </span>
        <span className="field">
          <label htmlFor={`${ids}-kind`}>Kind</label>
          <KindSelect id={`${ids}-kind`} value={kind} onChange={setKind} first="Every kind" />
        </span>
        <span className="field">
          <label htmlFor={`${ids}-search`}>Name</label>
          <input id={`${ids}-search`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </span>
      </div>
      <div role="status">
        {message !== null && (
          <p className="ok" ref={messageRef} tabIndex={-1}>
            {message}
          </p>
        )}
      </div>
      <p className="muted">
        {shown.length} of {pictures.length} picture{pictures.length === 1 ? "" : "s"}. Only approved pictures of the
        question kinds can go in questions.
      </p>
      <ul className="library-grid">
        {shown.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              ref={(el) => {
                if (el === null) items.current.delete(p.id);
                else items.current.set(p.id, el);
              }}
              className="library-item"
              aria-pressed={open === p.id}
              onClick={() => setOpen(open === p.id ? null : p.id)}
            >
              {/* Phase 68 (WCAG 2.5.3): the button's name is its visible text, "moon Draft · Upload Activity picture
                  (one object)". The spaces keep its parts apart when it is read out. */}
              {p.url !== undefined ? (
                <img src={p.url} alt="" width={96} height={96} loading="lazy" />
              ) : (
                <span className="thumb empty library-draft" aria-hidden="true">
                  Draft
                </span>
              )}
              <span>{p.name}</span>{" "}
              <small className={`state state-${p.state.toLowerCase()}`}>
                {STATE_LABEL[p.state]} · {SOURCE_LABEL[p.source]}
              </small>{" "}
              <small className="kind-tag">{pictureKindLabel(pictureKindOf(p.kind))}</small>
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="muted">No pictures match.</p>}
      {selected !== undefined && (
        <PictureDetails
          key={`${selected.id}-${selected.state}`}
          api={api}
          summary={selected}
          tools={tools}
          onClose={() => {
            setOpen(null);
            items.current.get(selected.id)?.focus(); // back to the picture that opened the details
          }}
          onChanged={(done, deleted) => {
            setMessage(done);
            if (deleted) {
              setOpen(null);
              setFocusMessage((n) => n + 1);
            }
            onChanged();
          }}
        />
      )}
    </section>
  );
}

function PictureDetails({
  api,
  summary,
  tools,
  onClose,
  onChanged,
}: {
  readonly api: AdminApi;
  readonly summary: PictureSummary;
  readonly tools: ImageTools;
  readonly onClose: () => void;
  readonly onChanged: (message: string, deleted: boolean) => void;
}) {
  const [detail, setDetail] = useState<PictureDetail | null>(null);
  const [draftUrl, setDraftUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [textFree, setTextFree] = useState(false);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Opening a picture puts its details below the grid: move focus there, so the operator lands on what opened.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    let live = true;
    let url: string | null = null;
    api.getPicture(summary.id).then(
      (got) => {
        if (!live) return;
        setDetail(got);
        if (got.pngBase64 !== undefined) {
          try {
            url = tools.preview(base64ToBlob(got.pngBase64));
            setDraftUrl(url);
          } catch {
            setError("This draft's picture couldn't be shown.");
          }
        }
      },
      (failure: unknown) => live && setError(pictureError(failure)),
    );
    return () => {
      live = false;
      if (url !== null) tools.release(url);
    };
  }, [api, summary.id, tools]);

  async function approve() {
    setBusy(true);
    setError(null);
    try {
      const saved = await api.approvePicture(summary.id, { textFree: true });
      onChanged(`"${saved.picture.name}" is approved and in My pictures.`, false);
    } catch (failure) {
      setError(pictureError(failure));
    } finally {
      setBusy(false);
    }
  }

  const src = summary.url ?? draftUrl;
  const usedBy = detail?.usedBy ?? [];
  return (
    <section className="picture-details" aria-label={`Picture: ${summary.name}`}>
      <h3 ref={headingRef} tabIndex={-1}>
        {summary.name}
      </h3>
      <div className="picture-review">
        {src !== null ? <img className="picture-preview" src={src} alt={summary.name} {...previewSize(pictureKindOf(summary.kind))} /> : (
          <span className="thumb empty picture-preview picture-preview-wait" aria-hidden="true">
            {detail === null && error === null && <Spinner size="large" />}
          </span>
        )}
        <div className="picture-review-form">
          <p>
            {pictureKindLabel(pictureKindOf(summary.kind))}
            {isLaterPictureKind(pictureKindOf(summary.kind)) ? " (not used in the game yet)" : ""}
          </p>
          <p>
            {STATE_LABEL[summary.state]} · {SOURCE_LABEL[summary.source]}
            {detail?.picture.description !== undefined && <> · asked for “{detail.picture.description}”</>}
          </p>
          <p className="muted">ID: {summary.id}</p>
          <RenamePicture api={api} picture={summary} onRenamed={(done) => onChanged(done, false)} />
          {detail !== null && (
            <p>
              {usedBy.length === 0 ? (
                "No question, level or game art uses it."
              ) : (
                <>
                  Used by:{" "}
                  {usedBy.map((id, i) => (
                    <span key={id}>
                      {i > 0 && ", "}
                      {id.startsWith("manifest:") ? (
                        // A published asset manifest draws with it (LD8): runs are pinned to it, so it is kept for good.
                        <span>art for game version {id.slice("manifest:".length)}</span>
                      ) : id.startsWith("level:") ? (
                        // "level:<id>" is a draft; "level:<id>@<version>" a published version (LD6), which keeps it for good.
                        <a href={hrefOf({ page: "level", id: (id.slice("level:".length).split("@")[0] ?? "") })}>
                          level {id.slice("level:".length).replace("@", ", published as ")}
                        </a>
                      ) : (
                        <a href={hrefOf({ page: "activity", id })}>{id}</a>
                      )}
                    </span>
                  ))}
                </>
              )}
            </p>
          )}
          <div role="status">{error !== null && <p className="error">{error}</p>}</div>
          {summary.state === "DRAFT" && (
            <>
              <TextFreeTick checked={textFree} onChange={setTextFree} />
              <p className="actions">
                <WhyButton type="button" className="primary" disabled={busy} why={textFree ? null : "Tick that it has no text in it first."} onClick={() => void approve()}>
                  Approve
                </WhyButton>
              </p>
            </>
          )}
          <p className="actions">
            <button type="button" onClick={onClose}>
              Close
            </button>
          </p>
          <DeletePicture api={api} picture={summary} onDeleted={(done) => onChanged(done, true)} />
        </div>
      </div>
    </section>
  );
}

/** R65 (owner 2026-12-05): a drawing is named after the words it was asked for; this gives it a short name. */
function RenamePicture({ api, picture, onRenamed }: { readonly api: AdminApi; readonly picture: PictureSummary; readonly onRenamed: (message: string) => void }) {
  const [name, setName] = useState(picture.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();
  const changed = trimmed !== picture.name && trimmed.length > 0 && trimmed.length <= LIMITS.picture.nameMaxLength;
  async function save() {
    setBusy(true);
    setError(null);
    try {
      const saved = await api.renamePicture(picture.id, trimmed);
      onRenamed(`Renamed to "${saved.picture.name}".`);
    } catch (failure) {
      setError(pictureError(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <p className="actions">
      <label>
        Name{" "}
        <input type="text" value={name} maxLength={LIMITS.picture.nameMaxLength} onChange={(e) => setName(e.target.value)} />
      </label>{" "}
      <WhyButton type="button" disabled={busy} why={changed ? null : "Change the name first."} onClick={() => void save()}>
        Rename
      </WhyButton>
      {error !== null && <span className="error"> {error}</span>}
    </p>
  );
}

function DeletePicture({ api, picture, onDeleted }: { readonly api: AdminApi; readonly picture: PictureSummary; readonly onDeleted: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [users, setUsers] = useState<string[]>([]);
  const headingId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  useFocusReturn(open, triggerRef);
  const approved = picture.state === "APPROVED";

  async function confirm() {
    setBusy(true);
    setMessage(null);
    setUsers([]);
    try {
      await api.deletePicture(picture.id);
      onDeleted(`"${picture.name}" deleted.`);
    } catch (error) {
      if (error instanceof ApiError && error.code === "NOT_FOUND") {
        onDeleted(`"${picture.name}" was already deleted.`);
        return;
      }
      setBusy(false);
      setOpen(false);
      const using = pictureUsers(error);
      setUsers(using);
      setMessage(using.length > 0 ? null : pictureError(error));
    }
  }

  return (
    <section className="danger-zone" aria-label="Delete picture">
      <button type="button" className="danger" ref={triggerRef} onClick={() => setOpen(true)} disabled={busy}>
        Delete picture
      </button>
      <div role="status">
        {users.length > 0 && (
          <div className="error">
            <p>
              “{picture.name}” can't be deleted: {users.length === 1 ? "this question uses it" : `these ${users.length} questions use it`}. Change or
              delete {users.length === 1 ? "it" : "them"} first. A published question keeps its pictures in every version until the question itself
              is deleted.
            </p>
            <ul>
              {users.map((id) => (
                <li key={id}>
                  <a href={hrefOf({ page: "activity", id })}>{id}</a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {message !== null && <p className="error">{message}</p>}
      </div>
      {open && (
        <ConfirmDialog labelledBy={headingId} onCancel={() => !busy && setOpen(false)}>
          {(cancelRef) => (
            <>
              <h3 id={headingId}>Delete “{picture.name}”?</h3>
              <p>{approved ? "This removes the picture from the library and from the websites." : "This removes the draft picture."}</p>
              <p>
                <strong>This cannot be undone.</strong>
              </p>
              {approved && <p className="muted">If any question uses this picture, in its draft or in any published version, nothing is deleted and you get the list of those questions.</p>}
              <p className="dialog-actions">
                <button type="button" ref={cancelRef} onClick={() => setOpen(false)} disabled={busy}>
                  Cancel
                </button>
                <button type="button" className="danger" onClick={() => void confirm()} disabled={busy}>
                  {busy ? "Deleting…" : "Delete picture"}
                </button>
              </p>
            </>
          )}
        </ConfirmDialog>
      )}
    </section>
  );
}
